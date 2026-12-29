// Regras editáveis pela Central (documento fiscalRules/atual). Vazio = vale o padrão do código.
let current = {};

// só endereços do governo: o certificado do cliente é enviado para eles
export const isGov = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".gov.br") && !u.username && !u.port;
  } catch {
    return false;
  }
};

export async function loadRules(db) {
  current = (await db.doc("fiscalRules/atual").get()).data() || {};
  return current;
}
export const rules = () => current;

/** Troca um endereço antigo pelo novo informado na Central. */
export function rewrite(url) {
  const hit = (current.urls || []).find((u) => u.from && url.startsWith(u.from) && isGov(u.to));
  return hit ? hit.to + url.slice(hit.from.length) : url;
}
