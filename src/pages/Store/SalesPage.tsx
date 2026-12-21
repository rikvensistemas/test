import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Modal, ConfirmDialog } from "../../components/Modal";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Field, Notice, Pill, SearchField } from "../../components/ui";
import { ScanSearchField, beep } from "../../components/BarcodeScanner";
import { useAuth } from "../../hooks/useAuth";
import { useBarcodeWedge } from "../../hooks/useBarcodeWedge";
import { SalePerson, useSalePeople } from "../../hooks/useSalePeople";
import { openPrintWindow } from "../../services/DocumentService";
import { SaleService, saleItemsTotal, saleTotals } from "../../services/SaleService";
import { SettingsService } from "../../services/SettingsService";
import { StoreProductService } from "../../services/StoreProductService";
import { CompanySettings, PAYMENT_METHOD_LABELS, Sale, SaleItem, SegmentPayment, SegmentPaymentMethod, StoreProduct } from "../../types";
import { dateBR, todayYMD } from "../../utils/dates";
import { brl, newPaymentId, round2, SEGMENT_PAYMENT_METHODS, sumPayments } from "../../utils/segmentPayments";
import { searchKey } from "../../utils/text";
import { findByCode, normalizeCode } from "../../utils/barcode";

import { errorMessage } from "../../utils/errors";
const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Recibo simples (cabe em folha A4 ou em impressora de bobina). */
function receiptHtml(sale: Sale, company: CompanySettings | null) {
  const row = (a: string, b: string, bold = false) => `<tr><td style="padding:2px 0;${bold ? "font-weight:bold;" : ""}">${a}</td><td style="text-align:right;padding:2px 0;${bold ? "font-weight:bold;" : ""}">${b}</td></tr>`;
  return `<div style="font-family:Arial,sans-serif;max-width:340px;margin:0 auto;font-size:13px;color:#111;">
    <h2 style="margin:0;text-align:center;">${esc(company?.tradeName || "Recibo de venda")}</h2>
    <p style="margin:2px 0 10px;text-align:center;font-size:11px;color:#555;">${esc(company?.address || "")} ${esc(company?.phone || "")}</p>
    <p style="margin:0;"><b>${esc(sale.number)}</b> · ${dateBR(sale.date)}</p>
    <p style="margin:0 0 8px;">Cliente: ${esc(sale.clientName)}</p>
    <table style="width:100%;border-collapse:collapse;border-top:1px dashed #999;border-bottom:1px dashed #999;">
      ${sale.items.map((i) => row(`${i.quantity} × ${esc(i.name)}`, brl(i.quantity * i.unitValue))).join("")}
    </table>
    <table style="width:100%;margin-top:6px;">
      ${sale.discount ? row("Desconto", `− ${brl(sale.discount)}`) : ""}
      ${row("TOTAL", brl(sale.totalValue), true)}
      ${(sale.payments || []).map((p) => row(PAYMENT_METHOD_LABELS[p.method], brl(p.amount))).join("")}
      ${sale.openValue > 0 ? row("Falta pagar", brl(sale.openValue), true) : ""}
    </table>
    <p style="text-align:center;margin-top:14px;font-size:11px;color:#555;">Obrigado pela preferência!</p></div>`;
}

type Period = "hoje" | "mes" | "todas";

export default function SalesPage() {
  const { user, can, segment } = useAuth();
  const isStore = segment.id === "loja";
  const [params, setParams] = useSearchParams();
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const people = useSalePeople(segment.id);
  // Vindo de "Vender produto" na ficha do paciente/cliente: a venda já abre com a pessoa escolhida.
  const [presetPersonId, setPresetPersonId] = useState("");
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [period, setPeriod] = useState<Period>("hoje");
  const [term, setTerm] = useState("");
  const [posOpen, setPosOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [justSold, setJustSold] = useState<Sale | null>(null);

  useEffect(() => SaleService.subscribeAll(setSales), []);
  useEffect(() => StoreProductService.subscribeAll(setProducts), []);
  useEffect(() => SettingsService.subscribeCompany(setCompany), []);

  useEffect(() => {
    if (params.get("nova") === "1" && can("sales", "create")) setPosOpen(true);
    setPresetPersonId(params.get("cliente") || "");
    const q = params.get("buscar");
    if (q) {
      setTerm(q);
      setPeriod("todas");
    }
    if (params.toString()) setParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const today = todayYMD();
  const filtered = useMemo(() => {
    const base = sales.filter((s) => (period === "todas" ? true : period === "hoje" ? s.date === today : s.date.startsWith(today.slice(0, 7))));
    return SaleService.search(base, term);
  }, [sales, period, term, today]);

  const totals = useMemo(() => {
    const live = filtered.filter((s) => s.status !== "cancelada");
    return { count: live.length, total: round2(live.reduce((a, s) => a + s.totalValue, 0)), open: round2(live.reduce((a, s) => a + Math.max(0, s.openValue), 0)) };
  }, [filtered]);

  const detail = sales.find((s) => s.id === detailId) || null;

  return (
    <div className="space-y-5">
      <PageHeader title={isStore ? "Vendas" : "Vendas de produtos"} subtitle={isStore ? "Registre vendas no balcão. O estoque baixa sozinho." : "Venda produtos no balcão, com bipador ou câmera. O estoque baixa sozinho e o valor entra no faturamento."} icon="cart">
        {can("sales", "create") && <button className="btn-primary" onClick={() => setPosOpen(true)}><span aria-hidden="true">+</span> Nova venda</button>}
      </PageHeader>

      {justSold && (
        <Notice tone="success">
          <span className="flex flex-wrap items-center justify-between gap-3">
            <span>Venda <b>{justSold.number}</b> registrada: {brl(justSold.totalValue)}{justSold.openValue > 0 ? ` (falta receber ${brl(justSold.openValue)})` : ""}.</span>
            <span className="flex gap-2">
              <button className="font-semibold underline" onClick={() => openPrintWindow(receiptHtml(justSold, company), justSold.number)}>Imprimir recibo</button>
              <button aria-label="Fechar aviso" onClick={() => setJustSold(null)}>✕</button>
            </span>
          </span>
        </Notice>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="seg">
          {([["hoje", "Hoje"], ["mes", "Este mês"], ["todas", "Todas"]] as [Period, string][]).map(([id, label]) => (
            <button key={id} className={`seg-item ${period === id ? "seg-item-active" : ""}`} onClick={() => setPeriod(id)}>{label}</button>
          ))}
        </div>
        <SearchField value={term} onChange={setTerm} placeholder="Nº da venda, cliente ou vendedor..." className="w-full max-w-sm" />
        <p className="ml-auto text-sm text-mist-500">{totals.count} venda(s) · <b className="text-mist-100">{brl(totals.total)}</b>{totals.open > 0 && <span className="text-warn"> · {brl(totals.open)} a receber</span>}</p>
      </div>

      <div className="card overflow-x-auto">
        {filtered.length === 0 ? (
          <EmptyState icon="cart" title={sales.length === 0 ? "Nenhuma venda ainda" : "Nenhuma venda neste filtro"}
            text={sales.length === 0 ? "Cadastre alguns produtos e registre a primeira venda." : "Mude o período ou a busca."}
            action={can("sales", "create") ? <button className="btn-primary" onClick={() => setPosOpen(true)}>Nova venda</button> : undefined} />
        ) : (
          <table className="table-shell">
            <thead><tr><th>Venda</th><th>Cliente</th><th>Vendedor</th><th>Situação</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} className={`cursor-pointer ${s.status === "cancelada" ? "opacity-60" : ""}`} onClick={() => setDetailId(s.id)}>
                  <td><span className="font-semibold text-mist-100">{s.number}</span><p className="text-xs text-mist-500">{dateBR(s.date)}</p></td>
                  <td>{s.clientName}</td>
                  <td>{s.sellerName || "—"}</td>
                  <td>{s.status === "cancelada" ? <Pill tone="danger">Cancelada</Pill> : s.openValue > 0.009 ? <Pill tone="warn">Falta {brl(s.openValue)}</Pill> : <Pill tone="success">Paga</Pill>}</td>
                  <td className="text-right font-semibold">{brl(s.totalValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {posOpen && (
        <PosModal
          products={products}
          people={people}
          personWord={segment.clientWord}
          initialPersonId={presetPersonId}
          sellerName={user?.name || ""}
          onClose={() => setPosOpen(false)}
          onSold={(sale) => {
            setPosOpen(false);
            setJustSold(sale);
          }}
        />
      )}

      {detail && <SaleDetail sale={detail} company={company} onClose={() => setDetailId(null)} />}
    </div>
  );
}

/* ====================== PDV: venda no balcão ====================== */

function PosModal({ products, people, personWord, initialPersonId, sellerName, onClose, onSold }: { products: StoreProduct[]; people: SalePerson[]; personWord: string; initialPersonId: string; sellerName: string; onClose: () => void; onSold: (sale: Sale) => void }) {
  const [term, setTerm] = useState("");
  const [cart, setCart] = useState<SaleItem[]>([]);
  const [clientId, setClientId] = useState(initialPersonId);
  const searchRef = useRef<HTMLInputElement>(null);
  // Resultado da última leitura (bipador ou câmera): mostra o que entrou ou que o código não existe.
  const [scanMsg, setScanMsg] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [discount, setDiscount] = useState(0);
  const [payments, setPayments] = useState<SegmentPayment[]>([]);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<SegmentPaymentMethod>("pix");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const active = useMemo(() => products.filter((p) => p.active !== false), [products]);
  const results = useMemo(() => (term.trim() ? StoreProductService.search(active, term) : active).slice(0, 8), [active, term]);

  const total = saleTotals(cart, discount, 0).totalValue;
  const paid = round2(sumPayments(payments));
  const remaining = round2(total - paid);

  const stockOf = (id?: string) => products.find((p) => p.id === id)?.quantity ?? Infinity;
  const inCart = (id?: string) => cart.filter((i) => i.productId === id).reduce((s, i) => s + i.quantity, 0);

  function add(p: StoreProduct) {
    setCart((c) => {
      const i = c.findIndex((x) => x.productId === p.id);
      if (i >= 0) return c.map((x, idx) => (idx === i ? { ...x, quantity: x.quantity + 1 } : x));
      return [...c, { productId: p.id, name: p.name, quantity: 1, unitValue: p.saleValue, costValue: p.costValue }];
    });
    setTerm("");
  }

  /**
   * Chegou um código (bipador, câmera ou Enter no campo de busca).
   * Código que bate exatamente com um produto: entra no carrinho (a leitura repetida soma +1).
   * Fora o bipador/câmera, o Enter também aceita um nome que deixou um único resultado.
   */
  function handleCode(raw: string, strict: boolean) {
    const code = normalizeCode(raw);
    if (!code) return;
    const hit = findByCode(products, code, (p) => [p.code]);
    if (hit) {
      if (hit.active === false) {
        beep(false);
        setScanMsg({ tone: "danger", text: `${hit.name} está inativo e não pode ser vendido. Ative em “Produtos”.` });
        setTerm("");
      } else {
        beep(true);
        add(hit);
        setScanMsg({ tone: "success", text: `${hit.name} adicionado.` });
      }
      searchRef.current?.focus();
      return;
    }
    if (!strict && results.length === 1) {
      add(results[0]);
      setScanMsg(null);
      return;
    }
    // Parece um código de barras (só números) e não existe: avisa em vez de ficar calado.
    if (strict || /^\d{8,}$/.test(code)) {
      beep(false);
      setScanMsg({ tone: "danger", text: `Código ${code} não está cadastrado. Cadastre o produto em “Produtos” e leia de novo.` });
      setTerm("");
    }
  }

  // Bipador com o cursor fora do campo de busca (ex.: depois de clicar em um botão).
  useBarcodeWedge((code) => handleCode(code, true), true);

  const setQty = (idx: number, q: number) => setCart((c) => (q <= 0 ? c.filter((_, i) => i !== idx) : c.map((x, i) => (i === idx ? { ...x, quantity: q } : x))));

  function addPayment() {
    if (payAmount <= 0) return;
    if (payAmount > remaining + 0.009) return setError(`O valor passa do que falta pagar (${brl(remaining)}).`);
    setError(null);
    setPayments((p) => [...p, { id: newPaymentId(), date: todayYMD(), amount: round2(payAmount), method: payMethod, registeredByName: sellerName }]);
    setPayAmount(0);
  }

  async function finish() {
    setError(null);
    if (cart.length === 0) return setError("Adicione pelo menos um produto.");
    if (cart.some((i) => !(i.unitValue >= 0))) return setError("Confira os preços dos itens.");
    if (discount < 0 || discount > saleItemsTotal(cart)) return setError("O desconto não pode ser negativo nem maior que o total.");
    const client = people.find((c) => c.id === clientId);
    if (remaining > 0.009 && !client) return setError(`Falta receber ${brl(remaining)}. Para vender fiado, escolha quem está comprando; senão, registre o pagamento completo.`);
    const lacking = cart.filter((i) => i.productId && inCart(i.productId) > stockOf(i.productId));
    if (lacking.length && !window.confirm(`Estoque insuficiente para: ${[...new Set(lacking.map((i) => i.name))].join(", ")}.\n\nVender mesmo assim? O estoque ficará negativo.`)) return;
    if (remaining > 0.009 && !window.confirm(`Ficarão ${brl(remaining)} a receber de ${client!.fullName}. Confirmar venda fiado?`)) return;

    setSaving(true);
    try {
      const draft = { date: todayYMD(), clientId: client?.id, clientName: client?.fullName || "Consumidor", items: cart, discount, payments, sellerName, notes: "" };
      onSold(await SaleService.create(draft));
    } catch (err: unknown) {
      setError(errorMessage(err) || "Não foi possível registrar a venda.");
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Nova venda" wide>
      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* Produtos */}
        <section aria-label="Produtos">
          {/* Bipador: o Enter do leitor adiciona o produto. Câmera: botão à direita, lê vários seguidos. */}
          <ScanSearchField
            value={term}
            onChange={(v) => { setTerm(v); setScanMsg(null); }}
            onSubmitCode={(code) => handleCode(code, false)}
            placeholder="Buscar produto ou ler código de barras..."
            autoFocus
            inputRef={searchRef}
            continuousCamera
          />
          {scanMsg && <div className="mt-2"><Notice tone={scanMsg.tone}>{scanMsg.text}</Notice></div>}
          <div className="mt-3">
            {active.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink-600 px-3 py-6 text-center text-sm text-mist-500">Nenhum produto ativo. Cadastre em “Produtos”.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {results.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => add(p)} className="flex w-full items-center justify-between gap-2 rounded-xl border border-ink-600 bg-ink-800 px-3 py-2.5 text-left transition-colors hover:border-steel/50 hover:bg-steel/5">
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold text-mist-100">{p.name}</span><span className={`text-xs ${p.quantity <= 0 ? "text-danger" : "text-mist-500"}`}>{p.quantity} em estoque</span></span>
                      <span className="shrink-0 text-sm font-bold text-steel">{brl(p.saleValue)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {results.length === 0 && active.length > 0 && <p className="text-sm text-mist-500">Nenhum produto para “{term}”.</p>}
          </div>
        </section>

        {/* Carrinho */}
        <section aria-label="Carrinho" className="space-y-4">
          <div className="card !shadow-none">
            {cart.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-mist-500">Carrinho vazio. Toque em um produto para adicionar.</p>
            ) : (
              <ul className="divide-y divide-ink-600">
                {cart.map((i, idx) => (
                  <li key={idx} className="px-3 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-sm font-semibold text-mist-100">{i.name}</p>
                      <button type="button" className="text-danger" aria-label={`Remover ${i.name}`} onClick={() => setQty(idx, 0)}>✕</button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <button type="button" className="btn-secondary !h-7 !w-7 !p-0" aria-label="Diminuir" onClick={() => setQty(idx, i.quantity - 1)}>−</button>
                        <input aria-label="Quantidade" type="number" min="1" className="!w-14 !py-1 text-center" value={i.quantity} onChange={(e) => setQty(idx, Number(e.target.value))} />
                        <button type="button" className="btn-secondary !h-7 !w-7 !p-0" aria-label="Aumentar" onClick={() => setQty(idx, i.quantity + 1)}>+</button>
                        <span className="px-1 text-xs text-mist-500">×</span>
                        <input aria-label="Preço unitário" type="number" min="0" step="0.01" className="!w-24 !py-1 text-right" value={i.unitValue} onChange={(e) => setCart((c) => c.map((x, k) => (k === idx ? { ...x, unitValue: Number(e.target.value) } : x)))} />
                      </div>
                      <b className="text-sm">{brl(i.quantity * i.unitValue)}</b>
                    </div>
                    {i.productId && inCart(i.productId) > stockOf(i.productId) && <p className="mt-1 text-xs text-warn">Só há {stockOf(i.productId)} em estoque.</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Field label={`${personWord} (opcional)`}>
            <select value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">Consumidor (sem cadastro)</option>
              {people.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
            </select>
          </Field>

          <div className="rounded-xl border border-ink-600 bg-ink-700/40 p-3 text-sm">
            <div className="flex justify-between"><span className="text-mist-500">Subtotal</span><span>{brl(saleItemsTotal(cart))}</span></div>
            <div className="my-1.5 flex items-center justify-between gap-2">
              <label className="!mb-0">Desconto (R$)</label>
              <input type="number" step="0.01" min="0" className="!w-24 text-right" value={discount || ""} onChange={(e) => setDiscount(Number(e.target.value))} placeholder="0" />
            </div>
            <div className="flex justify-between border-t border-ink-600 pt-2 font-display text-xl"><span>Total</span><span>{brl(total)}</span></div>
            {payments.map((p) => (
              <div key={p.id} className="flex justify-between text-success">
                <span>{PAYMENT_METHOD_LABELS[p.method]} <button type="button" className="text-xs text-danger" onClick={() => setPayments((x) => x.filter((y) => y.id !== p.id))}>remover</button></span>
                <span>{brl(p.amount)}</span>
              </div>
            ))}
            {cart.length > 0 && <div className={`flex justify-between font-semibold ${remaining > 0.009 ? "text-warn" : "text-success"}`}><span>{remaining > 0.009 ? "Falta pagar" : "Pago"}</span><span>{brl(Math.max(0, remaining))}</span></div>}
          </div>

          {cart.length > 0 && remaining > 0.009 && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Valor (R$)" className="w-32"><input type="number" step="0.01" min="0" value={payAmount || ""} onChange={(e) => setPayAmount(Number(e.target.value))} placeholder={String(remaining)} /></Field>
              <Field label="Forma" className="w-36">
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as SegmentPaymentMethod)}>
                  {SEGMENT_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                </select>
              </Field>
              <button type="button" className="btn-secondary" disabled={payAmount <= 0} onClick={addPayment}>Adicionar</button>
              <button type="button" className="btn-ghost text-xs" onClick={() => setPayAmount(remaining)}>Pagar tudo ({brl(remaining)})</button>
            </div>
          )}

          {error && <Notice>{error}</Notice>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="button" className="btn-primary" disabled={saving || cart.length === 0} onClick={finish}>{saving ? "Registrando..." : remaining > 0.009 && cart.length ? "Finalizar (fiado)" : "Finalizar venda"}</button>
          </div>
        </section>
      </div>
    </Modal>
  );
}

/* ====================== Detalhe da venda ====================== */

function SaleDetail({ sale, company, onClose }: { sale: Sale; company: CompanySettings | null; onClose: () => void }) {
  const { user, can } = useAuth();
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<SegmentPaymentMethod>("pix");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancelled = sale.status === "cancelada";

  async function addPayment() {
    if (payAmount <= 0) return;
    await SaleService.addPayment(sale, { id: newPaymentId(), date: todayYMD(), amount: round2(Math.min(payAmount, Math.max(sale.openValue, 0))), method: payMethod, registeredByName: user?.name });
    setPayAmount(0);
  }

  return (
    <>
      <Modal open onClose={onClose} title={`${sale.number} · ${dateBR(sale.date)}`}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-mist-500">Cliente:</span> <b>{sale.clientName}</b>
            {cancelled ? <Pill tone="danger">Cancelada</Pill> : sale.openValue > 0.009 ? <Pill tone="warn">Falta {brl(sale.openValue)}</Pill> : <Pill tone="success">Paga</Pill>}
          </div>
          <ul className="divide-y divide-ink-600 rounded-xl border border-ink-600 text-sm">
            {sale.items.map((i, k) => <li key={k} className="flex justify-between gap-3 px-3 py-2"><span>{i.quantity} × {i.name}</span><b>{brl(i.quantity * i.unitValue)}</b></li>)}
            {sale.discount > 0 && <li className="flex justify-between px-3 py-2 text-mist-500"><span>Desconto</span><span>− {brl(sale.discount)}</span></li>}
            <li className="flex justify-between px-3 py-2 font-display text-lg"><span>Total</span><span>{brl(sale.totalValue)}</span></li>
          </ul>

          {(sale.payments || []).length > 0 && (
            <ul className="divide-y divide-ink-600 rounded-xl border border-ink-600 text-sm">
              {sale.payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span>{dateBR(p.date)} · {PAYMENT_METHOD_LABELS[p.method]}</span>
                  <span className="flex items-center gap-3"><b>{brl(p.amount)}</b>{!cancelled && can("sales", "delete") && <button className="text-xs text-danger hover:underline" onClick={() => SaleService.removePayment(sale, p.id)}>remover</button>}</span>
                </li>
              ))}
            </ul>
          )}

          {!cancelled && sale.openValue > 0.009 && can("sales", "edit") && (
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Receber (R$)" className="w-32"><input type="number" step="0.01" min="0" value={payAmount || ""} onChange={(e) => setPayAmount(Number(e.target.value))} placeholder={String(sale.openValue)} /></Field>
              <Field label="Forma" className="w-36">
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as SegmentPaymentMethod)}>
                  {SEGMENT_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
                </select>
              </Field>
              <button className="btn-secondary" disabled={payAmount <= 0} onClick={addPayment}>Registrar</button>
              <button className="btn-ghost text-xs" onClick={() => setPayAmount(sale.openValue)}>Receber tudo</button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              {can("sales", "print") && <button className="btn-secondary" onClick={() => openPrintWindow(receiptHtml(sale, company), sale.number)}>Imprimir recibo</button>}
              {!cancelled && can("sales", "delete") && <button className="btn-ghost text-danger" onClick={() => setConfirmCancel(true)}>Cancelar venda</button>}
            </div>
            <button className="btn-secondary" onClick={onClose}>Fechar</button>
          </div>
        </div>
      </Modal>
      <ConfirmDialog open={confirmCancel} title="Cancelar venda" message={`Cancelar ${sale.number}? Os produtos voltam para o estoque e o valor deixa de entrar no faturamento.`} onConfirm={async () => { await SaleService.cancel(sale); setConfirmCancel(false); }} onCancel={() => setConfirmCancel(false)} danger />
    </>
  );
}
