// NF-e (55) e NFC-e (65), Bahia, Simples Nacional. A nota oficial só libera depois de um teste aceito do mesmo tipo.
import crypto from "node:crypto";
import https from "node:https";
import { SignedXml } from "xml-crypto";
import { FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { open } from "./nfse.js";
import { eventProc, nfeProc } from "./proc.js";
import { STATES, SVC } from "./states.js";
import { rewrite, rules } from "./rules.js";

// endereço do estado emitente; a chave da nota diz qual é o estado
export const endpoint = (uf, model, official) => STATES[uf][model][official ? 1 : 0];
export const ufOfKey = (key) => Object.keys(UFS).find((uf) => String(UFS[uf]) === key.slice(0, 2));

const KEY = defineSecret("FISCAL_KEY");
export const NS = "http://www.portalfiscal.inf.br/nfe";
// código IBGE de cada estado
export const UFS = { RO: 11, AC: 12, AM: 13, RR: 14, PA: 15, AP: 16, TO: 17, MA: 21, PI: 22, CE: 23, RN: 24, PB: 25, PE: 26, AL: 27, SE: 28, BA: 29, MG: 31, ES: 32, RJ: 33, SP: 35, PR: 41, SC: 42, RS: 43, MS: 50, MT: 51, GO: 52, DF: 53 };
// SVC-RS: servidor reserva da NF-e para a Bahia. [teste, oficial]
const bad = (m) => new HttpsError("failed-precondition", m);
const digits = (v) => String(v ?? "").replace(/\D/g, "");
const txt = (v, label, max = 60) => {
  const t = String(v ?? "").replace(/[^\x20-\xFF]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
  if (!t) throw bad(`Informe: ${label}.`);
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
};
const need = (v, size, label) => {
  if (digits(v).length !== size) throw bad(`${label}: informe ${size} números.`);
  return digits(v);
};
const t = (name, ...kids) => `<${name}>${kids.join("")}</${name}>`;

function checkDigit(key) {
  let sum = 0;
  for (let i = 0; i < key.length; i++) sum += Number(key[key.length - 1 - i]) * (2 + (i % 8));
  const d = 11 - (sum % 11);
  return d > 9 ? 0 : d;
}

export function buildNfce(f, sale, number, now = new Date(), official = false, privateKey = null) {
  const st = STATES[f.uf];
  if (!st) throw bad("Busque o CEP da empresa no cadastro para definir o estado.");
  const env = official ? 1 : 0;
  if (!["simples", "mei", "presumido", "real"].includes(f.regime)) throw bad("Escolha o regime da empresa no cadastro.");
  const normal = f.regime === "presumido" || f.regime === "real";
  // PIS e Cofins acabam quando a CBS começa a ser cobrada (1º/03/2027)
  const pisCofins = normal && new Date(now.getTime() - 3 * 3600e3).toISOString().slice(0, 10) < (rules().pisCofinsEnd || "2027-03-01");
  const cnpj = need(f.cnpj, 14, "CNPJ");
  const full = sale.model === 55; // 55 = NF-e
  // contingência off-line: só NFC-e, quando a SEFAZ ou a internet caem
  const off = sale.contingency === true && !full; // NFC-e off-line
  const svc = sale.contingency === true && full; // NF-e pelo servidor reserva
  if (sale.contingency === true && String(sale.reason || "").trim().length < 15) throw bad("Explique o motivo da contingência com pelo menos 15 letras.");
  const serie = Number(digits(full ? f.nfeSeries : f.nfceSeries));
  if (!(serie >= 1 && serie <= 889)) throw bad("A série deve ser de 1 a 889.");
  const list = Array.isArray(sale.items) ? sale.items : [];
  if (!list.length || list.length > 50) throw bad("Informe de 1 a 50 produtos.");
  const percent = (v) => {
    const n = Number(v);
    if (v === "" || v === undefined || !(n >= 0 && n <= 100)) throw bad("Alíquotas de IBS e CBS: informe um número de 0 a 100.");
    return n;
  };
  // devolução: NF-e de entrada que aponta para a nota da venda
  const ref = digits(sale.refKey);
  if (sale.refKey) {
    if (!full) throw bad("A devolução é sempre por NF-e.");
    if (ref.length !== 44 || ref.slice(6, 20) !== cnpj || !["55", "65"].includes(ref.slice(20, 22))) throw bad("Chave da nota devolvida inválida ou de outra empresa.");
    sale = { ...sale, payment: "90" };
  }
  // NF-e identifica o comprador. Dentro ou fora da Bahia.
  let dest = "", outside = false, contributor = false;
  if (full) {
    const d = sale.dest || {};
    const doc = digits(d.doc), ie = digits(d.ie);
    if (![11, 14].includes(doc.length)) throw bad("CPF ou CNPJ do comprador inválido.");
    const uf = String(d.uf || f.uf).trim().toUpperCase();
    if (!UFS[uf]) throw bad("UF do comprador inválida.");
    if (!digits(d.ibge).startsWith(String(UFS[uf]))) throw bad("O código IBGE não é do estado do comprador.");
    outside = uf !== f.uf;
    contributor = Boolean(ie);
    // venda interestadual para não contribuinte no regime normal exige o DIFAL, ainda não calculado
    dest = t("dest", t(doc.length === 14 ? "CNPJ" : "CPF", doc), t("xNome", official ? txt(d.name, "nome do comprador") : "NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL"),
      t("enderDest", t("xLgr", txt(d.street, "rua do comprador")), t("nro", txt(d.number, "número do comprador")), t("xBairro", txt(d.district, "bairro do comprador")), t("cMun", need(d.ibge, 7, "Código IBGE do comprador")), t("xMun", txt(d.city, "cidade do comprador")), t("UF", uf), t("CEP", need(d.cep, 8, "CEP do comprador")), t("cPais", 1058), t("xPais", "Brasil")),
      t("indIEDest", ie ? 1 : 9), ie ? t("IE", ie) : "");
  }
  // padrões definidos na Central para campos deixados em branco
  const def = rules();
  const fill = (i) => (i.ibsCst === "000" ? { ...i, ibsClass: i.ibsClass || def.ibsClass, pIbsUf: i.pIbsUf || def.pIbsUf, pIbsMun: i.pIbsMun || def.pIbsMun, pCbs: i.pCbs || def.pCbs } : i);
  const items = list.map(fill).map((i) => {
    const cents = Math.round(Number(i.price) * 100), qty = Number(i.quantity);
    if (!(cents > 0) || !(qty > 0) || !Number.isInteger(qty)) throw bad("Quantidade inteira e preço maiores que zero.");
    // substituição tributária: o ICMS já foi recolhido antes (revenda)
    const st = normal ? digits(i.icmsCst) === "60" : digits(i.csosn) === "500";
    if (!normal && !["102", "500"].includes(digits(i.csosn))) throw bad("CSOSN disponível: 102 ou 500 (substituição tributária).");
    if (normal && !["", "00", "60"].includes(digits(i.icmsCst))) throw bad("CST do ICMS disponível: 00 ou 60 (substituição tributária).");
    // Imposto Seletivo: só quem fabrica ou importa o produto informa
    const sum = cents * qty;
    let is = null;
    if (i.pIs) {
      const rate = percent(i.pIs);
      is = { cst: need(i.isCst, 3, "CST do Imposto Seletivo"), cls: need(i.isClass, 6, "Classificação do Imposto Seletivo"), base: sum, rate, value: Math.round((sum * rate) / 100) };
    }
    let tax = { icms: 0, pis: 0, cofins: 0, pIcms: 0, pPis: 0, pCofins: 0 };
    if (normal) {
      const pIcms = st ? 0 : percent(i.pIcms), pPis = pisCofins ? percent(i.pPis) : 0, pCofins = pisCofins ? percent(i.pCofins) : 0;
      tax = { pIcms, pPis, pCofins, icms: Math.round((sum * pIcms) / 100), pis: Math.round((sum * pPis) / 100), cofins: Math.round((sum * pCofins) / 100) };
      if (!i.ibsCst) throw bad("No Lucro Presumido, informe o IBS/CBS de cada produto.");
    }
    // DIFAL: Lucro Presumido vendendo a consumidor de outro estado (base única)
    let difal = null;
    if (normal && outside && !contributor && !ref) {
      if (st) throw bad("Venda interestadual a consumidor com substituição tributária ainda não está disponível.");
      const inter = tax.pIcms, internal = percent(i.pIcmsDest), fund = i.pFcp ? percent(i.pFcp) : 0;
      if (![4, 7, 12].includes(inter)) throw bad("Na venda para outro estado, a alíquota de ICMS é 4, 7 ou 12%.");
      if (internal < inter) throw bad("A alíquota interna do destino não pode ser menor que a interestadual.");
      difal = { inter, internal, fund, value: Math.round((sum * (internal - inter)) / 100), fundValue: Math.round((sum * fund) / 100) };
    }
    // IBS/CBS: 000 integral, 200 com redução, 400 isenção, 410 imunidade
    let ibs = null;
    if (i.ibsCst || i.ibsClass) {
      const cst = digits(i.ibsCst);
      if (!["000", "200", "400", "410"].includes(cst)) throw bad("CST do IBS/CBS disponível: 000, 200, 400 ou 410.");
      const taxed = cst === "000" || cst === "200";
      const red = cst === "200" ? percent(i.pRed) : 0;
      const base = taxed ? sum + (is?.value ?? 0) - tax.icms - tax.pis - tax.cofins - (difal ? difal.value + difal.fundValue : 0) : 0;
      const rate = taxed ? [percent(i.pIbsUf), percent(i.pIbsMun), percent(i.pCbs)] : [0, 0, 0];
      const effective = rate.map((r) => Number((r * (1 - red / 100)).toFixed(4)));
      ibs = { cst, taxed, red, cls: need(i.ibsClass, 6, "Classificação tributária do IBS/CBS"), base, rate, effective, value: effective.map((r) => Math.round((base * r) / 100)) };
    }
    return { st, difal, sumCents: sum, tax, is, ibs, name: txt(i.name, "nome do produto", 120), ncm: need(i.ncm, 8, "NCM"), cfop: need(i.cfop, 4, "CFOP"), qty, unit: (cents / 100).toFixed(2), sum: cents * qty };
  });
  const total = (items.reduce((n, i) => n + i.sum, 0) / 100).toFixed(2);
  if (items.some((i) => i.ibs) && !items.every((i) => i.ibs)) throw bad("Informe o IBS/CBS em todos os produtos da nota, ou em nenhum.");
  const m = (c) => (c / 100).toFixed(2);
  const p4 = (r) => r.toFixed(4);
  const itemIs = (i) => (i.is ? t("IS", t("CSTIS", i.is.cst), t("cClassTribIS", i.is.cls), t("vBCIS", m(i.is.base)), t("pIS", p4(i.is.rate)), t("vIS", m(i.is.value))) : "");
  const part = (i, group, rateTag, valueTag, k) => t(group, t(rateTag, p4(i.ibs.rate[k])), i.ibs.red ? t("gRed", t("pRedAliq", p4(i.ibs.red)), t("pAliqEfet", p4(i.ibs.effective[k]))) : "", t(valueTag, m(i.ibs.value[k])));
  const itemIbs = (i) => i.ibs ? t("IBSCBS", t("CST", i.ibs.cst), t("cClassTrib", i.ibs.cls), i.ibs.taxed ? t("gIBSCBS", t("vBC", m(i.ibs.base)),
    part(i, "gIBSUF", "pIBSUF", "vIBSUF", 0), part(i, "gIBSMun", "pIBSMun", "vIBSMun", 1), t("vIBS", m(i.ibs.value[0] + i.ibs.value[1])), part(i, "gCBS", "pCBS", "vCBS", 2)) : "") : "";
  const m2 = (c) => (c / 100).toFixed(2);
  const simple = (name) => t(name, t(`${name}Outr`, t("CST", 49), t("vBC", "0.00"), t(`p${name}`, "0.00"), t(`v${name}`, "0.00")));
  const taxed = (name, i, rate, value) => t(name, t(`${name}Aliq`, t("CST", "01"), t("vBC", m2(i.sumCents)), t(`p${name}`, rate.toFixed(4)), t(`v${name}`, m2(value))));
  const federalAndState = (i) => normal
    ? [t("ICMS", i.st ? t("ICMS60", t("orig", 0), t("CST", 60)) : t("ICMS00", t("orig", 0), t("CST", "00"), t("modBC", 3), t("vBC", m2(i.sumCents)), t("pICMS", i.tax.pIcms.toFixed(4)), t("vICMS", m2(i.tax.icms)))),
       pisCofins ? taxed("PIS", i, i.tax.pPis, i.tax.pis) + taxed("COFINS", i, i.tax.pCofins, i.tax.cofins) : ""]
    : [t("ICMS", i.st ? t("ICMSSN500", t("orig", 0), t("CSOSN", 500)) : t("ICMSSN102", t("orig", 0), t("CSOSN", 102))), simple("PIS"), simple("COFINS")];
  if (!["01", "03", "04", "17", "90"].includes(sale.payment) || (sale.payment === "90" && !ref)) throw bad("Escolha a forma de pagamento.");
  const local = new Date(now.getTime() - 3 * 3600e3 - 60e3).toISOString().slice(0, 19);
  const code = String(crypto.randomInt(10000000, 99999999));
  const base = `${UFS[f.uf]}${local.slice(2, 4)}${local.slice(5, 7)}${cnpj}${full ? 55 : 65}${String(serie).padStart(3, "0")}${String(number).padStart(9, "0")}${off ? 9 : svc ? (st.svc === "SVCAN" ? 6 : 7) : 1}${code}`;
  const key = base + checkDigit(base);
  const ide = t("ide", t("cUF", UFS[f.uf]), t("cNF", code), t("natOp", ref ? "DEVOLUCAO DE VENDA" : "VENDA"), t("mod", full ? 55 : 65), t("serie", serie), t("nNF", number), t("dhEmi", `${local}-03:00`), t("tpNF", ref ? 0 : 1), t("idDest", outside ? 2 : 1),
    t("cMunFG", need(f.ibge, 7, "Cidade (busque o CEP)")), t("tpImp", full ? 1 : 4), t("tpEmis", off ? 9 : svc ? (st.svc === "SVCAN" ? 6 : 7) : 1), t("cDV", key.slice(-1)), t("tpAmb", official ? 1 : 2), t("finNFe", ref ? 4 : 1), t("indFinal", contributor ? 0 : 1), t("indPres", 1), t("procEmi", 0), t("verProc", "rikven-1"), off || svc ? t("dhCont", `${local}-03:00`) + t("xJust", txt(sale.reason, "motivo", 255)) : "", ref ? t("NFref", t("refNFe", ref)) : "");
  const emit = t("emit", t("CNPJ", cnpj), t("xNome", txt(f.legalName, "razão social")),
    t("enderEmit", t("xLgr", txt(f.street, "rua")), t("nro", txt(f.streetNumber, "número do endereço")), t("xBairro", txt(f.district, "bairro")), t("cMun", digits(f.ibge)), t("xMun", txt(f.city, "cidade")), t("UF", f.uf), t("CEP", need(f.cep, 8, "CEP")), t("cPais", 1058), t("xPais", "Brasil"), t("fone", need(f.phone, Math.min(14, Math.max(10, digits(f.phone).length)), "Telefone da empresa"))),
    t("IE", need(f.stateRegistration, Math.min(14, Math.max(2, digits(f.stateRegistration).length)), "Inscrição estadual")), t("CRT", f.regime === "mei" ? 4 : normal ? 3 : 1));
  // em homologação, o primeiro item leva obrigatoriamente o aviso
  // CFOP: 5 dentro do estado e 6 fora; na devolução, 1 e 2
  const first = ref ? (outside ? "2" : "1") : outside ? "6" : "5";
  if (!items.every((i) => i.cfop.startsWith(first))) throw bad(`Nesta operação o CFOP começa com ${first}. Confirme com o contador.`);
  const itemDifal = (i) => i.difal ? t("ICMSUFDest", t("vBCUFDest", m2(i.sumCents)), t("vBCFCPUFDest", m2(i.sumCents)), t("pFCPUFDest", i.difal.fund.toFixed(4)), t("pICMSUFDest", i.difal.internal.toFixed(4)), t("pICMSInter", i.difal.inter.toFixed(2)), t("pICMSInterPart", "100.0000"), t("vFCPUFDest", m2(i.difal.fundValue)), t("vICMSUFDest", m2(i.difal.value)), t("vICMSUFRemet", "0.00")) : "";
  const det = items.map((i, n) => `<det nItem="${n + 1}">${t("prod", t("cProd", n + 1), t("cEAN", "SEM GTIN"), t("xProd", n || official ? i.name : "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL"),
    t("NCM", i.ncm), t("CFOP", i.cfop), t("uCom", "UN"), t("qCom", i.qty), t("vUnCom", i.unit), t("vProd", (i.sum / 100).toFixed(2)), t("cEANTrib", "SEM GTIN"), t("uTrib", "UN"), t("qTrib", i.qty), t("vUnTrib", i.unit), t("indTot", 1))}${
    t("imposto", ...federalAndState(i), itemDifal(i), itemIs(i), itemIbs(i))}</det>`).join("");
  const zero = (...names) => names.map((n) => t(n, "0.00")).join("");
  const sum = (k) => items.reduce((n, i) => n + (k === "base" ? i.ibs.base : i.ibs.value[k]), 0);
  const dif = () => t("vDif", "0.00") + t("vDevTrib", "0.00");
  const credit = () => t("vCredPres", "0.00") + t("vCredPresCondSus", "0.00");
  const ibsTotals = items[0].ibs ? t("IBSCBSTot", t("vBCIBSCBS", m(sum("base"))),
    t("gIBS", t("gIBSUF", dif(), t("vIBSUF", m(sum(0)))), t("gIBSMun", dif(), t("vIBSMun", m(sum(1)))), t("vIBS", m(sum(0) + sum(1))), credit()),
    t("gCBS", dif(), t("vCBS", m(sum(2))), credit())) : "";
  const isSum = items.reduce((n, i) => n + (i.is?.value ?? 0), 0);
  const isTotal = items.some((i) => i.is) ? t("ISTot", t("vIS", m(isSum))) : "";
  const totals = t("total", t("ICMSTot", t("vBC", m(normal ? items.reduce((n, i) => n + (i.st ? 0 : i.sumCents), 0) : 0)), t("vICMS", m(items.reduce((n, i) => n + i.tax.icms, 0))), zero("vICMSDeson"), items.some((i) => i.difal) ? t("vFCPUFDest", m(items.reduce((n, i) => n + (i.difal?.fundValue ?? 0), 0))) + t("vICMSUFDest", m(items.reduce((n, i) => n + (i.difal?.value ?? 0), 0))) + t("vICMSUFRemet", "0.00") : "", zero("vFCP", "vBCST", "vST", "vFCPST", "vFCPSTRet"), t("vProd", total), zero("vFrete", "vSeg", "vDesc", "vII", "vIPI", "vIPIDevol"), t("vPIS", m(items.reduce((n, i) => n + i.tax.pis, 0))), t("vCOFINS", m(items.reduce((n, i) => n + i.tax.cofins, 0))), zero("vOutro"), t("vNF", total)), isTotal, ibsTotals);
  const pay = t("pag", t("detPag", t("tPag", sale.payment), t("vPag", ref ? "0.00" : total), ["01", "90"].includes(sale.payment) ? "" : t("card", t("tpIntegra", 2))));
  // responsável técnico: só entra quando os quatro dados estão completos
  const rt = f.respTec || {};
  let tech = "";
  if (digits(rt.cnpj).length === 14 && rt.contact && rt.email && digits(rt.phone).length >= 10) {
    const csrt = rt.csrt && rt.csrtId ? t("idCSRT", digits(rt.csrtId).padStart(2, "0")) + t("hashCSRT", crypto.createHash("sha1").update(String(rt.csrt).trim() + key).digest("base64")) : "";
    tech = t("infRespTec", t("CNPJ", digits(rt.cnpj)), t("xContato", txt(rt.contact, "contato")), t("email", txt(rt.email, "e-mail")), t("fone", digits(rt.phone).slice(0, 14)), csrt);
  }
  const inf = `<infNFe Id="NFe${key}" versao="4.00">${ide}${emit}${dest}${det}${totals}${t("transp", t("modFrete", 9))}${pay}${f.regime === "simples" ? t("infAdic", t("infCpl", "DOCUMENTO EMITIDO POR ME OU EPP OPTANTE PELO SIMPLES NACIONAL. NAO GERA DIREITO A CREDITO FISCAL DE IPI.")) : ""}${tech}</infNFe>`;
  // QR Code versão 3 (emissão normal): dispensa o código de segurança (CSC)
  let qrUrl = `${st.qr[env]}?p=${key}|3|${official ? 1 : 2}`;
  if (off) {
    // QR Code v3 off-line: dados da venda assinados com o certificado (consumidor não identificado)
    const data = `${key}|3|${official ? 1 : 2}|${local.slice(8, 10)}|${total}||`;
    qrUrl = `${qrUrl.split("?p=")[0]}?p=${data}|${crypto.sign("RSA-SHA1", Buffer.from(data), privateKey).toString("base64")}`;
  }
  const supl = t("infNFeSupl", t("qrCode", qrUrl), t("urlChave", st.url[env]));
  const print = {
    name: f.legalName, cnpj, ie: digits(f.stateRegistration), address: `${f.street}, ${f.streetNumber}, ${f.district}, ${f.city}/${f.uf}`, serie, number, date: `${local}-03:00`,
    items: items.map((i, n) => ({ name: n || official ? String(sale.items[n].name) : "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL", qty: i.qty, unit: i.unit, total: (i.sum / 100).toFixed(2) })),
    total, payment: sale.payment, key, test: !official, contingency: off,
    ibs: items.reduce((n, i) => n + (i.ibs ? i.ibs.value[0] + i.ibs.value[1] : 0), 0) / 100,
    cbs: items.reduce((n, i) => n + (i.ibs?.value[2] ?? 0), 0) / 100,
    qr: qrUrl, url: st.url[env],
  };
  return { key, print: full ? null : print, xml: `<NFe xmlns="${NS}">${inf}${full ? "" : supl}</NFe>` };
}

export function signNfce(xml, privateKey, publicCert, element = "infNFe", after) {
  const c14n = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
  const sig = new SignedXml({ privateKey, publicCert, signatureAlgorithm: "http://www.w3.org/2000/09/xmldsig#rsa-sha1", canonicalizationAlgorithm: c14n });
  sig.addReference({ xpath: `//*[local-name(.)='${element}']`, transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", c14n], digestAlgorithm: "http://www.w3.org/2000/09/xmldsig#sha1" });
  after ||= xml.includes("<infNFeSupl>") ? "infNFeSupl" : "infNFe";
  sig.computeSignature(xml, { location: { reference: `//*[local-name(.)='${after}']`, action: "after" } });
  return sig.getSignedXml();
}

export const send = (url, body, tls) => new Promise((resolve, reject) => {
  const req = https.request(rewrite(url), { method: "POST", ...tls, timeout: 30000, headers: { "Content-Type": "application/soap+xml; charset=utf-8", "Content-Length": Buffer.byteLength(body) } }, (res) => {
    let text = "";
    res.on("data", (c) => (text += c));
    res.on("end", () => resolve(text));
  });
  req.on("timeout", () => req.destroy(new Error("tempo esgotado")));
  req.on("error", reject);
  req.end(body);
});

export const emitirNfceTeste = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const { panel, sale } = data || {};
  const { db, tls } = await open(auth, panel);
  const official = data?.official === true;
  const model = sale?.model === 55 ? 55 : 65;
  const kind = model === 55 ? "nfe" : "nfce";
  if (official) {
    const all = (await db.collection(`tenants/${panel}/fiscalNotes`).where("kind", "==", kind).get()).docs.map((d) => d.data());
    if (!all.some((n) => !n.official && !n.fromCaixa && ["aceita no teste", "cancelada"].includes(n.status))) throw bad("Antes de emitir de verdade, a SEFAZ precisa aceitar uma nota de teste deste tipo.");
    // na contingência, o operador pode seguir com OUTRA venda, confirmando que não é a mesma
    if (!(sale?.contingency && sale.otherSale) && all.some((n) => n.official && ["enviando", "sem resposta"].includes(n.status))) throw bad("Há uma nota oficial sem resposta. Confirme com o contador se ela saiu antes de emitir outra.");
  }
  const orderId = /^[A-Za-z0-9_-]{1,100}$/.test(sale?.orderId || "") ? sale.orderId : "";
  if (official && orderId) {
    const same = await db.collection(`tenants/${panel}/fiscalNotes`).where("orderId", "==", orderId).get();
    if (same.docs.some((d) => d.data().official && ["emitida", "enviando", "sem resposta", "contingência"].includes(d.data().status)))
      throw bad("Este pedido já tem uma nota oficial enviada. Confira em Nota fiscal antes de emitir outra.");
  }
  if ((rules().off || []).includes(kind)) throw bad("A emissão desta nota está pausada pelo sistema.");
  const counter = `${kind}${official ? "Next" : "TestNext"}`;
  const ref = db.doc(`tenants/${panel}/fiscal/cadastro`);
  const respTec = (await db.doc("platformMeta/_responsavel").get()).data();
  const { key, xml, number, print } = await db.runTransaction(async (tx) => {
    const f = (await tx.get(ref)).data() || {};
    const number = Math.max(1, Number(f[counter]) || 1);
    const built = buildNfce({ ...f, respTec }, sale || {}, number, new Date(), official, tls.key);
    tx.update(ref, { [counter]: String(number + 1) });
    return { ...built, number };
  });
  const signed = signNfce(xml, tls.key, tls.cert);
  const note = db.doc(`tenants/${panel}/fiscalNotes/${official ? "" : "teste-"}nfce-${key}`);
  await note.set({ number, kind, official, orderId, status: "enviando", xml: signed, createdAt: FieldValue.serverTimestamp() });
  const soap = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="${NS}/wsdl/NFeAutorizacao4"><enviNFe xmlns="${NS}" versao="4.00"><idLote>${number}</idLote><indSinc>1</indSinc>${signed}</enviNFe></nfeDadosMsg></soap12:Body></soap12:Envelope>`;
  if (sale.contingency && model === 65) {
    // não envia agora: guarda assinada para imprimir e transmitir depois
    await note.update({ status: "contingência", nfceKey: key, print: { ...print, protocol: "" } });
    return { ok: true, key, message: "Nota em contingência guardada. Imprima duas vias e transmita quando o sistema voltar." };
  }
  let text;
  try {
    text = await send(sale.contingency && model === 55 ? SVC[STATES[ufOfKey(key)].svc][official ? 1 : 0].aut : endpoint(ufOfKey(key), model, official).aut, soap, tls);
  } catch (e) {
    await note.update({ status: "sem resposta", error: String(e.message).slice(0, 300) });
    throw new HttpsError("unavailable", `Não foi possível falar com a SEFAZ: ${String(e.message).slice(0, 120)}`);
  }
  // a resposta do protocolo (infProt) vale mais que a do lote
  const part = text.match(/<infProt[\s\S]*?<\/infProt>/)?.[0] || text;
  const status = part.match(/<cStat>(\d+)</)?.[1] || "";
  const reason = part.match(/<xMotivo>([^<]*)</)?.[1] || "Resposta sem detalhe.";
  const ok = status === "100";
  const protocol = part.match(/<nProt>(\d+)</)?.[1] || "";
  await note.update({ procXml: ok ? nfeProc(signed, text) : "", nfceKey: key, protocol, ...(ok && print ? { print: { ...print, protocol } } : {}), status: ok ? (official ? "emitida" : "aceita no teste") : "recusada", errors: ok ? [] : [`${status} ${reason}`], response: text.slice(0, 20000) });
  return { ok, key, message: `${status} ${reason}`.trim() };
});


export function buildNfceCancel(key, protocol, cnpj, reason, now = new Date(), official = false) {
  if (!/^\d{44}$/.test(key || "") || !/^\d{15}$/.test(protocol || "")) throw bad("Esta nota não tem protocolo de autorização.");
  if (String(reason || "").trim().length < 15) throw bad("Explique o motivo com pelo menos 15 letras.");
  const local = new Date(now.getTime() - 3 * 3600e3 - 60e3).toISOString().slice(0, 19);
  const det = `<detEvento versao="1.00">${t("descEvento", "Cancelamento")}${t("nProt", protocol)}${t("xJust", txt(reason, "motivo", 255))}</detEvento>`;
  const inf = `<infEvento Id="ID110111${key}01">${t("cOrgao", key.slice(0, 2))}${t("tpAmb", official ? 1 : 2)}${t("CNPJ", cnpj)}${t("chNFe", key)}${t("dhEvento", `${local}-03:00`)}${t("tpEvento", 110111)}${t("nSeqEvento", 1)}${t("verEvento", "1.00")}${det}</infEvento>`;
  return `<envEvento xmlns="${NS}" versao="1.00"><idLote>1</idLote><evento xmlns="${NS}" versao="1.00">${inf}</evento></envEvento>`;
}

export const cancelarNfce = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const { panel, noteId, reason } = data || {};
  const { db, tls } = await open(auth, panel);
  if (!/^(teste-)?nfce-\d{44}$/.test(noteId || "")) throw bad("Nota inválida.");
  const note = db.doc(`tenants/${panel}/fiscalNotes/${noteId}`);
  const n = (await note.get()).data();
  if (!["aceita no teste", "emitida"].includes(n?.status)) throw bad("Só dá para cancelar uma nota aceita.");
  const cnpj = digits((await db.doc(`tenants/${panel}/fiscal/cadastro`).get()).data()?.cnpj);
  const signed = signNfce(buildNfceCancel(n.nfceKey, n.protocol, cnpj, reason, new Date(), n.official === true), tls.key, tls.cert, "infEvento", "infEvento");
  const soap = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="${NS}/wsdl/NFeRecepcaoEvento4">${signed}</nfeDadosMsg></soap12:Body></soap12:Envelope>`;
  let text;
  try {
    text = await send(endpoint(ufOfKey(n.nfceKey), n.kind === "nfe" ? 55 : 65, n.official).ev, soap, tls);
  } catch {
    throw new HttpsError("unavailable", "A SEFAZ não respondeu. Confira se a nota foi cancelada antes de tentar de novo.");
  }
  const part = text.match(/<infEvento[\s\S]*?<\/infEvento>/)?.[0] || text;
  const status = part.match(/<cStat>(\d+)</)?.[1] || "";
  const ok = ["135", "136"].includes(status);
  await note.update({ cancelRequest: signed, cancelResponse: text.slice(0, 20000), cancelXml: ok ? eventProc(signed, text) : "", ...(ok ? { status: "cancelada" } : {}) });
  return { ok, errors: ok ? [] : [`${status} ${part.match(/<xMotivo>([^<]*)</)?.[1] || "Resposta sem detalhe."}`] };
});

const envelope = (service, body) => `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="${NS}/wsdl/${service}">${body}</nfeDadosMsg></soap12:Body></soap12:Envelope>`;

// Consulta pela chave e, para nota em contingência, transmite a mesma nota já assinada.
export const resolverNota = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const { panel, noteId } = data || {};
  const { db, tls } = await open(auth, panel);
  if (!/^(teste-)?nfce-\d{44}$/.test(noteId || "")) throw bad("Nota inválida.");
  const ref = db.doc(`tenants/${panel}/fiscalNotes/${noteId}`);
  const n = (await ref.get()).data();
  if (!["sem resposta", "enviando", "contingência"].includes(n?.status)) throw bad("Esta nota não está pendente.");
  const key = noteId.slice(-44), model = n.kind === "nfe" ? 55 : 65, env = n.official ? 1 : 0;
  const ask = async (url, body) => {
    try {
      return await send(url, body, tls);
    } catch {
      throw new HttpsError("unavailable", "A SEFAZ continua sem responder. Tente mais tarde; a nota segue pendente.");
    }
  };
  const query = () => ask(model === 55 && ["6", "7"].includes(key[34]) ? SVC[key[34] === "6" ? "SVCAN" : "SVCRS"][env].cons : endpoint(ufOfKey(key), model, n.official).cons, envelope("NFeConsultaProtocolo4", `<consSitNFe xmlns="${NS}" versao="4.00"><tpAmb>${n.official ? 1 : 2}</tpAmb><xServ>CONSULTAR</xServ><chNFe>${key}</chNFe></consSitNFe>`));
  const read = (text) => {
    const part = text.match(/<infProt[\s\S]*?<\/infProt>/)?.[0] || text;
    return { text, status: part.match(/<cStat>(\d+)</)?.[1] || "", reason: part.match(/<xMotivo>([^<]*)</)?.[1] || "Resposta sem detalhe.", protocol: part.match(/<nProt>(\d+)</)?.[1] || "" };
  };
  let r = read(await query());
  if (r.status === "217" && n.status === "contingência") {
    const url = endpoint(ufOfKey(key), model, n.official).aut;
    r = read(await ask(url, envelope("NFeAutorizacao4", `<enviNFe xmlns="${NS}" versao="4.00"><idLote>${n.number}</idLote><indSinc>1</indSinc>${n.xml}</enviNFe>`)));
    if (r.status === "204") r = read(await query());
  }
  if (r.status === "100") {
    await ref.update({ status: n.official ? "emitida" : "aceita no teste", protocol: r.protocol, procXml: nfeProc(n.xml, r.text), ...(n.print ? { "print.protocol": r.protocol } : {}) });
    return { message: "A nota está autorizada." };
  }
  // 217: a SEFAZ não conhece a chave. Contingência recusada continua pendente para o contador resolver.
  if (r.status === "217" && n.status !== "contingência") await ref.update({ status: "não enviada" });
  else await ref.update({ errors: [`${r.status} ${r.reason}`] });
  return { message: r.status === "217" ? "A SEFAZ não recebeu esta nota. Pode emitir de novo." : `${r.status} ${r.reason}` };
});
