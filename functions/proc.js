// Junta o documento assinado e o protocolo da SEFAZ no arquivo que vale para guarda.
const NS = "http://www.portalfiscal.inf.br/nfe";
const pick = (xml, tag) => {
  const found = xml.match(new RegExp(`<(?:\\w+:)?${tag}[ >][\\s\\S]*?</(?:\\w+:)?${tag}>`))?.[0];
  if (!found) return "";
  const clean = found.replace(/<(\/?)\w+:/g, "<$1");
  return clean.replace(new RegExp(`^<${tag}(?![^>]*xmlns=)`), `<${tag} xmlns="${NS}"`);
};
const wrap = (root, version, a, b) => (a && b ? `<?xml version="1.0" encoding="UTF-8"?><${root} xmlns="${NS}" versao="${version}">${a.replace(/<\?xml[^>]*\?>/, "")}${b}</${root}>` : "");

export const nfeProc = (signed, response) => wrap("nfeProc", "4.00", signed, pick(response, "protNFe"));
export const eventProc = (signed, response) => wrap("procEventoNFe", "1.00", pick(signed, "evento"), pick(response, "retEvento"));
