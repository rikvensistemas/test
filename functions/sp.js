// NFS-e da Prefeitura de São Paulo (layout 2). Teste usa TesteEnvioLoteRPS, que valida sem gerar nota.
import crypto from "node:crypto";
import https from "node:https";
import { SignedXml } from "xml-crypto";
import { rewrite } from "./rules.js";
import { FieldValue } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

const NS = "http://www.prefeitura.sp.gov.br/nfe";
const URL_SP = "https://nfews.prefeitura.sp.gov.br/lotenfe.asmx";
const ACTION = { TesteEnvioLoteRPS: "testeenvio", EnvioRPS: "envioRPS", CancelamentoNFe: "cancelamentoNFe" };
const bad = (m) => new HttpsError("failed-precondition", m);
const digits = (v) => String(v ?? "").replace(/\D/g, "");
const esc = (v) => String(v).replace(/[^\x20-\xFF]/g, " ").replace(/\s+/g, " ").trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const t = (name, ...kids) => `<${name}>${kids.join("")}</${name}>`;
const need = (v, min, max, label) => {
  const d = digits(v);
  if (d.length < min || d.length > max) throw bad(`${label}: confira os números.`);
  return d;
};
const sha1 = (text, key) => crypto.sign("RSA-SHA1", Buffer.from(text, "ascii"), key).toString("base64");
const root = (name, ...kids) => `<p1:${name} xmlns:p1="${NS}">${kids.join("")}</p1:${name}>`;

export function buildRps(f, nota, number, privateKey, official, today = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)) {
  const cnpj = need(f.cnpj, 14, 14, "CNPJ"), im = need(f.cityRegistration, 8, 12, "Inscrição municipal");
  const code = need(f.spCode, 4, 5, "Código de serviço de São Paulo");
  const rate = Number(String(f.spRate).replace(",", "."));
  if (!(rate > 0 && rate <= 5)) throw bad("Alíquota do ISS: informe de 0 a 5%.");
  const value = Number(nota.value), doc = digits(nota.doc), serie = String(f.spSeries || "A").toUpperCase().slice(0, 5);
  if (!(value > 0) || ![11, 14].includes(doc.length) || !esc(nota.name || "") || !esc(nota.description || "")) throw bad("Confira cliente, CPF ou CNPJ, descrição e valor.");
  const cents = String(Math.round(value * 100)).padStart(15, "0");
  const signature = sha1(im.padStart(12, "0") + serie.padEnd(5) + String(number).padStart(12, "0") + today.replace(/-/g, "") + "T" + "N" + "N" + cents + "0".repeat(15) + code.padStart(5, "0") + (doc.length === 14 ? "2" : "1") + doc.padStart(14, "0"), privateKey);
  const zero = (...n) => n.map((x) => t(x, "0.00")).join("");
  const rps = t("RPS", t("Assinatura", signature), t("ChaveRPS", t("InscricaoPrestador", im), t("SerieRPS", esc(serie)), t("NumeroRPS", number)),
    t("TipoRPS", "RPS"), t("DataEmissao", today), t("StatusRPS", "N"), t("TributacaoRPS", "T"), zero("ValorDeducoes", "ValorPIS", "ValorCOFINS", "ValorINSS", "ValorIR", "ValorCSLL"),
    t("CodigoServico", code), t("AliquotaServicos", Number((rate / 100).toFixed(4))), t("ISSRetido", "false"),
    t("CPFCNPJTomador", t(doc.length === 14 ? "CNPJ" : "CPF", doc)), t("RazaoSocialTomador", esc(String(nota.name).slice(0, 75))),
    t("Discriminacao", esc(String(nota.description).slice(0, 2000))), t("ValorFinalCobrado", value.toFixed(2)), zero("ValorIPI"), t("ExigibilidadeSuspensa", 0),
    t("NBS", need(f.nbs, 9, 9, "NBS")), t("cLocPrestacao", 3550308),
    t("IBSCBS", t("finNFSe", 0), t("indFinal", 1), t("cIndOp", need(f.indOp, 6, 6, "Indicador da operação")), t("indDest", 0), t("valores", t("trib", t("gIBSCBS", t("cClassTrib", need(f.ibsClass, 6, 6, "Classificação tributária")))))));
  const sender = t("CPFCNPJRemetente", t("CNPJ", cnpj));
  return official
    ? root("PedidoEnvioRPS", `<Cabecalho Versao="2">${sender}</Cabecalho>`, rps)
    : root("PedidoEnvioLoteRPS", `<Cabecalho Versao="2">${sender}${t("transacao", "true")}${t("dtInicio", today)}${t("dtFim", today)}${t("QtdRPS", 1)}</Cabecalho>`, rps);
}

export function buildSpCancel(cnpj, im, number, privateKey) {
  const inscricao = digits(im), nfe = digits(number);
  return root("PedidoCancelamentoNFe", `<Cabecalho Versao="2">${t("CPFCNPJRemetente", t("CNPJ", digits(cnpj)))}${t("transacao", "true")}</Cabecalho>`,
    t("Detalhe", t("ChaveNFe", t("InscricaoPrestador", inscricao), t("NumeroNFe", nfe)), t("AssinaturaCancelamento", sha1(inscricao.padStart(inscricao.length > 8 ? 12 : 8, "0") + nfe.padStart(12, "0"), privateKey))));
}

export function signSp(xml, privateKey, publicCert) {
  const c14n = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
  const sig = new SignedXml({ privateKey, publicCert, signatureAlgorithm: "http://www.w3.org/2000/09/xmldsig#rsa-sha1", canonicalizationAlgorithm: c14n });
  sig.addReference({ xpath: "/*", isEmptyUri: true, transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", c14n], digestAlgorithm: "http://www.w3.org/2000/09/xmldsig#sha1" });
  sig.computeSignature(xml);
  return sig.getSignedXml();
}

async function call(method, signed, tls) {
  const body = `<?xml version="1.0" encoding="UTF-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><${method}Request xmlns="${NS}"><VersaoSchema>2</VersaoSchema><MensagemXML><![CDATA[${signed}]]></MensagemXML></${method}Request></soap:Body></soap:Envelope>`;
  const text = await new Promise((resolve, reject) => {
    const req = https.request(rewrite(URL_SP), { method: "POST", ...tls, timeout: 60000, headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: `"${NS}/ws/${ACTION[method]}"`, "Content-Length": Buffer.byteLength(body) } }, (res) => {
      let out = "";
      res.on("data", (c) => (out += c));
      res.on("end", () => resolve(out));
    });
    req.on("timeout", () => req.destroy(new Error("tempo esgotado")));
    req.on("error", reject);
    req.end(body);
  });
  const xml = text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
  const errors = [...xml.matchAll(/<Erro[ >][\s\S]*?<\/Erro>/g)].map((e) => `${e[0].match(/<Codigo>([^<]*)/)?.[1] || ""} ${e[0].match(/<Descricao>([^<]*)/)?.[1] || ""}`.trim());
  const ok = /<Sucesso>true<\/Sucesso>/.test(xml);
  return { ok, xml, errors: ok || errors.length ? errors : ["A prefeitura respondeu sem detalhe."] };
}

export async function emitSp({ db, tls, panel, nota, official }) {
  const col = db.collection(`tenants/${panel}/fiscalNotes`);
  const orderId = /^[A-Za-z0-9_-]{1,100}$/.test(nota.orderId || "") ? nota.orderId : "";
  const all = (await col.where("sp", "==", true).get()).docs.map((d) => d.data());
  if (official && !all.some((n) => !n.official && ["aceita no teste", "cancelada"].includes(n.status))) throw bad("Antes, a prefeitura precisa aceitar um teste.");
  if (official && all.some((n) => n.official && ["enviando", "sem resposta"].includes(n.status))) throw bad("Há uma nota sem resposta. Confirme no portal da prefeitura antes de emitir outra.");
  if (official && orderId && all.some((n) => n.official && n.orderId === orderId && n.status === "emitida")) throw bad("Este pedido já tem nota emitida.");
  const counter = official ? "spNext" : "spTestNext";
  const ref = db.doc(`tenants/${panel}/fiscal/cadastro`);
  const { number, xml } = await db.runTransaction(async (tx) => {
    const f = (await tx.get(ref)).data() || {};
    const number = Math.max(1, Number(f[counter]) || 1);
    const xml = buildRps(f, nota, number, tls.key, official);
    tx.update(ref, { [counter]: String(number + 1) });
    return { number, xml };
  });
  const signed = signSp(xml, tls.key, tls.cert);
  const note = col.doc(`${official ? "" : "teste-"}sp-${Date.now()}-${number}`);
  await note.set({ number, kind: "service", sp: true, official, orderId, status: "enviando", xml: signed, createdAt: FieldValue.serverTimestamp() });
  let res;
  try {
    res = await call(official ? "EnvioRPS" : "TesteEnvioLoteRPS", signed, tls);
  } catch (e) {
    await note.update({ status: "sem resposta", error: String(e.message).slice(0, 300) });
    throw new HttpsError("unavailable", "A prefeitura não respondeu. Confira no portal antes de enviar de novo.");
  }
  const spNumber = res.xml.match(/<NumeroNFe>(\d+)</)?.[1] || "";
  const spCode = res.xml.match(/<CodigoVerificacao>([^<]+)</)?.[1] || "";
  await note.update({ status: res.ok ? (official ? "emitida" : "aceita no teste") : "recusada", spNumber, spCode, errors: res.errors, response: res.xml.slice(0, 20000) });
  return { ok: res.ok, number, errors: res.errors, accessKey: official ? `NFS-e ${spNumber}, verificação ${spCode}` : "teste de São Paulo" };
}

export async function cancelSp({ tls, note, data, cadastro }) {
  if (!data.official || data.status !== "emitida" || !data.spNumber) throw bad("Só dá para cancelar uma nota oficial emitida.");
  const signed = signSp(buildSpCancel(cadastro.cnpj, cadastro.cityRegistration, data.spNumber, tls.key), tls.key, tls.cert);
  let res;
  try {
    res = await call("CancelamentoNFe", signed, tls);
  } catch {
    throw new HttpsError("unavailable", "A prefeitura não respondeu. Confira no portal se a nota foi cancelada.");
  }
  await note.update({ cancelRequest: signed, cancelResponse: res.xml.slice(0, 20000), ...(res.ok ? { status: "cancelada" } : {}) });
  return { ok: res.ok, errors: res.errors };
}
