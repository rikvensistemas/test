// NFS-e de Salvador (ABRASF 1.0 adaptado). Envio assíncrono: manda o lote e depois consulta o protocolo.
import https from "node:https";
import { SignedXml } from "xml-crypto";
import { rewrite } from "./rules.js";
import { FieldValue } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

const NS = "http://www.abrasf.org.br/ABRASF/arquivos/nfse.xsd";
const HOST = ["https://notahml.salvador.ba.gov.br/rps", "https://nfse.salvador.ba.gov.br/rps"]; // [teste, oficial]
const SERVICE = { send: ["ENVIOLOTERPS/EnvioLoteRPS.svc", "IEnvioLoteRPS", "EnviarLoteRPS"], query: ["CONSULTALOTERPS/ConsultaLoteRPS.svc", "IConsultaLoteRPS", "ConsultarLoteRPS"] };
const bad = (m) => new HttpsError("failed-precondition", m);
const digits = (v) => String(v ?? "").replace(/\D/g, "");
const esc = (v) => String(v).replace(/[^\x20-\xFF]/g, " ").replace(/\s+/g, " ").trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const t = (name, ...kids) => `<${name}>${kids.join("")}</${name}>`;
const need = (v, min, max, label) => {
  const d = digits(v);
  if (d.length < min || d.length > max) throw bad(`${label}: confira os números.`);
  return d;
};

export function buildLote(f, nota, number, now = new Date()) {
  const cnpj = need(f.cnpj, 14, 14, "CNPJ"), im = need(f.cityRegistration, 1, 15, "Inscrição municipal");
  const rate = Number(String(f.ssaRate).replace(",", "."));
  if (!(rate > 0 && rate <= 5)) throw bad("Alíquota do ISS: informe de 0 a 5%.");
  const value = Number(nota.value), doc = digits(nota.doc);
  if (!(value > 0) || ![11, 14].includes(doc.length) || !esc(nota.name || "") || !esc(nota.description || "")) throw bad("Confira cliente, CPF ou CNPJ, descrição e valor.");
  const address = nota.street && nota.cep
    ? t("Endereco", t("Endereco", esc(nota.street)), t("Numero", esc(nota.number || "S/N")), t("Bairro", esc(nota.district || "Centro")), t("CodigoMunicipio", need(nota.ibge, 7, 7, "Código IBGE do cliente")), t("Uf", esc(nota.uf || "BA")), t("Cep", need(nota.cep, 8, 8, "CEP do cliente")))
    : "";
  const local = new Date(now.getTime() - 3 * 3600e3 - 60e3).toISOString().slice(0, 19);
  const prestador = t("Cnpj", cnpj) + t("InscricaoMunicipal", im);
  const inf = `<InfRps id="rps${number}">` +
    t("IdentificacaoRps", t("Numero", number), t("Serie", esc(f.ssaSeries || "A")), t("Tipo", 1)) + t("DataEmissao", local) +
    t("NaturezaOperacao", 1) + t("OptanteSimplesNacional", 2) + t("IncentivadorCultural", 2) + t("Status", 1) +
    t("Servico", t("Valores", t("ValorServicos", value.toFixed(2)), t("IssRetido", 2), t("Aliquota", (rate / 100).toFixed(4))),
      t("ItemListaServico", need(f.ssaItem, 3, 5, "Item da lista de serviços")), t("CodigoCnae", need(f.ssaCnae, 7, 7, "CNAE")),
      t("Discriminacao", esc(nota.description)), t("CodigoMunicipio", 2927408), t("NBS", need(f.nbs, 9, 9, "NBS")),
      t("cClassTrib", need(f.ibsClass, 6, 6, "Classificação tributária")), t("INDOP", need(f.indOp, 6, 6, "Indicador da operação"))) +
    t("Prestador", prestador) +
    t("Tomador", t("IdentificacaoTomador", t("CpfCnpj", t(doc.length === 14 ? "Cnpj" : "Cpf", doc))), t("RazaoSocial", esc(nota.name)), address) +
    "</InfRps>";
  return `<EnviarLoteRpsEnvio xmlns="${NS}"><LoteRps>${t("NumeroLote", number)}${prestador}${t("QuantidadeRps", 1)}${t("ListaRps", t("Rps", inf))}</LoteRps></EnviarLoteRpsEnvio>`;
}

export function signLote(xml, privateKey, publicCert) {
  const c14n = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
  const sign = (input, xpath, location, isEmptyUri) => {
    const sig = new SignedXml({ privateKey, publicCert, signatureAlgorithm: "http://www.w3.org/2000/09/xmldsig#rsa-sha1", canonicalizationAlgorithm: c14n });
    sig.addReference({ xpath, isEmptyUri, transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", c14n], digestAlgorithm: "http://www.w3.org/2000/09/xmldsig#sha1" });
    sig.computeSignature(input, { location: { reference: location, action: "append" } });
    return sig.getSignedXml();
  };
  const first = sign(xml, "//*[local-name(.)='InfRps']", "//*[local-name(.)='Rps']", false);
  return sign(first, "/*", "/*", true);
}

const soap = (op, xml) => `<?xml version="1.0" encoding="utf-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tem="http://tempuri.org/"><soapenv:Body><tem:${op}><tem:loteXML>${xml.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</tem:loteXML></tem:${op}></soapenv:Body></soapenv:Envelope>`;

async function call(kind, official, xml, tls) {
  const [path, iface, op] = SERVICE[kind];
  const body = soap(op, xml);
  const text = await new Promise((resolve, reject) => {
    const req = https.request(rewrite(`${HOST[official ? 1 : 0]}/${path}`), { method: "POST", ...tls, timeout: 60000, headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: `"http://tempuri.org/${iface}/${op}"`, "Content-Length": Buffer.byteLength(body) } }, (res) => {
      let out = "";
      res.on("data", (c) => (out += c));
      res.on("end", () => resolve(out));
    });
    req.on("timeout", () => req.destroy(new Error("tempo esgotado")));
    req.on("error", reject);
    req.end(body);
  });
  const clean = text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const errors = [...clean.matchAll(/<(?:\w+:)?MensagemRetorno[ >][\s\S]*?<\/(?:\w+:)?MensagemRetorno>/g)].map((m) => `${m[0].match(/Codigo>([^<]*)/)?.[1] || ""} ${m[0].match(/Mensagem>([^<]+)/)?.[1] || ""}`.trim());
  return { clean, errors, pick: (tag) => clean.match(new RegExp(`<(?:\\w+:)?${tag}>([^<]+)<`))?.[1] || "" };
}

export async function emitSalvador({ db, tls, panel, nota, official }) {
  const col = db.collection(`tenants/${panel}/fiscalNotes`);
  const orderId = /^[A-Za-z0-9_-]{1,100}$/.test(nota.orderId || "") ? nota.orderId : "";
  const all = (await col.where("ssa", "==", true).get()).docs.map((d) => d.data());
  if (official && !all.some((n) => !n.official && n.status === "aceita no teste")) throw bad("Antes, a prefeitura precisa aceitar um teste (consulte o teste até sair o número).");
  if (official && all.some((n) => n.official && ["enviando", "sem resposta", "processando"].includes(n.status))) throw bad("Há uma nota pendente. Consulte antes de emitir outra.");
  if (official && orderId && all.some((n) => n.official && n.orderId === orderId && n.status === "emitida")) throw bad("Este pedido já tem nota emitida.");
  const counter = official ? "ssaNext" : "ssaTestNext";
  const ref = db.doc(`tenants/${panel}/fiscal/cadastro`);
  const { number, xml } = await db.runTransaction(async (tx) => {
    const f = (await tx.get(ref)).data() || {};
    const number = Math.max(1, Number(f[counter]) || 1);
    const xml = buildLote(f, nota, number);
    tx.update(ref, { [counter]: String(number + 1) });
    return { number, xml };
  });
  const signed = signLote(xml, tls.key, tls.cert);
  const note = col.doc(`${official ? "" : "teste-"}ssa-${Date.now()}-${number}`);
  await note.set({ number, kind: "service", ssa: true, official, orderId, status: "enviando", xml: signed, createdAt: FieldValue.serverTimestamp() });
  let res;
  try {
    res = await call("send", official, signed, tls);
  } catch (e) {
    await note.update({ status: "sem resposta", error: String(e.message).slice(0, 300) });
    throw new HttpsError("unavailable", "A prefeitura não respondeu. Confira no portal antes de enviar de novo.");
  }
  const protocol = res.pick("Protocolo");
  const errors = protocol ? [] : res.errors.length ? res.errors : ["A prefeitura respondeu sem protocolo."];
  await note.update({ status: protocol ? "processando" : "recusada", protocol, errors, response: res.clean.slice(0, 20000) });
  return { ok: Boolean(protocol), number, errors, accessKey: protocol ? `protocolo ${protocol}. Clique em Consultar na lista para confirmar` : "" };
}

export async function querySalvador({ tls, note, data, cadastro }) {
  if (data.status !== "processando") throw bad("Esta nota não está em processamento.");
  const xml = `<ConsultarLoteRpsEnvio xmlns="${NS}"><Prestador>${t("Cnpj", digits(cadastro.cnpj))}${t("InscricaoMunicipal", digits(cadastro.cityRegistration))}</Prestador>${t("Protocolo", data.protocol)}</ConsultarLoteRpsEnvio>`;
  let res;
  try {
    res = await call("query", data.official, xml, tls);
  } catch {
    throw new HttpsError("unavailable", "A prefeitura não respondeu. Tente de novo mais tarde.");
  }
  const cityNumber = res.clean.match(/<(?:\w+:)?InfNfse[ >][\s\S]*?<(?:\w+:)?Numero>(\d+)</)?.[1] || "";
  if (cityNumber) {
    await note.update({ status: data.official ? "emitida" : "aceita no teste", spNumber: cityNumber, spCode: res.pick("CodigoVerificacao"), response: res.clean.slice(0, 20000) });
    return { message: `NFS-e ${cityNumber} gerada.` };
  }
  await note.update({ errors: res.errors, response: res.clean.slice(0, 20000) });
  return { message: res.errors.join("; ") || "Ainda em processamento. Consulte de novo daqui a pouco." };
}
