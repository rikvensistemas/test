import{E as _}from"./jspdf.es.min-DvDfoF57.js";import{a8 as A,g as H,aP as q,f as I}from"./index-BG8MSCuv.js";import{h as K}from"./orderTotals-B5urolvO.js";function M(e){return(e||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase()}function ee(e,t){if(!e)return null;const a=M(`${e.productType} ${e.category} ${e.subcategory||""} ${e.name}`);if(/vestido/.test(a))return{kind:"vestido",jacket:!1,pants:!1};if(!/terno|blazer|paleto|smoking|fraque|summer/.test(a))return null;const i=((t==null?void 0:t.components)||[]).map(M);if(i.length>0){const o=i.some(p=>/paleto|blazer|jaqueta|casaco|smoking|fraque/.test(p)),d=i.some(p=>/calca/.test(p));return!o&&!d?null:{kind:"terno",jacket:o,pants:d}}return{kind:"terno",jacket:!0,pants:!(/blazer|paleto/.test(a)&&!/terno|smoking|fraque|summer/.test(a))}}const S=[{key:"punho",label:"Altura total do punho"}],P=[{key:"calcaAltura",label:"Altura total da calça"},{key:"calcaCintura",label:"Cintura total da calça"}],E=[{key:"busto",label:"Busto"},{key:"abaixoBusto",label:"Abaixo do busto"},{key:"cintura",label:"Cintura"},{key:"quadril",label:"Quadril"},{key:"saiaFrente",label:"Altura da saia — parte da frente"},{key:"saiaCostas",label:"Altura da saia — parte das costas"}];function $(e){const t=Number(String(e??"").trim().replace(",","."));return Number.isFinite(t)&&t>0?t:null}const v=e=>`${String(e??"").trim().replace(".",",")} cm`;function te(e,t){const a=[],i=n=>n.forEach(o=>$(t[o.key])===null&&a.push(o.label));return e.kind==="terno"?(e.jacket&&i(S),e.pants&&i(P),e.jacket&&(t.backAdjust!=="sim"&&t.backAdjust!=="nao"?a.push("Ajuste na parte de trás (sim ou não)"):t.backAdjust==="sim"&&!(t.backAdjustNote||"").trim()&&a.push("Descrição do ajuste na parte de trás")),e.pants&&(t.legAdjust!=="sim"&&t.legAdjust!=="nao"?a.push("Ajuste nas laterais da perna (sim ou não)"):t.legAdjust==="sim"&&!(t.legAdjustNote||"").trim()&&a.push("Descrição do ajuste nas laterais da perna")),a):(i(E),t.strapAdjust!=="sim"&&t.strapAdjust!=="nao"?a.push("Ajuste na alça (sim ou não)"):t.strapAdjust==="sim"&&(["direita","esquerda","ambas"].includes(t.strapSide)?t.strapSide==="direita"?$(t.strapRight)===null&&a.push("Medida do ajuste da alça direita"):t.strapSide==="esquerda"?$(t.strapLeft)===null&&a.push("Medida do ajuste da alça esquerda"):t.strapMode!=="igual"&&t.strapMode!=="diferente"?a.push("Alças com a mesma medida ou medidas diferentes"):t.strapMode==="igual"?$(t.strapBoth)===null&&a.push("Medida do ajuste das alças"):($(t.strapRight)===null&&a.push("Medida do ajuste da alça direita"),$(t.strapLeft)===null&&a.push("Medida do ajuste da alça esquerda")):a.push("Qual alça será ajustada")),a)}function ae(e,t){const a={},i=n=>{const o=(t[n]||"").trim();o&&(a[n]=o)};return e.kind==="terno"?(e.jacket&&(S.forEach(n=>i(n.key)),i("backAdjust"),t.backAdjust==="sim"&&i("backAdjustNote")),e.pants&&(P.forEach(n=>i(n.key)),i("legAdjust"),t.legAdjust==="sim"&&i("legAdjustNote"))):(E.forEach(n=>i(n.key)),i("strapAdjust"),t.strapAdjust==="sim"&&(i("strapSide"),t.strapSide==="direita"?i("strapRight"):t.strapSide==="esquerda"?i("strapLeft"):t.strapSide==="ambas"&&(i("strapMode"),t.strapMode==="igual"?i("strapBoth"):(i("strapRight"),i("strapLeft"))))),i("notes"),a}function y(e,t){const a=[],i=o=>o.forEach(d=>t[d.key]&&a.push({label:d.label,value:v(t[d.key])})),n=(o,d,p)=>{d==="sim"?a.push({label:o,value:`Sim — ${p||""}`.trim()}):d==="nao"&&a.push({label:o,value:"Não"})};if(e==="terno")i(S),i(P),n("Ajuste na parte de trás do terno",t.backAdjust,t.backAdjustNote),n("Ajuste nas laterais da perna da calça",t.legAdjust,t.legAdjustNote);else if(i(E),t.strapAdjust==="nao")a.push({label:"Ajuste na alça",value:"Não"});else if(t.strapAdjust==="sim"){let o="Sim — ";t.strapSide==="direita"?o+=`alça direita: ${v(t.strapRight)}`:t.strapSide==="esquerda"?o+=`alça esquerda: ${v(t.strapLeft)}`:t.strapMode==="igual"?o+=`ambas as alças, mesma medida: ${v(t.strapBoth)}`:o+=`direita: ${v(t.strapRight)} · esquerda: ${v(t.strapLeft)}`,a.push({label:"Ajuste na alça",value:o})}return t.notes&&a.push({label:"Observações",value:t.notes}),a}function U(e){return e.filter(t=>t.measureKind&&t.measures&&t.measures.length>0)}function z(e,t){if(!K(e))throw new Error(`O pedido ${e.orderNumber} ainda não tem nenhum valor lançado — ${t} só é liberado depois de lançar um pagamento.`)}function s(e){return String(e??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}function C(e){return(e.surcharge||0)>0&&e.surchargeMode!=="peca"}function w(e){return Math.max((e.totalValue||0)-(e.discount||0)+(e.surcharge||0)-(e.creditUsed||0),0)}function l(e){return(e||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}function r(e){if(!e)return"—";const[t,a,i]=e.split("-");return i&&a&&t?`${i}/${a}/${t}`:e}const W=`
  body { font-family: 'Times New Roman', Times, serif; color: #1a1a1a; padding: 40px; max-width: 780px; margin: 0 auto; }
  h1 { font-size: 20px; letter-spacing: 1px; text-align: center; margin-bottom: 4px; }
  .subtitle { text-align: center; color: #555; margin-bottom: 28px; font-size: 13px; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #ccc; padding-bottom: 4px; margin-top: 24px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
  td, th { padding: 5px 6px; text-align: left; border-bottom: 1px solid #eee; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; font-size: 13px; }
  .clause { font-size: 12.5px; margin: 6px 0; line-height: 1.5; }
  .totals { margin-top: 10px; font-size: 13px; }
  .totals b { font-size: 15px; }
  .sign { margin-top: 60px; display: flex; justify-content: space-between; gap: 40px; }
  .sign div { flex: 1; text-align: center; }
  .sign .line { border-top: 1px solid #333; margin-top: 50px; padding-top: 6px; font-size: 12px; }
  .footer { margin-top: 40px; font-size: 10.5px; color: #777; text-align: center; }
  .mcard { border: 1px solid #bbb; border-radius: 6px; padding: 10px 14px; margin: 14px 0; page-break-inside: avoid; }
  .mcard h3 { margin: 0 0 4px; font-size: 14px; }
  .mcard .meta { font-size: 12px; color: #444; margin-bottom: 6px; line-height: 1.5; }
  .mcard table td:first-child { width: 48%; font-weight: bold; }
  @media print { body { padding: 0; } }
`;function V(e){return`
    <table>
      <thead><tr><th>Produto</th><th>Código</th><th>Componentes locados</th><th>Qtd.</th><th>Valor unit.</th><th>Subtotal</th></tr></thead>
      <tbody>
        ${e.items.map(t=>`<tr><td>${s(t.productName)}</td><td>${s(t.internalCode)}</td><td>${t.components&&t.components.length>0?s(t.components.join(", ")):"—"}</td><td>${t.quantity}</td><td>${l(t.unitValue)}</td><td>${l(t.unitValue*t.quantity)}</td></tr>`).join("")}
      </tbody>
    </table>`}function ie(e,t,a){return`
    <h1>${s(a.title)}</h1>
    <p class="subtitle">Pedido nº ${s(e.orderNumber)}</p>

    <h2>Empresa</h2>
    <div class="grid">
      <div><b>Nome fantasia:</b> ${s(t.tradeName||"—")}</div>
      <div><b>Razão social:</b> ${s(t.legalName||"—")}</div>
      <div><b>CNPJ:</b> ${s(t.cnpj||"—")}</div>
      <div><b>Telefone:</b> ${s(t.phone||"—")}</div>
      <div><b>Endereço:</b> ${s(t.address||"—")}</div>
      <div><b>E-mail:</b> ${s(t.email||"—")}</div>
    </div>

    <h2>Cliente</h2>
    <div class="grid">
      <div><b>Nome:</b> ${s(e.clientName)}</div>
      <div><b>CPF:</b> ${s(e.clientCpf)}</div>
      <div><b>Telefone:</b> ${s(e.clientPhone)}</div>
      <div><b>Tipo:</b> ${e.type==="venda"?"Venda":"Locação"}</div>
      <div><b>Categoria do cliente:</b> ${e.clientCategory?q[e.clientCategory]:"—"}</div>
    </div>

    <h2>Produtos</h2>
    ${V(e)}

    <h2>Datas</h2>
    <div class="grid">
      <div><b>Data do pedido:</b> ${r(e.orderDate)}</div>
      <div><b>Data do evento:</b> ${r(e.eventDate)}</div>
      <div><b>Data da prova:</b> ${r(e.fittingDate)} ${s(e.fittingTime||"")}</div>
      <div><b>Data da retirada:</b> ${r(e.pickupDate)} ${s(e.pickupTime||"")}</div>
      <div><b>Data da devolução:</b> ${r(e.returnDate)} ${s(e.returnTime||"")}</div>
    </div>

    <h2>Valores</h2>
    <div class="totals">
      <div>Forma de pagamento: ${I[e.paymentMethod]||"—"}</div>
      <div>Valor dos produtos: ${l(e.totalValue)}</div>
      <div>Desconto: ${l(e.discount)} &nbsp; | &nbsp; Crédito usado: ${l(e.creditUsed)}</div>
      ${C(e)?`<div>Acréscimo: ${l(e.surcharge)}${e.surchargeReason?` — ${s(e.surchargeReason)}`:""}</div>`:""}
      <div><b>Total do pedido: ${l(w(e))}</b></div>
      <div>Valor pago: ${l(e.amountPaid)}</div>
      <div><b>Valor em aberto: ${l(e.openValue)}</b></div>
    </div>

    ${e.orderDetails?`<h2>Informações complementares</h2><p class="clause" style="white-space:pre-wrap">${s(e.orderDetails)}</p>`:""}

    <h2>Cláusulas</h2>
    <p class="clause">${s(a.introText)}</p>
    ${a.clauses.map((i,n)=>`<p class="clause">${n+1}. ${s(i)}</p>`).join("")}

    <div class="sign">
      <div>
        <div class="line">${s(e.clientName)}<br/>CPF ${s(e.clientCpf)}</div>
      </div>
      <div>
        <div class="line">${s(t.legalName||a.companySignatureLabel)}</div>
      </div>
    </div>

    <p class="footer">${s(a.footer)}</p>
  `}function J(e){return`
    <h2>Valores</h2>
    <div class="totals">
      <div>Valor dos produtos: ${l(e.totalValue)}</div>
      ${(e.discount||0)>0?`<div>Desconto: − ${l(e.discount)}</div>`:""}
      ${C(e)?`<div>Acréscimo: + ${l(e.surcharge)}${e.surchargeReason?` — ${s(e.surchargeReason)}`:""}</div>`:""}
      ${(e.creditUsed||0)>0?`<div>Crédito usado: − ${l(e.creditUsed)}</div>`:""}
      <div><b>Total do pedido: ${l(w(e))}</b></div>
      <div>Valor pago: ${l(e.amountPaid)}</div>
      <div><b>Valor em aberto: ${l(e.openValue)}</b></div>
    </div>`}function oe(e,t,a){return`
    <h1>${s(a.title)}</h1>
    <p class="subtitle">Pedido nº ${s(e.orderNumber)}</p>

    <h2>Empresa</h2>
    <div class="grid">
      <div><b>Nome fantasia:</b> ${s(t.tradeName||"—")}</div>
      <div><b>Telefone:</b> ${s(t.phone||"—")}</div>
    </div>

    <h2>Cliente</h2>
    <div class="grid">
      <div><b>Nome:</b> ${s(e.clientName)}</div>
      <div><b>CPF:</b> ${s(e.clientCpf)}</div>
    </div>

    <h2>Produtos retirados</h2>
    ${V(e)}

    ${J(e)}

    <h2>Datas</h2>
    <div class="grid">
      <div><b>Data da retirada:</b> ${r(e.pickupDate)} ${s(e.pickupTime||"")}</div>
      <div><b>Data da devolução:</b> ${r(e.returnDate)} ${s(e.returnTime||"")}</div>
    </div>

    <h2>Cláusulas</h2>
    <p class="clause">${s(a.introText)}</p>
    ${a.clauses.map((i,n)=>`<p class="clause">${n+1}. ${s(i)}</p>`).join("")}

    <div class="sign">
      <div><div class="line">${s(e.clientName)}<br/>CPF ${s(e.clientCpf)}</div></div>
      <div><div class="line">${s(t.legalName||a.companySignatureLabel)}</div></div>
    </div>

    <p class="footer">${s(a.footer)}</p>
  `}function se(e){return`
    <h1>PEDIDO INTERNO — USO EXCLUSIVO DA LOJA</h1>
    <p class="subtitle">Pedido nº ${s(e.orderNumber)} · não enviar ao cliente</p>

    <h2>Cliente</h2>
    <div class="grid">
      <div><b>Nome:</b> ${s(e.clientName)}</div>
      <div><b>CPF:</b> ${s(e.clientCpf)}</div>
      <div><b>Telefone:</b> ${s(e.clientPhone)}</div>
      <div><b>Vendedor:</b> ${s(e.sellerName||"—")}</div>
    </div>

    <h2>Produtos</h2>
    ${V(e)}

    <h2>Controle operacional</h2>
    <div class="grid">
      <div><b>Status:</b> ${H[e.status]||s(e.status)}</div>
      <div><b>Data do pedido:</b> ${r(e.orderDate)}</div>
      <div><b>Data do evento:</b> ${r(e.eventDate)}</div>
      <div><b>Prova:</b> ${r(e.fittingDate)} ${s(e.fittingTime||"")}</div>
      <div><b>Retirada:</b> ${r(e.pickupDate)}</div>
      <div><b>Devolução:</b> ${r(e.returnDate)}</div>
    </div>

    ${e.fittingNotes?`<h2>Observação da prova</h2><p class="clause">${s(e.fittingNotes)}</p>`:""}

    <h2>Valores</h2>
    <div class="totals">
      ${e.items.filter(t=>(t.surchargeIncluded||0)>0).map(t=>`<div>Acréscimo de ${l(t.surchargeIncluded||0)} embutido na peça ${s(t.productName)} (não aparece no contrato)</div>`).join("")}
      ${(e.surcharge||0)>0?`<div>Acréscimo no contrato: ${l(e.surcharge)}${e.surchargeReason?` — ${s(e.surchargeReason)}`:""}</div>`:""}
      <div>Valor total: ${l(w(e))} · Pago: ${l(e.amountPaid)} · Em aberto: ${l(e.openValue)}</div>
    </div>

    ${e.internalNotes?`<h2>Observações internas</h2><p class="clause">${s(e.internalNotes)}</p>`:""}
  `}function x(e,t){return`${r(e)}${t?` às ${t}`:""}`}function ne(e){const t=e.flatMap(a=>U(a.items).flatMap(i=>(i.measures||[]).map((n,o,d)=>{const p=y(i.measureKind,n);return`
        <div class="mcard" style="border:1px solid #bbb;border-radius:6px;padding:10px 14px;margin:14px 0;page-break-inside:avoid;">
          <h3 style="margin:0 0 4px;font-size:14px;">${s(i.productName)} <span style="font-weight:normal;color:#666">(${s(i.internalCode)})${i.components&&i.components.length>0?` — ${s(i.components.join(", "))}`:""}${d.length>1?` — unidade ${o+1} de ${d.length}`:""}</span></h3>
          <div class="meta" style="font-size:12px;color:#444;margin-bottom:6px;line-height:1.5;">
            <b>Cliente:</b> ${s(a.clientName)} · <b>Pedido:</b> ${s(a.orderNumber)}<br/>
            <b>Evento:</b> ${r(a.eventDate)} · <b>Prova:</b> ${x(a.fittingDate,a.fittingTime)} ·
            <b>Retirada:</b> ${x(a.pickupDate,a.pickupTime)} · <b>Devolução:</b> ${x(a.returnDate,a.returnTime)}
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:13px;"><tbody>${p.map(h=>`<tr><td style="width:48%;font-weight:bold;padding:4px 6px;border-bottom:1px solid #eee;">${s(h.label)}</td><td style="padding:4px 6px;border-bottom:1px solid #eee;">${s(h.value)}</td></tr>`).join("")}</tbody></table>
        </div>`})));return`
    <h1>MEDIDAS DOS PEDIDOS</h1>
    <p class="subtitle">Uso interno da loja · não enviar ao cliente</p>
    ${t.length>0?t.join(""):'<p class="clause">Nenhuma medida registrada para o(s) pedido(s) selecionado(s).</p>'}
  `}function le(e,t){const a=R();a.h1("MEDIDAS DOS PEDIDOS"),a.subtitle("Uso interno da loja · não enviar ao cliente");let i=0;e.forEach(n=>U(n.items).forEach(o=>(o.measures||[]).forEach((d,p,h)=>{i++;const m=o.components&&o.components.length>0?` — ${o.components.join(", ")}`:"";a.h2(`${o.productName} (${o.internalCode})${m}${h.length>1?` — unidade ${p+1}/${h.length}`:""}`),a.row("Cliente",n.clientName),a.row("Pedido",n.orderNumber),a.row("Evento",r(n.eventDate)),a.row("Prova",x(n.fittingDate,n.fittingTime)),a.row("Retirada",x(n.pickupDate,n.pickupTime)),a.row("Devolução",x(n.returnDate,n.returnTime)),y(o.measureKind,d).forEach(b=>a.row(b.label,b.value)),a.space(10)}))),i===0&&a.paragraph("Nenhuma medida registrada para o(s) pedido(s) selecionado(s)."),a.doc.save(t)}function Q(e,t){return t>0&&e===t?'<span class="pl-seal ok">✔ AJUSTADO</span>':`<span class="pl-seal">FALTA AJUSTAR${e>0?` (${t-e} de ${t})`:""}</span>`}function Y(e){const t=e.order,a=[t.pickupDate,t.fittingDate,t.eventDate,t.returnDate].filter(Boolean).length;let i=4.5+Math.ceil(a/2);return e.items.forEach(({item:n,pieces:o})=>{i+=1.5+o.length*1.1,n.components&&n.components.length>0&&(i+=1),(n.measures||[]).forEach((d,p,h)=>{h.length>1&&(i+=1),n.measureKind&&y(n.measureKind,d).forEach(m=>{i+=Math.max(1,Math.ceil((m.label.length+m.value.length)/46))})})}),i}function O(e){const t=e.order,a=(n,o,d)=>o?`<div class="pl-d${e.kinds.includes(n)?" on":""}"><span>${n}:</span> ${r(o)}${d?` ${s(d)}`:""}</div>`:"",i=e.items.map(({item:n,color:o,brand:d,pieces:p})=>{const h=[o,d,n.components&&n.components.length>0?n.components.join(", "):""].filter(Boolean),m=(n.measures||[]).map((b,k,D)=>{if(!n.measureKind)return"";const N=y(n.measureKind,b);return N.length===0?"":`${D.length>1?`<div class="pl-unit">Unidade ${k+1} de ${D.length}</div>`:""}
            <table class="pl-m"><tbody>${N.map(j=>`<tr><td>${s(j.label)}</td><td>${s(j.value)}</td></tr>`).join("")}</tbody></table>`}).join("");return`<div class="pl-it">
        <div class="pl-it-h"><b>${s(n.productName)}</b> <span class="g">(${s(n.internalCode)})</span>${n.quantity>1?` <b>× ${n.quantity}</b>`:""}</div>
        ${h.length>0?`<div class="pl-meta">${s(h.join(" · "))}</div>`:""}
        ${p.map(b=>`<div class="pl-piece">${b.done?"☑":"☐"} ${s(b.label)} — <b>${b.done?"ajustado":"falta ajustar"}</b></div>`).join("")}
        ${m}
      </div>`}).join("");return`<div class="pl-card">
    <div class="pl-top"><span class="pl-client">${s(t.clientName)}</span><span class="pl-num">${s(t.orderNumber)}</span></div>
    ${e.adjust.total>0?`<div>${Q(e.adjust.done,e.adjust.total)}</div>`:""}
    <div class="pl-phone">Tel.: <b>${e.phone?s(e.phone):"—"}</b></div>
    <div class="pl-dates">${a("Retirada",t.pickupDate,t.pickupTime)}${a("Prova",t.fittingDate,t.fittingTime)}${a("Evento",t.eventDate)}${a("Devolução",t.returnDate,t.returnTime)}</div>
    ${i}
  </div>`}const T=`
  @page { size: A4; margin: 8mm; }
  body { font-family: Arial, Helvetica, sans-serif !important; padding: 0 !important; max-width: none !important; margin: 0 !important; color: #111; }
  * { box-sizing: border-box; }
  .pl-head { font-size: 10pt; margin: 0 0 3mm; display: flex; justify-content: space-between; border-bottom: 1px solid #999; padding-bottom: 1.5mm; }
  .pl-page { display: flex; gap: 4mm; align-items: flex-start; width: 194mm; page-break-after: always; break-after: page; }
  .pl-page:last-child { page-break-after: auto; break-after: auto; }
  .pl-col { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 3mm; }
  .pl-card { border: 1px solid #888; border-radius: 3px; padding: 2.2mm 2.8mm; font-size: 8.3pt; line-height: 1.3; break-inside: avoid; page-break-inside: avoid; }
  .pl-top { display: flex; justify-content: space-between; gap: 6px; align-items: baseline; border-bottom: 1px solid #ccc; padding-bottom: 1mm; margin-bottom: 1mm; }
  .pl-client { font-weight: bold; font-size: 10pt; }
  .pl-num { color: #555; white-space: nowrap; }
  .pl-phone { margin-bottom: 1mm; }
  .pl-seal { display: inline-block; border: 1.5px dashed #000; border-radius: 3px; padding: 0.4mm 2mm; margin-bottom: 1mm; font-weight: bold; letter-spacing: 0.4px; }
  .pl-seal.ok { border-style: solid; background: #000; color: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .pl-piece { margin-top: 0.5mm; }
  .pl-dates { display: grid; grid-template-columns: 1fr 1fr; gap: 0 3mm; margin-bottom: 1.2mm; color: #444; }
  .pl-d span { color: #777; }
  .pl-d.on { color: #000; font-weight: bold; }
  .pl-d.on span { color: #000; }
  .pl-it { border-top: 1px dashed #bbb; padding-top: 1mm; margin-top: 1mm; }
  .pl-it-h { font-size: 9pt; }
  .pl-it .g, .pl-meta { color: #555; }
  .pl-unit { font-size: 7.5pt; font-weight: bold; margin-top: 1mm; }
  table.pl-m { width: 100%; border-collapse: collapse; margin-top: 0.5mm; }
  table.pl-m td { padding: 0.5mm 1mm; border-bottom: 1px solid #e4e4e4; vertical-align: top; font-size: 8.3pt; line-height: 1.25; }
  table.pl-m td:first-child { width: 55%; color: #444; }
  table.pl-m td:last-child { font-weight: bold; }
  .pl-solo .pl-card { font-size: 12pt; padding: 6mm 7mm; }
  .pl-solo .pl-client { font-size: 16pt; }
  .pl-solo .pl-it-h { font-size: 13pt; }
  .pl-solo table.pl-m td { font-size: 12pt; }
  .pl-solo { width: 194mm; }
  @media screen {
    body { background: #e9e9e9 !important; }
    .pl-page, .pl-solo { background: #fff; padding: 8mm; width: 210mm; margin: 10px auto; box-shadow: 0 1px 4px rgba(0,0,0,.2); }
  }
`;function de(e){const t=new Date().toLocaleDateString("pt-BR"),a=m=>`<div class="pl-head"><b>Lista de separação — ${A()}</b><span>${m} pedido(s) · impresso em ${t}</span></div>`;if(e.length===0)return`<style>${T}</style><p>Nenhum pedido selecionado.</p>`;if(e.length===1)return`<style>${T}</style><div class="pl-solo">${a(1)}${O(e[0])}</div>`;const i=60,n=[[[],[]]],o=[[3,0]];let d=0,p=0;e.forEach(m=>{const b=Y(m)+1.5;o[d][p]>0&&o[d][p]+b>i&&(p===0?p=1:(d++,p=0,n.push([[],[]]),o.push([0,0]))),n[d][p].push(O(m)),o[d][p]+=b});const h=n.map(m=>`<div class="pl-page">${m.map(b=>`<div class="pl-col">${b.join("")}</div>`).join("")}</div>`).join("");return`<style>${T}</style>${a(e.length)}${h}`}function re(e,t){const a=window.open("","_blank","width=900,height=1000");if(!a){alert("Não foi possível abrir a janela de impressão. Verifique o bloqueador de pop-ups.");return}a.document.write(`
    <html>
      <head>
        <title>${s(t)}</title>
        <style>${W}</style>
      </head>
      <body>${e}</body>
    </html>
  `),a.document.close(),a.focus(),setTimeout(()=>a.print(),300)}function R(e){const t=new _({unit:"pt",format:"a4"}),a=48,i=t.internal.pageSize.getHeight(),n=t.internal.pageSize.getWidth();let o=56;function d(c=1,u=14){o+c*u>i-60&&(t.addPage(),o=56)}function p(c){d(2,20),t.setFont("times","bold"),t.setFontSize(15),t.text(c,n/2,o,{align:"center"}),o+=22}function h(c){t.setFont("times","normal"),t.setFontSize(10),t.setTextColor(90),t.text(c,n/2,o,{align:"center"}),t.setTextColor(20),o+=22}function m(c){t.setFont("times","bold"),t.setFontSize(11.5);const u=t.splitTextToSize(c.toUpperCase(),n-a*2);d(u.length+1,15),t.text(u,a,o),o+=(u.length-1)*14+6,t.setDrawColor(200),t.line(a,o,n-a,o),o+=16}function b(c,u){d(2,14),t.setFont("times","bold"),t.setFontSize(10),t.text(`${c}:`,a,o),t.setFont("times","normal");const f=t.splitTextToSize(u||"—",n-a*2-120);t.text(f,a+120,o),o+=Math.max(f.length,1)*13+3}function k(c,u){t.setFont("times","normal"),t.setFontSize(10);const f=u?`${u}. `:"",g=t.splitTextToSize(f+c,n-a*2);d(g.length,13),t.text(g,a,o),o+=g.length*13+4}function D(c){d(3,14),t.setFont("times","bold"),t.setFontSize(9.5),t.text("Produto",a,o),t.text("Componentes",a+150,o),t.text("Código",a+255,o),t.text("Qtd.",a+310,o),t.text("Unit.",a+345,o),t.text("Subtotal",a+420,o),o+=6,t.setDrawColor(220),t.line(a,o,n-a,o),o+=12,t.setFont("times","normal"),c.forEach(u=>{const f=u.components&&u.components.length>0?u.components.join(", "):"—",g=t.splitTextToSize(u.productName,140),L=t.splitTextToSize(f,98),F=Math.max(g.length,L.length,1);d(F,13),t.text(g,a,o),t.text(L,a+150,o),t.text(u.internalCode,a+255,o),t.text(String(u.quantity),a+310,o),t.text(l(u.unitValue),a+345,o),t.text(l(u.unitValue*u.quantity),a+420,o),o+=F*12+5}),o+=6}function N(c){o+=c}function j(c,u){d(6,14),o+=40;const f=(n-a*2)/2;t.setDrawColor(60),t.line(a,o,a+f-20,o),t.line(a+f+20,o,n-a,o),o+=14,t.setFont("times","normal"),t.setFontSize(9.5),t.text(c,a,o,{maxWidth:f-20}),t.text(u,a+f+20,o,{maxWidth:f-20}),o+=30}function B(c){t.setFont("times","italic"),t.setFontSize(8.5),t.setTextColor(130),t.text(c,n/2,i-30,{align:"center"})}return{doc:t,h1:p,subtitle:h,h2:m,row:b,paragraph:k,tableItems:D,space:N,signatures:j,footer:B}}function pe(e,t,a){z(e,"o contrato");const i=R(a.title);i.h1(a.title),i.subtitle(`Pedido nº ${s(e.orderNumber)}`),i.h2("Empresa"),i.row("Nome fantasia",t.tradeName),i.row("Razão social",t.legalName),i.row("CNPJ",t.cnpj),i.row("Telefone",t.phone),i.row("Endereço",t.address),i.row("E-mail",t.email),i.h2("Cliente"),i.row("Nome",e.clientName),i.row("CPF",e.clientCpf),i.row("Telefone",e.clientPhone),i.row("Tipo",e.type==="venda"?"Venda":"Locação"),i.row("Categoria do cliente",e.clientCategory?q[e.clientCategory]:"—"),i.h2("Produtos"),i.tableItems(e.items),i.h2("Datas"),i.row("Data do pedido",r(e.orderDate)),i.row("Data do evento",r(e.eventDate)),i.row("Data da prova",`${r(e.fittingDate)} ${s(e.fittingTime||"")}`.trim()),i.row("Data da retirada",`${r(e.pickupDate)} ${e.pickupTime||""}`.trim()),i.row("Data da devolução",`${r(e.returnDate)} ${e.returnTime||""}`.trim()),i.h2("Valores"),i.row("Forma de pagamento",I[e.paymentMethod]||"—"),i.row("Valor dos produtos",l(e.totalValue)),i.row("Desconto",l(e.discount)),C(e)&&i.row("Acréscimo",`${l(e.surcharge)}${e.surchargeReason?` — ${e.surchargeReason}`:""}`),i.row("Crédito usado",l(e.creditUsed)),i.row("Total do pedido",l(w(e))),i.row("Valor pago",l(e.amountPaid)),i.row("Valor em aberto",l(e.openValue)),e.orderDetails&&(i.h2("Informações complementares"),i.paragraph(e.orderDetails)),i.h2("Cláusulas"),i.paragraph(a.introText),a.clauses.forEach((n,o)=>i.paragraph(n,o+1)),i.signatures(`${s(e.clientName)}
CPF ${s(e.clientCpf)}`,t.legalName||a.companySignatureLabel),i.footer(a.footer),i.doc.save(`contrato-${s(e.orderNumber)}.pdf`)}function ue(e,t,a){z(e,"o termo de retirada");const i=R(a.title);i.h1(a.title),i.subtitle(`Pedido nº ${s(e.orderNumber)}`),i.h2("Empresa"),i.row("Nome fantasia",t.tradeName),i.row("Telefone",t.phone),i.h2("Cliente"),i.row("Nome",e.clientName),i.row("CPF",e.clientCpf),i.h2("Produtos retirados"),i.tableItems(e.items),i.h2("Valores"),i.row("Valor dos produtos",l(e.totalValue)),(e.discount||0)>0&&i.row("Desconto",`- ${l(e.discount)}`),C(e)&&i.row("Acréscimo",`+ ${l(e.surcharge)}${e.surchargeReason?` — ${e.surchargeReason}`:""}`),(e.creditUsed||0)>0&&i.row("Crédito usado",`- ${l(e.creditUsed)}`),i.row("Total do pedido",l(w(e))),i.row("Valor pago",l(e.amountPaid)),i.row("Valor em aberto",l(e.openValue)),i.h2("Datas"),i.row("Data da retirada",`${r(e.pickupDate)} ${e.pickupTime||""}`.trim()),i.row("Data da devolução",`${r(e.returnDate)} ${e.returnTime||""}`.trim()),i.h2("Cláusulas"),i.paragraph(a.introText),a.clauses.forEach((n,o)=>i.paragraph(n,o+1)),i.signatures(`${s(e.clientName)}
CPF ${s(e.clientCpf)}`,t.legalName||a.companySignatureLabel),i.footer(a.footer),i.doc.save(`retirada-${s(e.orderNumber)}.pdf`)}function ce(e,t){z(e,"o contrato");const a=encodeURIComponent(`Contrato — Pedido ${e.orderNumber} — ${A()}`),i=encodeURIComponent(`Olá ${s(e.clientName)},

Segue o resumo do seu contrato referente ao pedido ${s(e.orderNumber)}:

Produtos: ${e.items.map(n=>`${n.productName} (x${n.quantity})`).join(", ")}
Data da retirada: ${r(e.pickupDate)}
Data da devolução: ${r(e.returnDate)}
Valor total: ${l(w(e))}
Valor em aberto: ${l(e.openValue)}

Obs.: anexe o arquivo PDF do contrato (baixado pelo sistema) antes de enviar este e-mail.

Atenciosamente,
${A()}`);return`mailto:${t||""}?subject=${a}&body=${i}`}export{te as a,y as b,ae as c,ne as d,le as e,ce as f,se as g,ie as h,U as i,pe as j,oe as k,ue as l,ee as m,de as n,re as o};
