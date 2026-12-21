import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChartCard, ChartEmpty } from "../../components/ChartKit";
import { PageHeader } from "../../components/PageHeader";
import { StatCard } from "../../components/StatCard";
import { EmptyState } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { ReceivedPayment, useSegmentPayments } from "../../hooks/useSegmentPayments";
import { ExpenseService } from "../../services/ExpenseService";
import { exportTableExcel } from "../../services/ExportService";
import { Expense, PAYMENT_METHOD_LABELS } from "../../types";
import { dateBR, todayYMD } from "../../utils/dates";
import { brl, round2 } from "../../utils/segmentPayments";

/** Barras horizontais simples: cada linha mostra o quanto pesa no total. */
function BarList({ rows, empty }: { rows: [string, number][]; empty: string }) {
  const max = Math.max(...rows.map(([, v]) => v), 1);
  if (rows.length === 0) return <ChartEmpty text={empty} height={120} />;
  return (
    <ul className="space-y-3">
      {rows.map(([label, value]) => (
        <li key={label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate text-mist-300">{label}</span>
            <span className="font-semibold text-mist-100">{brl(value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink-700" role="presentation">
            <div className="h-full rounded-full bg-steel" style={{ width: `${Math.max(3, (value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Faturamento da clínica (consultas pagas) ou da oficina (ordens de serviço pagas). */
export default function SegmentFinancial() {
  const { segment, can } = useAuth();
  const isClinic = segment.id === "clinica";
  const isStore = segment.id === "loja";
  const isBarber = segment.id === "barbearia";
  const { payments, appointments, orders, sales, bookings } = useSegmentPayments(segment.id);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [month, setMonth] = useState(todayYMD().slice(0, 7));

  useEffect(() => ExpenseService.subscribeAll(setExpenses), []);

  const monthPayments = useMemo(() => payments.filter((p) => p.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date)), [payments, month]);
  const received = round2(monthPayments.reduce((s, p) => s + p.amount, 0));
  const spent = round2(expenses.filter((e) => e.date.startsWith(month)).reduce((s, e) => s + e.amount, 0));
  const result = round2(received - spent);

  // A receber: serviço já realizado e ainda não pago por inteiro.
  const toReceive = useMemo(() => {
    const productOpen = isStore ? 0 : round2(sales.filter((s) => s.status !== "cancelada").reduce((a, s) => a + Math.max(0, s.openValue || 0), 0));
    return productOpen + serviceToReceive();
  }, [isClinic, isStore, isBarber, appointments, orders, sales, bookings]);

  function serviceToReceive() {
    if (isClinic) {
      return round2(
        appointments
          .filter((a) => a.status === "concluido" || a.status === "em_atendimento")
          .reduce((s, a) => s + Math.max(0, (a.price || 0) - (a.discount || 0) - (a.amountPaid || 0)), 0)
      );
    }
    if (isBarber) {
      return round2(
        bookings
          .filter((b) => b.status === "concluido" || b.status === "confirmado")
          .reduce((s, b) => s + Math.max(0, (b.status === "concluido" ? b.price || 0 : b.amountDue || 0) - (b.amountPaid || 0)), 0)
      );
    }
    if (isStore) return round2(sales.filter((s) => s.status !== "cancelada").reduce((a, s) => a + Math.max(0, s.openValue || 0), 0));
    return round2(orders.filter((o) => o.status === "pronto" || o.status === "entregue").reduce((s, o) => s + Math.max(0, o.openValue || 0), 0));
  }

  const byMethod = useMemo(() => {
    const m = new Map<string, number>();
    monthPayments.forEach((p) => m.set(PAYMENT_METHOD_LABELS[p.method], (m.get(PAYMENT_METHOD_LABELS[p.method]) || 0) + p.amount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]) as [string, number][];
  }, [monthPayments]);

  const byStaff = useMemo(() => {
    const m = new Map<string, number>();
    monthPayments.forEach((p) => {
      const k = p.staffName || "Sem responsável";
      m.set(k, (m.get(k) || 0) + p.amount);
    });
    return [...m.entries()].sort((a, b) => b[1] - a[1]) as [string, number][];
  }, [monthPayments]);

  function exportExcel() {
    exportTableExcel(
      `faturamento-${month}.xlsx`,
      "Recebimentos",
      [
        { key: "date", label: "Data" },
        { key: "who", label: isClinic ? "Paciente" : "Cliente" },
        { key: "what", label: isClinic || isBarber ? (isBarber ? "Serviço" : "Procedimento") : isStore ? "Venda" : "Ordem de serviço" },
        { key: "staff", label: segment.staffWord },
        { key: "method", label: "Forma" },
        { key: "amount", label: "Valor (R$)" },
      ],
      monthPayments.map((p: ReceivedPayment) => ({
        date: dateBR(p.date),
        who: p.who,
        what: p.what,
        staff: p.staffName || "",
        method: PAYMENT_METHOD_LABELS[p.method],
        amount: p.amount,
      }))
    );
  }

  if (!can("financial", "view")) return null;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Faturamento"
        subtitle={isBarber ? "Tudo que foi recebido pelos agendamentos." : isClinic ? "Tudo que a clínica recebeu pelas consultas." : isStore ? "Tudo que a loja recebeu nas vendas." : "Tudo que a oficina recebeu pelas ordens de serviço."}
        icon="coins"
      >
        <button className="btn-secondary" onClick={exportExcel} disabled={monthPayments.length === 0}>
          Exportar Excel
        </button>
      </PageHeader>

      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="fin-month">Mês</label>
          <input id="fin-month" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Recebido no mês" value={brl(received)} tone="success" icon="trendUp" hint={`${monthPayments.length} pagamento(s)`} />
        <StatCard label="Despesas do mês" value={brl(spent)} tone="danger" icon="trendDown" hint="Lançadas em Despesas" />
        <StatCard label="Resultado" value={brl(result)} tone={result >= 0 ? "steel" : "danger"} icon="coins" hint="Recebido − despesas" />
        <StatCard
          label="A receber"
          value={brl(toReceive)}
          tone={toReceive > 0 ? "warn" : "neutral"}
          icon="cash"
          hint={isBarber ? "Concluídos em aberto e sinais pendentes" : isClinic ? "Consultas atendidas não pagas" : isStore ? "Vendas fiado com saldo" : "OS prontas/entregues em aberto"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Por forma de pagamento" subtitle="Como os clientes pagaram neste mês">
          <BarList rows={byMethod} empty="Nenhum recebimento neste mês." />
        </ChartCard>
        <ChartCard title={isClinic || isBarber ? "Por profissional" : isStore ? "Por vendedor" : "Por mecânico"} subtitle="Quanto cada um gerou de receita">
          <BarList rows={byStaff} empty="Nenhum recebimento neste mês." />
        </ChartCard>
      </div>

      <div className="card overflow-x-auto">
        <div className="flex items-center justify-between gap-3 border-b border-ink-600 px-4 py-3">
          <h2 className="font-display text-lg text-mist-100">Recebimentos do mês</h2>
          {can("expenses", "view") && (
            <Link to={`/despesas?mes=${month}`} className="text-sm font-semibold text-steel hover:underline">
              Ver despesas →
            </Link>
          )}
        </div>
        {monthPayments.length === 0 ? (
          <EmptyState icon="cash" title="Nenhum recebimento neste mês" text={isBarber ? "Registre os pagamentos em AGENDAMENTOS COM CLIENTES." : isClinic ? "Registre os pagamentos na Agenda de consultas." : isStore ? "Registre vendas na tela de Vendas." : "Registre os pagamentos dentro da ordem de serviço."} />
        ) : (
          <table className="table-shell">
            <thead>
              <tr>
                <th>Data</th>
                <th>{isClinic ? "Paciente" : "Cliente"}</th>
                <th>{isClinic || isBarber ? (isBarber ? "Serviço" : "Procedimento") : isStore ? "Venda" : "Ordem de serviço"}</th>
                <th>Forma</th>
                <th className="text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {monthPayments.map((p) => (
                <tr key={`${p.refId}-${p.id}`}>
                  <td>{dateBR(p.date)}</td>
                  <td className="font-semibold text-mist-100">{p.who}</td>
                  <td>{p.what}</td>
                  <td>{PAYMENT_METHOD_LABELS[p.method]}</td>
                  <td className="text-right font-semibold text-success">{brl(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
