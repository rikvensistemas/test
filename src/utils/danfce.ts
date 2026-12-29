import QRCode from "qrcode";

export type Danfce = {
  name: string; cnpj: string; ie: string; address: string; serie: number; number: number; date: string;
  items: { name: string; qty: number; unit: string; total: string }[];
  total: string; payment: string; key: string; protocol: string; qr: string; url: string; test: boolean; contingency?: boolean; ibs?: number; cbs?: number;
};

const PAYMENT: Record<string, string> = { "01": "Dinheiro", "03": "Cartão de crédito", "04": "Cartão de débito", "17": "Pix" };
const esc = (v: unknown) => String(v).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (v: string) => Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 });

/** Cupom da NFC-e para impressora térmica de 80 mm. A janela precisa ser aberta no clique. */
export async function printDanfce(win: Window, d: Danfce) {
  const qr = await QRCode.toDataURL(d.qr, { margin: 1, width: 220, errorCorrectionLevel: "M" });
  win.document.write(`<!doctype html><meta charset="utf-8"><title>Cupom ${d.number}</title>
<style>@page{size:80mm auto;margin:3mm}body{font:11px monospace;width:72mm;margin:0 auto;color:#000;text-align:center}
table{width:100%;border-collapse:collapse;text-align:left}td{vertical-align:top}td:last-child{text-align:right}hr{border:0;border-top:1px dashed #000}p{margin:3px 0}</style>
<p><b>${esc(d.name)}</b></p><p>CNPJ ${esc(d.cnpj)} IE ${esc(d.ie)}</p><p>${esc(d.address)}</p><hr>
<p>Documento Auxiliar da Nota Fiscal de Consumidor Eletrônica</p>
${d.test ? "<p><b>EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL</b></p>" : ""}<hr>
${d.contingency && !d.protocol ? "<p><b>EMITIDA EM CONTINGÊNCIA<br>Pendente de autorização</b></p><hr>" : ""}
<table>${d.items.map((i, n) => `<tr><td>${n + 1} ${esc(i.name)}<br>${i.qty} UN x ${money(i.unit)}</td><td>${money(i.total)}</td></tr>`).join("")}</table><hr>
<table><tr><td>Qtde. total de itens</td><td>${d.items.length}</td></tr><tr><td><b>Valor total R$</b></td><td><b>${money(d.total)}</b></td></tr>
<tr><td>${PAYMENT[d.payment] ?? d.payment}</td><td>${money(d.total)}</td></tr></table><hr>
${d.ibs || d.cbs ? `<p>IBS R$ ${money(String(d.ibs ?? 0))} | CBS R$ ${money(String(d.cbs ?? 0))}</p><hr>` : ""}
<p>Consulte pela chave de acesso em<br>${esc(d.url)}</p><p>${d.key.replace(/(\d{4})/g, "$1 ")}</p>
<p>CONSUMIDOR NÃO IDENTIFICADO</p>
<p>NFC-e nº ${d.number} Série ${d.serie}<br>${esc(new Date(d.date).toLocaleString("pt-BR"))}</p>
${d.protocol ? `<p>Protocolo de autorização: ${esc(d.protocol)}</p>` : ""}<img src="${qr}" alt="QR Code">`);
  win.document.close();
  win.onload = () => win.print();
  setTimeout(() => win.print(), 500);
}
