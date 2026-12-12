import { CompanySettings, ServiceOrder, SERVICE_ORDER_STATUS_LABELS } from "../types";
import { dateBR } from "../utils/dates";
import { brl } from "../utils/segmentPayments";
import { partsTotal, servicesTotal } from "../utils/serviceOrderTotals";
import { formatPlate } from "./VehicleService";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** HTML da ordem de serviço / orçamento, pronto para imprimir ou salvar em PDF. */
export function buildServiceOrderHtml(order: ServiceOrder, company: CompanySettings | null): string {
  const isQuote = order.status === "orcamento";
  const th = "text-align:left;padding:6px 8px;border-bottom:2px solid #222;font-size:12px;";
  const td = "padding:6px 8px;border-bottom:1px solid #ddd;font-size:13px;";

  const rows = (kind: "servico" | "peca") =>
    order.items
      .filter((i) => i.kind === kind)
      .map(
        (i) =>
          `<tr><td style="${td}">${esc(i.name)}</td><td style="${td}text-align:center;">${i.quantity}</td><td style="${td}text-align:right;">${brl(i.unitValue)}</td><td style="${td}text-align:right;">${brl(i.quantity * i.unitValue)}</td></tr>`
      )
      .join("");

  const table = (title: string, body: string, total: number) =>
    body
      ? `<h3 style="margin:18px 0 6px;font-size:14px;">${title}</h3>
         <table style="width:100%;border-collapse:collapse;">
           <thead><tr><th style="${th}">Descrição</th><th style="${th}text-align:center;width:60px;">Qtd</th><th style="${th}text-align:right;width:100px;">Unitário</th><th style="${th}text-align:right;width:110px;">Total</th></tr></thead>
           <tbody>${body}</tbody>
           <tfoot><tr><td colspan="3" style="${td}text-align:right;font-weight:bold;">Subtotal</td><td style="${td}text-align:right;font-weight:bold;">${brl(total)}</td></tr></tfoot>
         </table>`
      : "";

  return `
  <div style="font-family:Arial,Helvetica,sans-serif;color:#111;max-width:760px;margin:0 auto;padding:12px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:3px solid #111;padding-bottom:10px;">
      <div>
        <h1 style="margin:0;font-size:22px;">${esc(company?.tradeName || "Oficina")}</h1>
        <p style="margin:4px 0 0;font-size:12px;color:#444;">
          ${esc(company?.legalName || "")}${company?.cnpj ? ` · CNPJ ${esc(company.cnpj)}` : ""}<br/>
          ${esc(company?.address || "")}${company?.phone ? ` · ${esc(company.phone)}` : ""}
        </p>
      </div>
      <div style="text-align:right;">
        <p style="margin:0;font-size:12px;color:#444;">${isQuote ? "ORÇAMENTO" : "ORDEM DE SERVIÇO"}</p>
        <p style="margin:2px 0 0;font-size:22px;font-weight:bold;">${esc(order.number)}</p>
        <p style="margin:2px 0 0;font-size:12px;">Entrada: ${dateBR(order.entryDate)}</p>
        ${order.expectedDate ? `<p style="margin:0;font-size:12px;">Previsão: ${dateBR(order.expectedDate)}</p>` : ""}
      </div>
    </div>

    <table style="width:100%;margin-top:14px;font-size:13px;border-collapse:collapse;">
      <tr>
        <td style="vertical-align:top;width:50%;padding-right:10px;">
          <b>Cliente</b><br/>${esc(order.clientName)}<br/>${esc(order.clientPhone || "")}
        </td>
        <td style="vertical-align:top;">
          <b>Veículo</b><br/>${esc(order.vehicleDesc)}<br/>Placa: <b>${esc(formatPlate(order.vehiclePlate))}</b>${order.km ? ` · ${order.km.toLocaleString("pt-BR")} km` : ""}
        </td>
      </tr>
    </table>

    <p style="margin:14px 0 2px;font-size:13px;"><b>Defeito relatado:</b> ${esc(order.complaint)}</p>
    ${order.diagnosis ? `<p style="margin:2px 0;font-size:13px;"><b>Diagnóstico:</b> ${esc(order.diagnosis)}</p>` : ""}
    ${order.staffName ? `<p style="margin:2px 0;font-size:13px;"><b>Mecânico:</b> ${esc(order.staffName)}</p>` : ""}

    ${table("Serviços (mão de obra)", rows("servico"), servicesTotal(order.items))}
    ${table("Peças", rows("peca"), partsTotal(order.items))}

    <table style="width:100%;margin-top:18px;border-collapse:collapse;">
      <tr><td></td><td style="width:230px;">
        <table style="width:100%;font-size:13px;border-collapse:collapse;">
          ${order.discount ? `<tr><td style="padding:3px 0;">Desconto</td><td style="text-align:right;">− ${brl(order.discount)}</td></tr>` : ""}
          <tr><td style="padding:6px 0;border-top:2px solid #111;font-size:16px;"><b>TOTAL</b></td><td style="text-align:right;border-top:2px solid #111;font-size:16px;"><b>${brl(order.totalValue)}</b></td></tr>
          ${order.amountPaid ? `<tr><td style="padding:3px 0;">Pago</td><td style="text-align:right;">${brl(order.amountPaid)}</td></tr>` : ""}
          ${order.openValue > 0 && order.amountPaid ? `<tr><td style="padding:3px 0;"><b>Falta pagar</b></td><td style="text-align:right;"><b>${brl(order.openValue)}</b></td></tr>` : ""}
        </table>
      </td></tr>
    </table>

    <p style="margin:6px 0 0;font-size:11px;color:#555;">Situação: ${esc(SERVICE_ORDER_STATUS_LABELS[order.status])}${isQuote ? " · Orçamento sujeito à aprovação do cliente. Valores podem mudar se surgirem novos reparos." : ""}</p>

    <div style="display:flex;gap:40px;margin-top:56px;font-size:12px;">
      <div style="flex:1;border-top:1px solid #111;padding-top:4px;text-align:center;">Cliente</div>
      <div style="flex:1;border-top:1px solid #111;padding-top:4px;text-align:center;">${esc(company?.tradeName || "Oficina")}</div>
    </div>
  </div>`;
}
