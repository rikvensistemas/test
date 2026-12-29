// Carta de correção (só NF-e) e inutilização de numeração.
import { FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { open } from "./nfse.js";
import { endpoint, NS, send, UFS, signNfce, ufOfKey } from "./nfce.js";
import { STATES } from "./states.js";
import { eventProc } from "./proc.js";

const KEY = defineSecret("FISCAL_KEY");
const CONDICOES = 'A Carta de Correção é disciplinada pelo § 1º-A do art. 7º do Convênio S/N, de 15 de dezembro de 1970 e pode ser utilizada para regularização de erro ocorrido na emissão de documento fiscal, desde que o erro não esteja relacionado com: I - as variáveis que determinam o valor do imposto tais como: base de cálculo, alíquota, diferença de preço, quantidade, valor da operação ou da prestação; II - a correção de dados cadastrais que implique mudança do remetente ou do destinatário; III - a data de emissão ou de saída.';
const bad = (m) => new HttpsError("failed-precondition", m);
const t = (name, ...kids) => `<${name}>${kids.join("")}</${name}>`;
const clean = (v, max) => String(v ?? "").replace(/[^\x20-\xFF]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const brt = () => new Date(Date.now() - 3 * 3600e3 - 60e3).toISOString().slice(0, 19);
const soap = (service, body) => `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="${NS}/wsdl/${service}">${body}</nfeDadosMsg></soap12:Body></soap12:Envelope>`;
async function call(url, body, tls) {
  try {
    return await send(url, body, tls);
  } catch {
    throw new HttpsError("unavailable", "A SEFAZ não respondeu. Confirme se o pedido foi registrado antes de repetir.");
  }
}

export function buildCce(key, cnpj, text, seq, official) {
  const correction = clean(text, 1000);
  if (correction.length < 15) throw bad("Escreva a correção com pelo menos 15 letras.");
  if (seq > 20) throw bad("Esta nota já tem o máximo de 20 cartas de correção.");
  const det = `<detEvento versao="1.00">${t("descEvento", "Carta de Correcao")}${t("xCorrecao", correction)}${t("xCondUso", CONDICOES)}</detEvento>`;
  const inf = `<infEvento Id="ID110110${key}${String(seq).padStart(2, "0")}">${t("cOrgao", key.slice(0, 2))}${t("tpAmb", official ? 1 : 2)}${t("CNPJ", cnpj)}${t("chNFe", key)}${t("dhEvento", `${brt()}-03:00`)}${t("tpEvento", 110110)}${t("nSeqEvento", seq)}${t("verEvento", "1.00")}${det}</infEvento>`;
  return `<envEvento xmlns="${NS}" versao="1.00"><idLote>1</idLote><evento xmlns="${NS}" versao="1.00">${inf}</evento></envEvento>`;
}

export function buildInut(cUF, cnpj, model, serie, from, to, reason, official, year = brt().slice(2, 4)) {
  if (!(serie >= 1 && serie <= 889)) throw bad("Série inválida.");
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to - from > 999) throw bad("Informe um intervalo de até 1000 números.");
  const why = clean(reason, 255);
  if (why.length < 15) throw bad("Explique o motivo com pelo menos 15 letras.");
  const pad = (v, n) => String(v).padStart(n, "0");
  const id = `ID${cUF}${year}${cnpj}${model}${pad(serie, 3)}${pad(from, 9)}${pad(to, 9)}`;
  const inf = `<infInut Id="${id}">${t("tpAmb", official ? 1 : 2)}${t("xServ", "INUTILIZAR")}${t("cUF", cUF)}${t("ano", year)}${t("CNPJ", cnpj)}${t("mod", model)}${t("serie", serie)}${t("nNFIni", from)}${t("nNFFin", to)}${t("xJust", why)}</infInut>`;
  return `<inutNFe xmlns="${NS}" versao="4.00">${inf}</inutNFe>`;
}

export const cartaCorrecao = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const { panel, noteId, text } = data || {};
  const { db, tls } = await open(auth, panel);
  if (!/^(teste-)?nfce-\d{44}$/.test(noteId || "")) throw bad("Nota inválida.");
  const note = db.doc(`tenants/${panel}/fiscalNotes/${noteId}`);
  const n = (await note.get()).data();
  if (n?.kind !== "nfe" || !["aceita no teste", "emitida"].includes(n.status)) throw bad("A carta de correção vale só para NF-e autorizada.");
  const cnpj = String((await db.doc(`tenants/${panel}/fiscal/cadastro`).get()).data()?.cnpj || "").replace(/\D/g, "");
  const seq = (n.corrections?.length || 0) + 1;
  const signed = signNfce(buildCce(n.nfceKey, cnpj, text, seq, n.official === true), tls.key, tls.cert, "infEvento", "infEvento");
  const url = endpoint(ufOfKey(n.nfceKey), 55, n.official).ev;
  const res = await call(url, soap("NFeRecepcaoEvento4", signed), tls);
  const part = res.match(/<infEvento[\s\S]*?<\/infEvento>/)?.[0] || res;
  const status = part.match(/<cStat>(\d+)</)?.[1] || "";
  const ok = ["135", "136"].includes(status);
  if (ok) await note.update({ corrections: FieldValue.arrayUnion({ seq, xml: eventProc(signed, res) }) });
  return { ok, message: ok ? "Carta de correção registrada." : `${status} ${part.match(/<xMotivo>([^<]*)</)?.[1] || "Resposta sem detalhe."}` };
});

export const inutilizarNumeros = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const { panel, from, to, reason } = data || {};
  const model = data?.model === 55 ? 55 : 65;
  const kind = model === 55 ? "nfe" : "nfce";
  const official = data?.official === true;
  const { db, tls } = await open(auth, panel);
  const notes = (await db.collection(`tenants/${panel}/fiscalNotes`).where("kind", "==", kind).get()).docs.map((d) => d.data());
  if (official && !notes.some((n) => !n.official && ["aceita no teste", "cancelada"].includes(n.status))) throw bad("Antes, a SEFAZ precisa aceitar uma nota de teste deste tipo.");
  if (notes.some((n) => (n.official === true) === official && ["aceita no teste", "emitida", "cancelada", "enviando", "sem resposta", "contingência"].includes(n.status) && n.number >= Number(from) && n.number <= Number(to)))
    throw bad("Há nota já usada ou sem resposta nesse intervalo.");
  const f = (await db.doc(`tenants/${panel}/fiscal/cadastro`).get()).data() || {};
  const uf = f.uf;
  if (!STATES[uf]) throw bad("Busque o CEP da empresa no cadastro.");
  const xml = buildInut(UFS[uf], String(f.cnpj || "").replace(/\D/g, ""), model, Number(f[`${kind}Series`]), Number(from), Number(to), reason, official);
  const signed = signNfce(xml, tls.key, tls.cert, "infInut", "infInut");
  const res = await call(endpoint(uf, model, official).inut, soap("NFeInutilizacao4", signed), tls);
  const status = res.match(/<cStat>(\d+)</)?.[1] || "";
  const ok = status === "102";
  await db.collection(`tenants/${panel}/fiscalNotes`).add({ kind: "inutilizacao", model, official, number: Number(from), status: ok ? "inutilizada" : "recusada", xml: signed, response: res.slice(0, 20000), createdAt: FieldValue.serverTimestamp() });
  return { ok, message: ok ? "Numeração inutilizada." : `${status} ${res.match(/<xMotivo>([^<]*)</)?.[1] || "Resposta sem detalhe."}` };
});
