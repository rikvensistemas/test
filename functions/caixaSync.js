// Recebe no sistema as notas transmitidas pelo caixa sem internet.
import crypto from "node:crypto";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";

const hash = (v) => crypto.createHash("sha256").update(v).digest();

// o código aparece uma única vez; no banco fica só o resumo dele
export const gerarCodigoCaixa = onCall(async ({ data, auth }) => {
  const db = getFirestore();
  const panel = data?.panel;
  if (!auth || !/^[a-z0-9-]{3,30}$/.test(panel || "")) throw new HttpsError("permission-denied", "Acesso restrito.");
  const [owner, user, tenant] = await db.getAll(db.doc(`platformAdmins/${auth.uid}`), db.doc(panel === "rikven" ? `users/${auth.uid}` : `tenants/${panel}/users/${auth.uid}`), db.doc(`tenants/${panel}`));
  if (!owner.exists && !(user.data()?.active === true && user.data()?.role === "admin" && tenant.data()?.suspended !== true))
    throw new HttpsError("permission-denied", "Só o administrador do painel.");
  const token = crypto.randomBytes(32).toString("base64url");
  await db.doc(`fiscalCaixa/${panel}`).set({ hash: hash(token).toString("base64"), updatedAt: FieldValue.serverTimestamp() });
  return { token };
});

/** Confere a nota recebida e devolve o que será gravado. */
export function readNote(n, cnpj) {
  const key = String(n?.key || ""), xml = String(n?.xml || "");
  if (!/^\d{44}$/.test(key) || key.slice(6, 20) !== cnpj || key.slice(20, 22) !== "65") throw new Error("chave de outra empresa");
  if (xml.length > 200000 || !xml.includes(`<chNFe>${key}</chNFe>`) || !/<cStat>100<\/cStat>/.test(xml)) throw new Error("XML sem autorização");
  const official = xml.includes("<tpAmb>1</tpAmb>");
  const protocol = xml.match(/<nProt>(\d{15})<\/nProt>/)?.[1] || "";
  const status = n.cancelled ? "cancelada" : official ? "emitida" : "aceita no teste";
  return { id: `${official ? "" : "teste-"}nfce-${key}`, doc: { number: Number(key.slice(25, 34)), kind: "nfce", official, status, nfceKey: key, protocol, procXml: xml, fromCaixa: true } };
}

export const sincronizarCaixa = onRequest(async (req, res) => {
  const { panel, token, notes } = req.body || {};
  if (req.method !== "POST" || !/^[a-z0-9-]{3,30}$/.test(panel || "") || typeof token !== "string" || !Array.isArray(notes) || notes.length > 100) return res.status(400).json({ error: "Pedido inválido." });
  const db = getFirestore();
  const [secret, cad, tenant] = await db.getAll(db.doc(`fiscalCaixa/${panel}`), db.doc(`tenants/${panel}/fiscal/cadastro`), db.doc(`tenants/${panel}`));
  const saved = Buffer.from(secret.data()?.hash || "", "base64");
  if (saved.length !== 32 || !crypto.timingSafeEqual(saved, hash(token)) || tenant.data()?.suspended === true) return res.status(403).json({ error: "Código do caixa inválido." });
  const cnpj = String(cad.data()?.cnpj || "").replace(/\D/g, "");
  const done = [], failed = [];
  for (const n of notes) {
    try {
      const { id, doc } = readNote(n, cnpj);
      const ref = db.doc(`tenants/${panel}/fiscalNotes/${id}`);
      const old = (await ref.get()).data();
      // nunca mexe em nota criada pelo sistema, nem "descancela"
      if (old && !old.fromCaixa) throw new Error("nota já existe no sistema");
      if (old?.status !== "cancelada") await ref.set({ ...doc, createdAt: old?.createdAt || FieldValue.serverTimestamp() }, { merge: true });
      done.push(n.key);
    } catch (e) {
      failed.push(`${String(n?.key).slice(25, 34)}: ${e.message}`);
    }
  }
  res.json({ done, failed });
});
