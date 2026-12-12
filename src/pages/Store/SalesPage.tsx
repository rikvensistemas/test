import React, { useEffect, useState } from "react";
import { PageHeader } from "../../components/PageHeader";
import { StatCard } from "../../components/StatCard";
import { EmptyState, Field, Notice } from "../../components/ui";
import { PartService } from "../../services/PartService";
import { ConfirmDialog } from "../../components/Modal";
import { useAuth } from "../../hooks/useAuth";
import { ClientService } from "../../services/ClientService";
import { Sale, SaleItem, SaleService, describeSale } from "../../services/SaleService";
import { Client, Part, SegmentPaymentMethod } from "../../types";
import { SEGMENT_PAYMENT_METHODS, brl } from "../../utils/segmentPayments";
import { todayYMD } from "../../utils/dates";

export default function SalesPage() {
  const [products, setProducts] = useState<Part[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [client, setClient] = useState("");
  const [method, setMethod] = useState<SegmentPaymentMethod>("pix");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => PartService.subscribeAll(setProducts), []);
  useEffect(() => SaleService.subscribeAll(setSales), []);

  const [cart, setCart] = useState<SaleItem[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [toCancel, setToCancel] = useState<Sale | null>(null);
  const { isAdmin, user } = useAuth();
  const canCancel = isAdmin || user?.role === "manager";
  useEffect(() => ClientService.subscribeAll(setClients), []);

  const product = products.find((p) => p.id === productId);
  const total = cart.reduce((t, i) => t + i.price * i.quantity, 0);
  const today = sales.filter((s) => s.date === todayYMD());

  function add() {
    if (!product || quantity < 1 || !Number.isInteger(quantity)) return setError("Escolha o produto e a quantidade.");
    const already = cart.find((i) => i.productId === product.id)?.quantity || 0;
    if (already + quantity > product.quantity) return setError(`Só há ${product.quantity} em estoque.`);
    setCart([...cart.filter((i) => i.productId !== product.id), { productId: product.id, name: product.name, price: product.saleValue, quantity: already + quantity }]);
    setProductId("");
    setQuantity(1);
    setError("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!cart.length) return setError("Adicione ao menos um produto ao carrinho.");
    setBusy(true);
    setError("");
    try {
      await SaleService.create(cart, method, client);
      setCart([]);
      setClient("");
    } catch {
      setError("Não foi possível registrar a venda.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Vendas" subtitle="Registre a venda e o estoque baixa sozinho." icon="bag" />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Vendido hoje" value={brl(today.reduce((s, v) => s + v.total, 0))} icon="coins" tone="steel" />
        <StatCard label="Vendas hoje" value={today.length} icon="bag" />
        <StatCard label="Estoque baixo" value={products.filter(PartService.isLow).length} icon="alert" />
      </div>
      <form onSubmit={save} className="card grid gap-4 p-4 sm:grid-cols-4">
        <Field label="Produto" className="sm:col-span-2">
          <select value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Escolha...</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name} — {brl(p.saleValue)} ({p.quantity} un.)</option>)}
          </select>
        </Field>
        <Field label="Quantidade"><input type="number" min="1" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} /></Field>
        <div className="flex items-end"><button type="button" className="btn-secondary w-full" onClick={add}>Adicionar</button></div>
        {cart.length > 0 && (
          <ul className="space-y-1 text-sm sm:col-span-4">
            {cart.map((i) => (
              <li key={i.productId} className="flex items-center justify-between gap-3">
                <span>{i.quantity}x {i.name}</span>
                <span>{brl(i.price * i.quantity)} <button type="button" className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setCart(cart.filter((c) => c !== i))}>Remover</button></span>
              </li>
            ))}
          </ul>
        )}
        <Field label="Pagamento">
          <select value={method} onChange={(e) => setMethod(e.target.value as SegmentPaymentMethod)}>
            {SEGMENT_PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Cliente (opcional)" className="sm:col-span-2"><input list="clientes-loja" value={client} onChange={(e) => setClient(e.target.value)} />
          <datalist id="clientes-loja">{clients.map((c) => <option key={c.id} value={c.fullName} />)}</datalist></Field>
        <div className="flex items-end justify-end gap-4 sm:col-span-2">
          <b className="text-lg">{brl(total)}</b>
          <button className="btn-primary" disabled={busy || !cart.length}>Finalizar venda</button>
        </div>
        {error && <div className="sm:col-span-4"><Notice>{error}</Notice></div>}
      </form>
      <div className="card overflow-x-auto">
        {sales.length === 0 ? <EmptyState icon="bag" title="Nenhuma venda ainda" text="Cadastre os produtos e registre a primeira venda." /> : (
          <table className="table-shell">
            <thead><tr><th>Data</th><th>Itens</th><th>Cliente</th><th>Total</th><th></th></tr></thead>
            <tbody>{sales.slice(0, 50).map((s) => (
              <tr key={s.id}><td>{s.date.split("-").reverse().join("/")}</td><td>{describeSale(s)}</td><td>{s.clientName}</td><td>{brl(s.total)}</td>
                <td>{canCancel && <button className="btn-ghost !px-2 !py-1 text-xs text-danger" onClick={() => setToCancel(s)}>Cancelar</button>}</td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
      <ConfirmDialog open={Boolean(toCancel)} title="Cancelar venda" message="A venda sai do financeiro e os produtos voltam ao estoque." danger
        onCancel={() => setToCancel(null)}
        onConfirm={async () => {
          if (toCancel) await SaleService.cancel(toCancel, products.map((p) => p.id)).catch(() => setError("Não foi possível cancelar."));
          setToCancel(null);
        }} />
    </div>
  );
}
