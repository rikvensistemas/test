import crypto from "node:crypto";
import forge from "node-forge";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";

// 32 bytes em base64. Se esta chave for perdida, os certificados precisam ser reenviados.
const KEY = defineSecret("FISCAL_KEY");
const bad = (m) => new HttpsError("invalid-argument", m);

export function readPfx(buffer, password) {
  let p12;
  try {
    p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(buffer.toString("binary")), false, password);
  } catch {
    throw bad("Não foi possível abrir o certificado. Confira o arquivo e a senha.");
  }
  const bags = (type) => p12.getBags({ bagType: type })[type] || [];
  const keys = [...bags(forge.pki.oids.pkcs8ShroudedKeyBag), ...bags(forge.pki.oids.keyBag)];
  // o certificado da empresa é o par da chave privada (os demais são da cadeia)
  const cert = bags(forge.pki.oids.certBag).map((b) => b.cert).find((c) => c && keys.some((k) => k.key && c.publicKey.n.equals(k.key.n)));
  if (!cert) throw bad("O arquivo não tem a chave privada. Envie o certificado A1 (.pfx ou .p12).");
  const cn = cert.subject.getField("CN")?.value || "";
  return { cnpj: cn.split(":")[1] || "", from: cert.validity.notBefore, to: cert.validity.notAfter };
}

export function encrypt(buffer, key, context) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(context)); // impede usar o certificado de um painel em outro
  const data = Buffer.concat([c.update(buffer), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString("base64");
}

export const salvarCertificado = onCall({ secrets: [KEY] }, async ({ data, auth }) => {
  const db = getFirestore();
  if (!auth) throw new HttpsError("unauthenticated", "Entre no painel.");
  const { panel, file, password } = data || {};
  if (!/^[a-z0-9-]{3,30}$/.test(panel || "") || typeof file !== "string" || file.length > 100000 || typeof password !== "string") throw bad("Dados inválidos.");
  // administrador ativo deste painel, ou o dono da plataforma
  const [owner, user, tenant] = await db.getAll(db.doc(`platformAdmins/${auth.uid}`), db.doc(panel === "rikven" ? `users/${auth.uid}` : `tenants/${panel}/users/${auth.uid}`), db.doc(`tenants/${panel}`));
  const isAdmin = user.data()?.active === true && user.data()?.role === "admin" && tenant.data()?.suspended !== true;
  if (!owner.exists && !isAdmin) throw new HttpsError("permission-denied", "Só o administrador do painel pode enviar o certificado.");
  const meta = db.doc(`tenants/${panel}/fiscal/cadastro`);
  const cnpj = String((await meta.get()).data()?.cnpj || "").replace(/[.\/-]/g, "").toUpperCase();
  if (cnpj.length !== 14) throw bad("Salve o CNPJ da empresa antes de enviar o certificado.");
  const info = readPfx(Buffer.from(file, "base64"), password);
  if (info.cnpj.slice(0, 8) !== cnpj.slice(0, 8)) throw bad("O certificado é de outro CNPJ.");
  const now = new Date();
  if (info.to < now || info.from > now) throw bad("O certificado está vencido ou ainda não vale.");
  const key = Buffer.from(KEY.value(), "base64");
  if (key.length !== 32) throw new HttpsError("failed-precondition", "FISCAL_KEY mal configurada.");
  const expires = info.to.toISOString().slice(0, 10);
  // coleção sem regra no Firestore: nenhum navegador lê nem grava
  await db.doc(`fiscalCertificates/${panel}`).set({
    pfx: encrypt(Buffer.from(file, "base64"), key, panel),
    password: encrypt(Buffer.from(password), key, panel),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await meta.set({ certExpires: expires }, { merge: true });
  return { expires };
});

export const apagarFiscal = onCall(async ({ data, auth }) => {
  const db = getFirestore();
  if (!auth || !(await db.doc(`platformAdmins/${auth.uid}`).get()).exists) throw new HttpsError("permission-denied", "Acesso restrito.");
  const panel = data?.panel;
  if (!/^[a-z0-9-]{3,30}$/.test(panel || "")) throw bad("Painel inválido.");
  await db.doc(`fiscalCertificates/${panel}`).delete();
  await db.doc(`fiscalCaixa/${panel}`).delete();
  await db.doc(`tenants/${panel}/fiscal/cadastro`).delete();
});
