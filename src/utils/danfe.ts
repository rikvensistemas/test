import JsBarcode from "jsbarcode";

/** DANFE A4 retrato, folhas soltas: MOC 7.0, Anexo II, item 3.8.1 (medidas em cm). Montado só a partir do XML autorizado.
 *  O quadro "Cálculo do ISSQN" é suprimido (item 3.3.3) e o espaço vai para produtos e informações complementares. */
const esc = (v: string) => v.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (v: string) => Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
const FRETE: Record<string, string> = { "0": "0-REMETENTE", "1": "1-DESTINATÁRIO", "2": "2-TERCEIROS", "3": "3-PRÓPRIO REMET.", "4": "4-PRÓPRIO DEST.", "9": "9-SEM TRANSPORTE" };
const box = (x: number, y: number, w: number, h: number, label: string, value = "", cls = "") =>
  `<div class="b ${cls}" style="left:${x}cm;top:${y}cm;width:${w}cm;height:${h}cm">${label ? `<small>${label}</small>` : ""}${value}</div>`;
const title = (y: number, text: string) => `<h4 style="top:${y}cm">${text}</h4>`;
const COLS: [string, number][] = [["CÓDIGO", 1.2], ["DESCRIÇÃO DOS PRODUTOS/SERVIÇOS", 5.67], ["NCM/SH", 1.2], ["CST", 0.75], ["CFOP", 0.7], ["UNID.", 0.7], ["QUANT.", 1.1], ["V. UNIT.", 1.4], ["V. TOTAL", 1.45], ["B.CÁLC. ICMS", 1.45], ["V. ICMS", 1.3], ["V. IPI", 1.05], ["ALÍQ. ICMS", 0.7], ["ALÍQ. IPI", 0.63]];
const head = `<table><colgroup>${COLS.map(([, w]) => `<col style="width:${w}cm">`).join("")}</colgroup><thead><tr>${COLS.map(([h]) => `<th>${h}</th>`).join("")}</tr></thead><tbody></tbody></table>`;

export function printDanfe(win: Window, procXml: string) {
  const doc = new DOMParser().parseFromString(procXml, "application/xml");
  const el = (name: string, from: Document | Element = doc) => from.getElementsByTagName(name)[0] as Element | undefined;
  const v = (name: string, from: Element | Document | null | undefined = doc) => esc((from && el(name, from)?.textContent) || "");
  const all = (name: string) => Array.from(doc.getElementsByTagName(name));
  const emit = el("emit") ?? null, dest = el("dest") ?? null, ee = el("enderEmit") ?? null, de = el("enderDest") ?? null;
  const tot = el("ICMSTot") ?? null, prot = el("infProt") ?? null, t = el("transporta") ?? null, veic = el("veicTransp") ?? null, vol = el("vol") ?? null;
  const ibsTot = el("IBSCBSTot") ?? null;
  const key = v("chNFe", prot);
  if (!key) throw new Error("XML sem protocolo");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(svg, key, { format: "CODE128C", displayValue: false, height: 40, width: 2, margin: 0 });
  svg.setAttribute("viewBox", `0 0 ${parseFloat(svg.getAttribute("width")!)} 40`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("style", "width:7.4cm;height:1cm");
  svg.removeAttribute("width");
  svg.removeAttribute("height");
  const day = (s: string) => (s ? s.slice(0, 10).split("-").reverse().join("/") : "");
  const when = (s: string) => (s ? `${day(s)} ${s.slice(11, 19)}` : "");
  const test = v("tpAmb", prot) === "2";

  const header = (page: number, pages: number) => [
    box(0.25, 2.54, 10, 3.92, "", `<div class="emit"><b>${v("xNome", emit)}</b>${v("xLgr", ee)}, ${v("nro", ee)} ${v("xCpl", ee)}<br>${v("xBairro", ee)} - ${v("xMun", ee)}/${v("UF", ee)}<br>CEP ${v("CEP", ee)}${v("fone", ee) ? ` - FONE ${v("fone", ee)}` : ""}</div>`),
    box(10.25, 2.54, 2.54, 3.92, "", `<div class="id"><b class="danfe">DANFE</b><span>DOCUMENTO AUXILIAR DA NOTA FISCAL ELETRÔNICA</span><span>0 - ENTRADA<br>1 - SAÍDA &nbsp;<b class="tp">${v("tpNF")}</b></span><b>Nº ${v("nNF")}<br>SÉRIE ${v("serie")}<br>FOLHA ${String(page).padStart(2, "0")}/${String(pages).padStart(2, "0")}</b></div>`),
    box(12.79, 2.54, 8, 1.48, "", `<div class="c">${svg.outerHTML}</div>`),
    box(12.79, 4.02, 8, 0.85, "CHAVE DE ACESSO", `<div class="c key">${key.replace(/(\d{4})/g, "$1 ").trim()}</div>`),
    box(12.79, 4.87, 8, 1.59, "", `<div class="c msg">Consulta de autenticidade no portal nacional da NF-e<br>www.nfe.fazenda.gov.br/portal ou no site da Sefaz Autorizadora</div>`),
    box(0.25, 6.46, 12.54, 0.85, "NATUREZA DA OPERAÇÃO", v("natOp")),
    box(12.79, 6.46, 8, 0.85, "PROTOCOLO DE AUTORIZAÇÃO DE USO", `${v("nProt", prot)} ${when(v("dhRecbto", prot))}`),
    box(0.25, 7.31, 6.86, 0.85, "INSCRIÇÃO ESTADUAL", v("IE", emit)),
    box(7.11, 7.31, 6.86, 0.85, "INSCR. ESTADUAL DO SUBST. TRIBUT.", v("IEST", emit)),
    box(13.97, 7.31, 6.82, 0.85, "CNPJ", v("CNPJ", emit)),
  ].join("");

  const dups = all("dup").map((d) => `${v("nDup", d)} ${day(v("dVenc", d))} R$ ${money(v("vDup", d))}`).join(" | ");
  const tax = (list: [string, string][], y: number, xs: number[], ws: number[]) => list.map(([l, n], i) => box(xs[i], y, ws[i], 0.85, l, money(v(n, tot)), "r")).join("");
  const extra = [
    test ? "SEM VALOR FISCAL - AMBIENTE DE HOMOLOGAÇÃO." : "",
    v("tpEmis") !== "1" ? "<b>NF-e EMITIDA EM CONTINGÊNCIA.</b>" : "",
    v("infCpl"),
    v("refNFe") ? `Nota referenciada: ${v("refNFe")}` : "",
    el("ICMSUFDest") ? `DIFAL da UF destino R$ ${money(v("vICMSUFDest", tot))} + FCP R$ ${money(v("vFCPUFDest", tot))}.` : "",
    ibsTot ? `IBS/CBS: base R$ ${money(v("vBCIBSCBS", ibsTot))}; IBS estadual R$ ${money(v("vIBSUF", ibsTot))}; IBS municipal R$ ${money(v("vIBSMun", ibsTot))}; CBS R$ ${money(v("vCBS", ibsTot))}${el("ISTot") ? `; Imposto Seletivo R$ ${money(v("vIS", el("ISTot")))}` : ""}.` : "",
  ].filter(Boolean).join("<br>");

  const first = [
    box(0.25, 0.42, 16.1, 0.85, "", `<div class="rec">RECEBEMOS DE ${v("xNome", emit)} OS PRODUTOS E/OU SERVIÇOS CONSTANTES DA NOTA FISCAL ELETRÔNICA INDICADA AO LADO</div>`),
    box(16.35, 0.42, 4.44, 1.7, "", `<div class="c nf"><b>NF-e<br>Nº ${v("nNF")}<br>SÉRIE ${v("serie")}</b></div>`),
    box(0.25, 1.27, 4.1, 0.85, "DATA DE RECEBIMENTO"),
    box(4.35, 1.27, 12, 0.85, "IDENTIFICAÇÃO E ASSINATURA DO RECEBEDOR"),
    `<hr>`,
    title(8.16, "DESTINATÁRIO / REMETENTE"),
    box(0.25, 8.58, 12.32, 0.85, "NOME / RAZÃO SOCIAL", v("xNome", dest)),
    box(12.57, 8.58, 5.33, 0.85, "CNPJ / CPF", `<b>${v("CNPJ", dest) || v("CPF", dest)}</b>`),
    box(17.9, 8.58, 2.89, 0.85, "DATA DA EMISSÃO", day(v("dhEmi"))),
    box(0.25, 9.43, 10.16, 0.85, "ENDEREÇO", `${v("xLgr", de)}, ${v("nro", de)} ${v("xCpl", de)}`),
    box(10.41, 9.43, 4.83, 0.85, "BAIRRO / DISTRITO", v("xBairro", de)),
    box(15.24, 9.43, 2.67, 0.85, "CEP", v("CEP", de)),
    box(17.91, 9.43, 2.88, 0.85, "DATA ENTRADA / SAÍDA", `<b>${day(v("dhSaiEnt"))}</b>`),
    box(0.25, 10.28, 7.11, 0.85, "MUNICÍPIO", v("xMun", de)),
    box(7.36, 10.28, 4.06, 0.85, "FONE / FAX", v("fone", de)),
    box(11.42, 10.28, 1.14, 0.85, "UF", v("UF", de)),
    box(12.56, 10.28, 5.33, 0.85, "INSCRIÇÃO ESTADUAL", v("IE", dest)),
    box(17.89, 10.28, 2.9, 0.85, "HORA DA SAÍDA", `<b>${v("dhSaiEnt").slice(11, 19)}</b>`),
    title(11.09, "FATURA / DUPLICATA"),
    box(0.25, 11.51, 20.54, 0.85, "", dups),
    title(12.36, "CÁLCULO DO IMPOSTO"),
    tax([["BASE DE CÁLCULO DO ICMS", "vBC"], ["VALOR DO ICMS", "vICMS"], ["BASE DE CÁLC. ICMS ST", "vBCST"], ["VALOR DO ICMS ST", "vST"], ["VALOR TOTAL DOS PRODUTOS", "vProd"]], 12.78, [0.25, 4.31, 8.37, 12.43, 16.49], [4.06, 4.06, 4.06, 4.06, 4.3]),
    tax([["VALOR DO FRETE", "vFrete"], ["VALOR DO SEGURO", "vSeg"], ["DESCONTO", "vDesc"], ["OUTRAS DESPESAS", "vOutro"], ["VALOR DO IPI", "vIPI"]], 13.63, [0.25, 3.55, 6.85, 10.15, 13.45], [3.3, 3.3, 3.3, 3.3, 3.3]),
    box(16.75, 13.63, 4.04, 0.85, "VALOR TOTAL DA NOTA", `<b>${money(v("vNF", tot))}</b>`, "r"),
    title(14.48, "TRANSPORTADOR / VOLUMES TRANSPORTADOS"),
    box(0.25, 14.9, 9.02, 0.85, "NOME / RAZÃO SOCIAL", v("xNome", t)),
    box(9.27, 14.9, 2.79, 0.85, "FRETE POR CONTA", `<span class="fr">${FRETE[v("modFrete")] ?? ""}</span>`),
    box(12.06, 14.9, 1.78, 0.85, "CÓDIGO ANTT", v("RNTC", veic)),
    box(13.84, 14.9, 2.29, 0.85, "PLACA DO VEÍCULO", v("placa", veic)),
    box(16.13, 14.9, 0.76, 0.85, "UF", v("UF", veic)),
    box(16.89, 14.9, 3.9, 0.85, "CNPJ / CPF", v("CNPJ", t) || v("CPF", t)),
    box(0.25, 15.75, 9.02, 0.85, "ENDEREÇO", v("xEnder", t)),
    box(9.27, 15.75, 6.86, 0.85, "MUNICÍPIO", v("xMun", t)),
    box(16.13, 15.75, 0.76, 0.85, "UF", v("UF", t)),
    box(16.89, 15.75, 3.9, 0.85, "INSCRIÇÃO ESTADUAL", v("IE", t)),
    box(0.25, 16.6, 2.92, 0.85, "QUANTIDADE", v("qVol", vol)),
    box(3.17, 16.6, 3.05, 0.85, "ESPÉCIE", v("esp", vol)),
    box(6.22, 16.6, 3.05, 0.85, "MARCA", v("marca", vol)),
    box(9.27, 16.6, 4.83, 0.85, "NUMERAÇÃO", v("nVol", vol)),
    box(14.1, 16.6, 3.43, 0.85, "PESO BRUTO", v("pesoB", vol)),
    box(17.53, 16.6, 3.26, 0.85, "PESO LÍQUIDO", v("pesoL", vol)),
    title(25.49, "DADOS ADICIONAIS"),
    box(0.25, 25.91, 12.95, 3.49, "INFORMAÇÕES COMPLEMENTARES", `<div class="cpl">${extra}</div>`),
    box(13.2, 25.91, 7.59, 3.49, "RESERVADO AO FISCO", `<div class="cpl">${v("infAdFisco")}</div>`),
  ].join("");

  const rows = all("det").map((d) => {
    const icms = el("ICMS", d) ?? null, ibs = el("IBSCBS", d) ?? null;
    const notes = [v("infAdProd", d), ibs && el("gIBSCBS", ibs) ? `cClassTrib ${v("cClassTrib", ibs)} - IBS UF ${v("pIBSUF", ibs)}% ${money(v("vIBSUF", ibs))} - IBS Mun ${v("pIBSMun", ibs)}% ${money(v("vIBSMun", ibs))} - CBS ${v("pCBS", ibs)}% ${money(v("vCBS", ibs))}` : ""].filter(Boolean).join("<br>");
    const cells = [v("cProd", d), `${v("xProd", d)}${notes ? `<br>${notes}` : ""}`, v("NCM", d), `${v("orig", icms)}${v("CSOSN", icms) || v("CST", icms)}`, v("CFOP", d), v("uCom", d), v("qCom", d), money(v("vUnCom", d)), money(v("vProd", d)), money(v("vBC", icms)), money(v("vICMS", icms)), money(v("vIPI", d)), money(v("pICMS", icms)), money(v("pIPI", d))];
    return `<tr>${cells.map((c, i) => `<td${i > 5 ? ' class="r"' : ""}>${c}</td>`).join("")}</tr>`;
  });

  const products = (top: number, height: number) => title(top, "DADOS DOS PRODUTOS / SERVIÇOS") + box(0.25, top + 0.42, 20.54, height, "", head, "prod");

  win.document.write(`<!doctype html><meta charset="utf-8"><title>DANFE ${v("nNF")}</title><style>
@page{size:A4 portrait;margin:0}*{box-sizing:border-box}body{margin:0;font-family:"Times New Roman",serif;color:#000}
.folha{position:relative;width:21cm;height:29.6cm;overflow:hidden;margin-left:-0.02cm}.folha+.folha{break-before:page}
.b{position:absolute;border:0.5pt solid #000;padding:0 0.08cm;overflow:hidden;font-size:10pt;line-height:1.1;white-space:nowrap}
small{display:block;font-size:6pt;text-transform:uppercase}h4{position:absolute;left:0.25cm;margin:0;padding-top:0.1cm;font-size:6pt;font-weight:bold}
.r{text-align:right}.r small{text-align:left}.c{text-align:center}.key{font-size:9pt;font-weight:bold}.msg{font-size:8pt;white-space:normal;padding-top:0.3cm}
.emit{text-align:center;font-size:8pt;font-weight:bold;white-space:normal;padding-top:0.4cm}.emit b{display:block;font-size:12pt;margin-bottom:0.2cm}
.id{text-align:center;white-space:normal;font-size:8pt}.id span,.id>b{display:block;margin:0;font-size:8pt;line-height:1.05}.id>b{font-size:10pt}.id .danfe{font-size:13pt;margin:0}.id .tp{font-size:11pt;border:0.5pt solid #000;padding:0 0.12cm}
.rec{font-size:7pt;white-space:normal;padding-top:0.1cm}.nf{font-size:11pt;padding-top:0.1cm}.fr{font-size:8pt}.cpl{font-size:6pt;white-space:normal;overflow-wrap:anywhere}
hr{position:absolute;left:0.25cm;width:20.54cm;top:2.3cm;margin:0;border:0;border-top:0.5pt dashed #000}
.prod{padding:0;white-space:normal}table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:6pt}th{font-size:5pt;border:0.5pt solid #000;padding:0}
td{border-left:0.5pt solid #000;border-bottom:0.5pt dotted #000;padding:0 1px;vertical-align:top;overflow-wrap:anywhere}
</style><body>`);
  win.document.close();

  // distribui os itens pelas folhas conforme a altura real de cada linha
  const body = win.document.body;
  const FIRST = 7.62, NEXT = 20.8, CM = 96 / 2.54;
  const sheets: string[][] = [[]];
  body.innerHTML = `<div class="folha">${products(17.45, 25)}</div>`;
  const tbody = body.querySelector("tbody")!;
  let used = body.querySelector("thead")!.getBoundingClientRect().height;
  for (const row of rows) {
    tbody.innerHTML = row;
    const h = tbody.getBoundingClientRect().height;
    const limit = (sheets.length === 1 ? FIRST : NEXT) * CM - 4;
    if (used + h > limit && sheets[sheets.length - 1].length) {
      sheets.push([]);
      used = body.querySelector("thead")!.getBoundingClientRect().height;
    }
    sheets[sheets.length - 1].push(row);
    used += h;
  }
  body.innerHTML = sheets.map((list, i) => `<div class="folha">${header(i + 1, sheets.length)}${i === 0 ? first + products(17.45, FIRST) : products(8.16, NEXT)}</div>`).join("");
  body.querySelectorAll(".folha").forEach((f, i) => (f.querySelector("tbody")!.innerHTML = sheets[i].join("")));
  setTimeout(() => win.print(), 500);
}
