import "./options.js";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp, FieldValue } from "firebase-admin/firestore";
import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";

initializeApp();
const db = getFirestore();
const TOKEN = defineSecret("MP_TOKEN");
const SITE = "https://rikven.com.br/";
const CLIENT_ID = defineSecret("MP_CLIENT_ID");
const CLIENT_SECRET = defineSecret("MP_CLIENT_SECRET");
const RETORNO = "https://southamerica-east1-rikven-b2083.cloudfunctions.net/mpRetorno";

async function load(code) {
  const id = String(code || "").trim().toLowerCase();
  if (!/^[a-z0-9-]{3,30}$/.test(id) || id === "rikven") throw new HttpsError("invalid-argument", "Código inválido.");
  const [t, cfg] = await Promise.all([db.doc(`tenants/${id}`).get(), db.doc("platformMeta/_planos").get()]);
  if (!t.exists) throw new HttpsError("not-found", "Painel não encontrado.");
  const x = t.data();
  if (x.plan === "active" && !x.paidUntil) throw new HttpsError("failed-precondition", "Este painel não tem vencimento.");
  const plans = (cfg.data()?.plans || []).filter((p) => p.active && p.price > 0 && (!p.only?.length || p.only.includes(id)));
  // preço exclusivo substitui o plano normal de mesma duração
  const own = plans.filter((p) => p.only?.length);
  return { id, tenant: x, plans: plans.filter((p) => p.only?.length || !own.some((o) => o.months === p.months)) };
}

export const planos = onCall(async ({ data }) => {
  const { tenant, plans } = await load(data.code);
  return { name: tenant.panelName, current: tenant.planName || null, plans: plans.map(({ id, name, price, months }) => ({ id, name, price, months })) };
});

// Preços públicos da página inicial (sem os planos exclusivos).
export const precos = onCall(async () => {
  const cfg = await db.doc("platformMeta/_planos").get();
  const plans = (cfg.data()?.plans || []).filter((p) => p.active && p.price > 0 && !p.only?.length);
  return { plans: plans.map(({ name, price, months }) => ({ name, price, months })) };
});

export const pagar = onCall({ secrets: [TOKEN] }, async ({ data }) => {
  const email = String(data.email || "").trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpsError("invalid-argument", "Informe um e-mail válido.");
  const { id, plans } = await load(data.code);
  const p = plans.find((x) => x.id === data.planId);
  if (!p) throw new HttpsError("not-found", "Plano indisponível.");
  const order = db.collection("platformOrders").doc();
  await order.set({ tenantId: id, price: p.price, months: p.months, planName: p.name, createdAt: FieldValue.serverTimestamp() });
  const off = [!p.pix && "bank_transfer", !p.boleto && "ticket", !p.cartao && "credit_card", !p.cartao && "debit_card"].filter(Boolean);
  const amount = p.price.toFixed(2);
  const r = await fetch("https://api.mercadopago.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN.value()}`, "Content-Type": "application/json", "X-Idempotency-Key": order.id },
    body: JSON.stringify({
      type: "online", processing_mode: "manual", total_amount: amount, external_reference: order.id,
      payer: { email },
      items: [{ title: `Plano ${p.name}`, quantity: 1, unit_price: amount }],
      config: {
        online: { success_url: `${SITE}#/renovar` },
        payment_method: { max_installments: p.installments || 1, ...(off.length && { not_allowed_types: off }) },
      },
    }),
  });
  if (!r.ok) {
    console.error("Mercado Pago", r.status, await r.text());
    throw new HttpsError("internal", "Não foi possível abrir o pagamento.");
  }
  return { url: (await r.json()).checkout_url };
});

// Só libera depois de CONFIRMAR o pagamento direto no Mercado Pago.
export const webhookMP = onRequest({ secrets: [TOKEN] }, async (req, res) => {
  const orderId = String(req.query["data.id"] || req.body?.data?.id || "");
  if (!/^ORD[A-Z0-9]+$/i.test(orderId)) return void res.sendStatus(200);
  const seller = String(req.body?.user_id || "");
  if (seller) {
    const found = await db.collection("gatewaySecrets").where("userId", "==", seller).get();
    for (const s of found.docs) {
      const status = await confirmarLoja(s.id, orderId);
      if (status) return void res.sendStatus(status);
    }
  }
  const r = await fetch(`https://api.mercadopago.com/v1/orders/${orderId}`, { headers: { Authorization: `Bearer ${TOKEN.value()}` } });
  if (!r.ok) return void res.sendStatus(r.status === 404 ? 200 : 500);
  const mp = await r.json();
  if (mp.status !== "processed" || mp.status_detail !== "accredited" || !mp.external_reference) return void res.sendStatus(200);
  const paid = Number(mp.total_paid_amount ?? mp.total_amount);
  const type = mp.transactions?.payments?.[0]?.payment_method?.type;
  await db.runTransaction(async (tx) => {
    const payRef = db.doc(`platformPayments/mp_${orderId}`);
    const order = await tx.get(db.doc(`platformOrders/${mp.external_reference}`));
    if ((await tx.get(payRef)).exists || !order.exists) return; // aviso repetido
    const o = order.data();
    if (paid < o.price) return;
    const tRef = db.doc(`tenants/${o.tenantId}`);
    const t = (await tx.get(tRef)).data();
    if (!t) return;
    let until = null; // months 0 = vitalício
    if (o.months > 0 && !(t.plan === "active" && !t.paidUntil)) {
      const d = new Date(Math.max(Date.now(), t.paidUntil?.toMillis() || 0, t.trialEndsAt?.toMillis() || 0));
      d.setMonth(d.getMonth() + o.months);
      until = Timestamp.fromDate(d);
    }
    tx.update(tRef, { plan: "active", paidUntil: until, ...(o.planName && { planName: o.planName }) });
    tx.set(payRef, {
      tenantId: o.tenantId, panelName: t.panelName, amount: paid, months: o.months,
      method: type === "bank_transfer" ? "pix" : type === "ticket" ? "boleto" : "cartao",
      note: "Automático (Mercado Pago)", paidAt: FieldValue.serverTimestamp(), by: "mercadopago",
    });
  });
  res.sendStatus(200);
});

// ---------- Loja do site externo: cada painel usa o próprio Mercado Pago ----------
// O token fica em gatewaySecrets/{painel}: sem regra no Firestore, só o servidor lê.
const WEBHOOK_LOJA = "https://southamerica-east1-rikven-b2083.cloudfunctions.net/webhookLoja";
const validId = (v) => {
  const id = String(v || "").trim().toLowerCase();
  if (!/^[a-z0-9-]{3,30}$/.test(id) || id === "rikven") throw new HttpsError("invalid-argument", "Código inválido.");
  return id;
};
const money = (v) => Number(String(v || "").replace(/[^\d,.]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));

async function oauthToken(body) {
  const r = await fetch("https://api.mercadopago.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_id: CLIENT_ID.value(), client_secret: CLIENT_SECRET.value(), ...body }),
  });
  if (!r.ok) throw new Error(`oauth ${r.status}`);
  const t = await r.json();
  return { token: t.access_token, refresh: t.refresh_token || null, userId: String(t.user_id), expiresAt: Date.now() + t.expires_in * 1000 };
}

// O acesso dura 180 dias: renova sozinho quando faltam 30.
async function sellerToken(ref, data) {
  if (!data.refresh || data.expiresAt - Date.now() > 30 * 86400000) return data.token;
  try {
    const next = await oauthToken({ grant_type: "refresh_token", refresh_token: data.refresh });
    await ref.set(next);
    return next.token;
  } catch (e) {
    console.error("renovar token", ref.id, e.message);
    return data.token;
  }
}

export const salvarGateway = onCall({ secrets: [CLIENT_ID] }, async ({ data, auth }) => {
  const id = validId(data.code);
  if (!auth) throw new HttpsError("unauthenticated", "Entre no painel.");
  const user = (await db.doc(`tenants/${id}/users/${auth.uid}`).get()).data();
  if (!user || user.active !== true || user.role !== "admin") throw new HttpsError("permission-denied", "Só o administrador do painel pode fazer isso.");
  const ref = db.doc(`gatewaySecrets/${id}`);
  if (data.connect) {
    const state = db.collection("gatewayStates").doc();
    await state.set({ tenantId: id, createdAt: Date.now() });
    const q = new URLSearchParams({ client_id: CLIENT_ID.value(), response_type: "code", platform_id: "mp", state: state.id, redirect_uri: RETORNO });
    return { url: `https://auth.mercadopago.com.br/authorization?${q}` };
  }
  if (data.remove) await ref.delete();
  else if (data.token !== undefined) {
    const token = String(data.token).trim();
    if (!/^(APP_USR|TEST)-[\w-]{20,}$/.test(token)) throw new HttpsError("invalid-argument", "Cole o Access Token do Mercado Pago (começa com APP_USR-).");
    const r = await fetch("https://api.mercadopago.com/users/me", { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new HttpsError("invalid-argument", "O Mercado Pago recusou este token.");
    await ref.set({ token, updatedAt: FieldValue.serverTimestamp() });
  }
  return { configured: (await ref.get()).exists, webhook: `${WEBHOOK_LOJA}?loja=${id}` };
});

// O Mercado Pago volta para cá depois que o lojista entra na conta dele e autoriza.
export const mpRetorno = onRequest({ secrets: [CLIENT_ID, CLIENT_SECRET] }, async (req, res) => {
  const state = String(req.query.state || "");
  const code = String(req.query.code || "");
  const back = (ok) => res.redirect(`${SITE}#/meu-site?mp=${ok ? "ok" : "erro"}`);
  if (!/^\w{10,40}$/.test(state) || !code) return void back(false);
  const ref = db.doc(`gatewayStates/${state}`);
  const s = (await ref.get()).data();
  await ref.delete(); // uso único
  if (!s || Date.now() - s.createdAt > 600000) return void back(false);
  try {
    await db.doc(`gatewaySecrets/${s.tenantId}`).set(await oauthToken({ grant_type: "authorization_code", code, redirect_uri: RETORNO }));
    back(true);
  } catch (e) {
    console.error("conectar", s.tenantId, e.message);
    back(false);
  }
});

export const comprarSite = onCall({ secrets: [CLIENT_ID, CLIENT_SECRET] }, async ({ data }) => {
  const id = validId(data.code);
  const email = String(data.email || "").trim();
  const name = String(data.name || "").trim().slice(0, 80);
  const phone = String(data.phone || "").replace(/\D/g, "").slice(0, 15);
  if (!/^\S+@\S+\.\S+$/.test(email) || !name) throw new HttpsError("invalid-argument", "Informe nome e e-mail válidos.");
  const [site, secret] = await Promise.all([db.doc(`tenants/${id}/publicSite/main`).get(), db.doc(`gatewaySecrets/${id}`).get()]);
  // o preço vem SEMPRE do que o dono publicou, nunca do navegador do comprador
  const block = site.data()?.published ? site.data().blocks?.[data.block] : null;
  const item = block?.type === "itens" ? block.items?.[data.item] : null;
  const price = money(item?.price);
  if (!secret.exists || !item?.name || !(price > 0)) throw new HttpsError("failed-precondition", "Item indisponível para compra.");
  const order = db.collection(`tenants/${id}/siteOrders`).doc();
  await order.set({ item: item.name, price, name, email, phone, status: "aguardando", createdAt: FieldValue.serverTimestamp() });
  const amount = price.toFixed(2);
  const r = await fetch("https://api.mercadopago.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Bearer ${await sellerToken(secret.ref, secret.data())}`, "Content-Type": "application/json", "X-Idempotency-Key": order.id },
    body: JSON.stringify({
      type: "online", processing_mode: "manual", total_amount: amount, external_reference: order.id,
      payer: { email },
      items: [{ title: item.name.slice(0, 120), quantity: 1, unit_price: amount }],
      config: { online: { success_url: `${SITE}#/site/${id}` } },
    }),
  });
  if (!r.ok) {
    console.error("Mercado Pago loja", id, r.status, await r.text());
    throw new HttpsError("internal", "Não foi possível abrir o pagamento.");
  }
  return { url: (await r.json()).checkout_url };
});

// Confirma no Mercado Pago do lojista. Devolve o status HTTP, ou null se o pedido não é da loja.
async function confirmarLoja(id, orderId) {
  const secret = await db.doc(`gatewaySecrets/${id}`).get();
  if (!secret.exists) return null;
  const r = await fetch(`https://api.mercadopago.com/v1/orders/${orderId}`, { headers: { Authorization: `Bearer ${secret.data().token}` } });
  if (!r.ok) return r.status === 404 ? null : 500;
  const mp = await r.json();
  if (!/^\w+$/.test(mp.external_reference || "")) return null;
  const ref = db.doc(`tenants/${id}/siteOrders/${mp.external_reference}`);
  const order = await ref.get();
  if (!order.exists) return null;
  if (mp.status === "processed" && mp.status_detail === "accredited" && Number(mp.total_paid_amount ?? mp.total_amount) >= order.data().price) {
    await ref.update({ status: "pago", paidAt: FieldValue.serverTimestamp() });
  }
  return 200;
}

export const webhookLoja = onRequest(async (req, res) => {
  const id = String(req.query.loja || "");
  const orderId = String(req.query["data.id"] || req.body?.data?.id || "");
  if (!/^[a-z0-9-]{3,30}$/.test(id) || !/^ORD[A-Z0-9]+$/i.test(orderId)) return void res.sendStatus(200);
  res.sendStatus((await confirmarLoja(id, orderId)) || 200);
});
export { cartaCorrecao, inutilizarNumeros } from "./events.js";
export { gerarCodigoCaixa, sincronizarCaixa } from "./caixaSync.js";
export { salvarCertificado, apagarFiscal } from "./fiscal.js";
export { emitirNota, cancelarNota, consultarPrefeitura } from "./nfse.js";
export { emitirNfceTeste, cancelarNfce, resolverNota } from "./nfce.js";
