import { initializeApp } from "firebase-admin/app";
import { getFirestore, Timestamp, FieldValue } from "firebase-admin/firestore";
import { onCall, onRequest, HttpsError } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";
import { defineSecret } from "firebase-functions/params";

initializeApp();
setGlobalOptions({ region: "southamerica-east1", maxInstances: 5 });
const db = getFirestore();
const TOKEN = defineSecret("MP_TOKEN");
const SITE = "https://rikven.com.br/";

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
