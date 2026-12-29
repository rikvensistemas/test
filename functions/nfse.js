// NFS-e Nacional, leiaute 1.02. O envio oficial só libera depois de um teste aceito do mesmo tipo.
import crypto from "node:crypto";
import https from "node:https";
import zlib from "node:zlib";
import forge from "node-forge";
import { loadRules, rewrite, rules } from "./rules.js";
import { cancelSp, emitSp } from "./sp.js";
import { emitSalvador, querySalvador } from "./salvador.js";
import { SignedXml } from "xml-crypto";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";

const KEY = defineSecret("FISCAL_KEY");
const URL_TESTE = "https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse";
const URL_OFICIAL = "https://sefin.nfse.gov.br/SefinNacional/nfse";
const bad = (m) => new HttpsError("failed-precondition", m);
const digits = (v) => String(v ?? "").replace(/\D/g, "");
const esc = (v) => String(v).replace(/[^\x20-\xFF]/g, " ").replace(/\s+/g, " ").trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const tag = (name, ...kids) => `<${name}>${kids.join("")}</${name}>`;
const need = (value, size, label) => {
  const v = digits(value);
  if (v.length !== size) throw bad(`${label}: informe ${size} números.`);
  return v;
};

export function buildDps(f, nota, number, now = new Date(), official = false) {
  const cnpj = need(f.cnpj, 14, "CNPJ");
  const city = need(f.ibge, 7, "Cidade (busque o CEP)");
  const serie = Number(digits(f.dpsSeries));
  if (!(serie >= 1 && serie <= 49999)) throw bad("Série da NFS-e deve ser de 1 a 49999.");
  const value = Number(nota.value);
  if (!(value > 0)) throw bad("Informe um valor maior que zero.");
  const doc = digits(nota.doc);
  if (![11, 14].includes(doc.length)) throw bad("CPF ou CNPJ do cliente inválido.");
  if (!esc(nota.name || "") || !esc(nota.description || "")) throw bad("Informe o nome do cliente e a descrição.");
  const rent = nota.kind === "rent";
  if (!rent && f.channel === "prefeitura") throw bad("A emissão pelo sistema da prefeitura ainda não está disponível.");
  const op = { mei: 2, simples: 3, presumido: 1, real: 1 }[f.regime];
  if (!op) throw bad("Escolha o regime da empresa.");
  // Itabuna, Salvador e São Paulo: Presumido e Real emitem serviço no sistema da prefeitura
  if (!rent && ["presumido", "real"].includes(f.regime) && ["2914802", "2927408", "3550308"].includes(city))
    throw bad("Nesta cidade, o serviço do seu regime é emitido pelo sistema da prefeitura. Essa integração ainda não está disponível.");
  const local = new Date(now.getTime() - 3 * 3600e3 - 60e3).toISOString().slice(0, 19); // Brasília, com 1 min de folga
  const id = `DPS${city}2${cnpj}${String(serie).padStart(5, "0")}${String(number).padStart(15, "0")}`;
  // MEI está dispensado dos campos de IBS/CBS
  const ibs = f.regime === "mei" ? "" : tag("IBSCBS",
    tag("cIndOp", need(f.indOp, 6, "Indicador da operação")),
    rent ? tag("bensMoveis", tag("cNCMBemMovel", need(f.ncm, 8, "NCM do item alugado")), tag("xNCMBemMovel", esc(nota.description).slice(0, 150)), tag("qtdNCMBemMovel", 1)) : "",
    tag("valores", tag("trib", tag("CST", need(f.ibsCst, 3, "CST do IBS/CBS")), tag("cClassTrib", need(f.ibsClass, 6, "Classificação tributária")))));
  const inf = tag("tpAmb", official ? 1 : 2) + tag("dhEmi", `${local}-03:00`) + tag("verAplic", "rikven-1") + tag("serie", serie) + tag("nDPS", number) +
    tag("dCompet", local.slice(0, 10)) + tag("tpEmit", 1) + tag("finNFSe", 0) + tag("cLocEmi", city) +
    tag("prest", tag("CNPJ", cnpj), f.cityRegistration ? tag("IM", esc(f.cityRegistration)) : "",
      tag("regTrib", tag("opSimpNac", op), op === 3 ? tag("regApTribSN", 1) : "", tag("regEspTrib", 0))) +
    tag("toma", tag(doc.length === 14 ? "CNPJ" : "CPF", doc), tag("xNome", esc(nota.name))) + tag("indDest", 0) +
    tag("serv", tag("locPrest", tag("cLocPrestacao", city)),
      tag("cServ", tag("cTribNac", rent ? "990401" : need(f.serviceCode, 6, "Código do serviço")),
        f.nbs ? tag("cNBS", need(f.nbs, 9, "NBS")) : "", tag("xDescServ", esc(nota.description)))) +
    tag("valores", tag("vServPrest", tag("vServ", value.toFixed(2))),
      // aluguel: sem ISS (não incidência)
      tag("trib", tag("tribMun", tag("tribISSQN", rent ? 4 : 1), tag("tpRetISSQN", 1)), tag("totTrib", tag("indTotTrib", 0)))) + ibs;
  return { id, xml: `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02"><infDPS Id="${id}">${inf}</infDPS></DPS>` };
}

export function signDps(xml, privateKey, publicCert, element = "infDPS") {
  const sig = new SignedXml({ privateKey, publicCert, signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256", canonicalizationAlgorithm: "http://www.w3.org/TR/2001/REC-xml-c14n-20010315" });
  sig.addReference({ xpath: `//*[local-name(.)='${element}']`, transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", "http://www.w3.org/TR/2001/REC-xml-c14n-20010315"], digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256" });
  sig.computeSignature(xml, { location: { reference: `//*[local-name(.)='${element}']`, action: "after" } });
  return `<?xml version="1.0" encoding="UTF-8"?>${sig.getSignedXml()}`;
}

export function pem(pfx, password) {
  const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(pfx.toString("binary")), false, password);
  const bags = (t) => p12.getBags({ bagType: t })[t] || [];
  const key = [...bags(forge.pki.oids.pkcs8ShroudedKeyBag), ...bags(forge.pki.oids.keyBag)][0].key;
  const cert = bags(forge.pki.oids.certBag).map((b) => b.cert).find((c) => c.publicKey.n.equals(key.n));
  return { key: forge.pki.privateKeyToPem(key), cert: forge.pki.certificateToPem(cert) };
}

function decrypt(text, key, context) {
  const b = Buffer.from(text, "base64");
  const d = crypto.createDecipheriv("aes-256-gcm", key, b.subarray(0, 12));
  d.setAAD(Buffer.from(context));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]);
}

const post = (url, body, tls) => new Promise((resolve, reject) => {
  const req = https.request(rewrite(url), { method: "POST", ...tls, timeout: 30000, headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, (res) => {
    let text = "";
    res.on("data", (c) => (text += c));
    res.on("end", () => resolve({ status: res.statusCode, text }));
  });
  req.on("timeout", () => req.destroy(new Error("tempo esgotado")));
  req.on("error", reject);
  req.end(body);
});

// tela antiga "Notas Fiscais" (só existe registro para pedidos de aluguel)
async function markInvoice(db, panel, orderId, status, invoiceNumber) {
  const ref = db.doc(panel === "rikven" ? `invoices/${orderId}` : `tenants/${panel}/invoices/${orderId}`);
  const issueDate = status === "emitida" ? new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10) : "";
  // falha aqui não pode esconder que a nota saiu
  await ref.update({ status, invoiceNumber, issueDate, updatedAt: FieldValue.serverTimestamp() }).catch(() => {});
}

export async function open(auth, panel) {
  const db = getFirestore();
  if (!auth || !/^[a-z0-9-]{3,30}$/.test(panel || "")) throw new HttpsError("permission-denied", "Acesso restrito.");
  const [owner, user, tenant] = await db.getAll(db.doc(`platformAdmins/${auth.uid}`), db.doc(panel === "rikven" ? `users/${auth.uid}` : `tenants/${panel}/users/${auth.uid}`), db.doc(`tenants/${panel}`));
  if (!owner.exists && !(user.data()?.active === true && user.data()?.role === "admin" && tenant.data()?.suspended !== true))
    throw new HttpsError("permission-denied", "Só o administrador do painel pode emitir.");
  const secret = (await db.doc(`fiscalCertificates/${panel}`).get()).data();
  if (!secret) throw bad("Envie o certificado A1 primeiro.");
  const key = Buffer.from(KEY.value(), "base64");
  const tls = pem(decrypt(secret.pfx, key, panel), decrypt(secret.password, key, panel).toString());
  // reserva o número antes de enviar, para nunca repetir
  const ref = db.doc(`tenants/${panel}/fiscal/cadastro`);
  await loadRules(db);
  return { db, tls };
}

export const emitirNota = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const { panel, nota } = data || {};
  const official = data?.official === true;
  const kind = nota?.kind === "rent" ? "rent" : "service";
  const { db, tls } = await open(auth, panel);
  if (!nota) throw bad("Dados da nota ausentes.");
  if (kind && (rules().off || []).includes("service")) throw bad("A emissão de NFS-e está pausada pelo sistema.");
  const cad = (await db.doc(`tenants/${panel}/fiscal/cadastro`).get()).data() || {};
  if (kind === "service" && ["presumido", "real"].includes(cad.regime) && cad.ibge === "3550308") return emitSp({ db, tls, panel, nota, official });
  if (kind === "service" && ["presumido", "real"].includes(cad.regime) && cad.ibge === "2927408") return emitSalvador({ db, tls, panel, nota, official });
  if (official) {
    const passed = await db.collection(`tenants/${panel}/fiscalNotes`).where("official", "==", false).get();
    if (!passed.docs.some((d) => d.data().kind === kind && d.data().accessKey)) throw bad("Antes de emitir de verdade, o governo precisa aceitar uma nota de teste deste tipo.");
  }
  const orderId = /^[A-Za-z0-9_-]{1,100}$/.test(nota.orderId || "") ? nota.orderId : "";
  if (official && orderId) {
    // evita nota oficial repetida para o mesmo pedido
    const same = await db.collection(`tenants/${panel}/fiscalNotes`).where("orderId", "==", orderId).get();
    if (same.docs.some((d) => d.data().official && ["emitida", "enviando", "sem resposta"].includes(d.data().status)))
      throw bad("Este pedido já tem uma nota oficial enviada. Confira em Nota fiscal antes de emitir outra.");
  }
  const counter = official ? "dpsNext" : "testNext"; // o teste não gasta a numeração oficial
  const { id, xml, number } = await db.runTransaction(async (t) => {
    const f = (await t.get(ref)).data() || {};
    const number = Math.max(1, Number(f[counter]) || 1);
    const dps = buildDps(f, nota, number, new Date(), official);
    t.update(ref, { [counter]: String(number + 1) });
    return { ...dps, number };
  });
  const note = db.doc(`tenants/${panel}/fiscalNotes/${official ? "" : "teste-"}${id}`);
  const signed = signDps(xml, tls.key, tls.cert);
  await note.set({ number, status: "enviando", kind, official, orderId, xml: signed, createdAt: FieldValue.serverTimestamp() });
  let res, body;
  try {
    res = await post(official ? URL_OFICIAL : URL_TESTE, JSON.stringify({ dpsXmlGZipB64: zlib.gzipSync(signed).toString("base64") }), tls);
    body = JSON.parse(res.text);
  } catch (e) {
    await note.update({ status: "sem resposta", error: String(e.message).slice(0, 300) });
    throw new HttpsError("unavailable", `O governo não respondeu como esperado${res ? ` (código ${res.status})` : ""}. Não envie de novo sem confirmar com o contador se a nota saiu.`);
  }
  const ok = Boolean(body.chaveAcesso);
  const errors = (body.erros || (body.erro ? [body.erro] : [])).flat().map((e) => `${e.Codigo || e.codigo || ""} ${e.Descricao || e.descricao || ""}`.trim());
  // XML da nota devolvido pelo governo
  const nfseXml = ok && body.nfseXmlGZipB64 ? zlib.gunzipSync(Buffer.from(body.nfseXmlGZipB64, "base64")).toString() : "";
  if (ok && official && orderId) await markInvoice(db, panel, orderId, "emitida", String(number));
  await note.update({ nfseXml, status: ok ? (official ? "emitida" : "aceita no teste") : "recusada", accessKey: body.chaveAcesso || "", errors, response: res.text.slice(0, 20000) });
  return { ok, number, accessKey: body.chaveAcesso || "", errors: ok || errors.length ? errors : [`Resposta ${res.status} sem detalhe.`] };
});

export function buildCancel(accessKey, cnpj, code, reason, official, now = new Date()) {
  if (!/^[0-9]{9}[0-9A-Z]{14}[0-9]{22}[0-9A-Z]{4}[0-9]$/.test(accessKey)) throw bad("Chave de acesso inválida.");
  if (![1, 2, 9].includes(code)) throw bad("Escolha o motivo.");
  const text = esc(reason || "");
  if (text.length < 15 || text.length > 255) throw bad("Explique o motivo com 15 a 255 letras.");
  const local = new Date(now.getTime() - 3 * 3600e3 - 60e3).toISOString().slice(0, 19);
  const inf = tag("tpAmb", official ? 1 : 2) + tag("verAplic", "rikven-1") + tag("dhEvento", `${local}-03:00`) + tag("CNPJAutor", cnpj) + tag("chNFSe", accessKey) +
    tag("e101101", tag("xDesc", "Cancelamento de NFS-e"), tag("cMotivo", code), tag("xMotivo", text));
  return `<pedRegEvento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02"><infPedReg Id="PRE${accessKey}101101">${inf}</infPedReg></pedRegEvento>`;
}

export const cancelarNota = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const { panel, noteId, code, reason } = data || {};
  const { db, tls } = await open(auth, panel);
  if (!/^[A-Za-z0-9-]{10,80}$/.test(noteId || "")) throw bad("Nota inválida.");
  const note = db.doc(`tenants/${panel}/fiscalNotes/${noteId}`);
  const n = (await note.get()).data();
  if (n?.ssa) throw bad("Em Salvador, o cancelamento é feito pelo portal Nota Salvador.");
  if (n?.sp) return cancelSp({ tls, note, data: n, cadastro: (await db.doc(`tenants/${panel}/fiscal/cadastro`).get()).data() || {} });
  if (!n?.accessKey || n.status === "cancelada") throw bad("Só dá para cancelar uma nota aceita e ainda não cancelada.");
  const cnpj = digits((await db.doc(`tenants/${panel}/fiscal/cadastro`).get()).data()?.cnpj);
  const signed = signDps(buildCancel(n.accessKey, cnpj, Number(code), reason, n.official === true), tls.key, tls.cert, "infPedReg");
  const url = `${n.official ? URL_OFICIAL : URL_TESTE}/${n.accessKey}/eventos`;
  let res, body;
  try {
    res = await post(url, JSON.stringify({ pedidoRegistroEventoXmlGZipB64: zlib.gzipSync(signed).toString("base64") }), tls);
    body = JSON.parse(res.text);
  } catch {
    throw new HttpsError("unavailable", "O governo não respondeu. A nota pode ou não estar cancelada: confirme com o contador.");
  }
  const ok = res.status < 300 && Boolean(body.eventoXmlGZipB64);
  const errors = (body.erros || (body.erro ? [body.erro] : [])).flat().map((e) => `${e.Codigo || e.codigo || ""} ${e.Descricao || e.descricao || ""}`.trim());
  await note.update({ cancelRequest: signed, cancelResponse: res.text.slice(0, 20000), ...(ok ? { status: "cancelada" } : {}) });
  if (ok && n.official && n.orderId) await markInvoice(db, panel, n.orderId, "pendente", "");
  return { ok, errors: ok || errors.length ? errors : [`Resposta ${res.status} sem detalhe.`] };
});

export const consultarPrefeitura = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const { panel, noteId } = data || {};
  const { db, tls } = await open(auth, panel);
  if (!/^(teste-)?ssa-[0-9-]{5,60}$/.test(noteId || "")) throw bad("Nota inválida.");
  const note = db.doc(`tenants/${panel}/fiscalNotes/${noteId}`);
  return querySalvador({ tls, note, data: (await note.get()).data() || {}, cadastro: (await db.doc(`tenants/${panel}/fiscal/cadastro`).get()).data() || {} });
});
