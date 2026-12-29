// Caixa sem internet: emite NFC-e em contingência neste computador e transmite depois.
import fs from "node:fs";
import http from "node:http";
import readline from "node:readline";
import QRCode from "qrcode";
import { buildNfce, buildNfceCancel, signNfce, send, NS, endpoint, ufOfKey } from "../functions/nfce.js";
import { pem } from "../functions/nfse.js";
import { nfeProc } from "../functions/proc.js";

const here = (p) => new URL(p, import.meta.url);
const config = JSON.parse(fs.readFileSync(here("config.json"), "utf8"));
for (const dir of ["pendentes", "enviadas"]) fs.mkdirSync(here(dir), { recursive: true });
const official = config.oficial === true;
const list = (dir) => fs.readdirSync(here(dir)).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(here(`${dir}/${f}`), "utf8")));
const save = (dir, n) => fs.writeFileSync(here(`${dir}/${n.key}.json`), JSON.stringify(n));
if (official && !list("enviadas").some((n) => !n.official)) throw new Error("Antes do modo oficial, transmita uma nota de teste que a SEFAZ aceite.");

async function password() {
  if (process.env.CAIXA_SENHA) return process.env.CAIXA_SENHA;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const answer = new Promise((ok) => rl.question("Senha do certificado: ", ok));
  rl._writeToOutput = () => {}; // não mostra a senha
  const value = await answer;
  rl.close();
  return value;
}
const tls = pem(fs.readFileSync(here(config.certificado)), await password());

async function emit(sale) {
  // o número é gravado antes da nota, para nunca repetir
  const file = here(`numero-${official ? "oficial" : "teste"}.txt`);
  const number = fs.existsSync(file) ? Number(fs.readFileSync(file, "utf8")) + 1 : 1;
  const built = buildNfce({ ...config.empresa, respTec: config.responsavel }, { ...sale, model: 65, contingency: true }, number, new Date(), official, tls.key);
  fs.writeFileSync(file, String(number));
  const note = { key: built.key, number, official, xml: signNfce(built.xml, tls.key, tls.cert), print: built.print };
  save("pendentes", note);
  return note;
}

async function transmit() {
  const out = [];
  for (const n of list("pendentes")) {
    const soap = `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="${NS}/wsdl/NFeAutorizacao4"><enviNFe xmlns="${NS}" versao="4.00"><idLote>${n.number}</idLote><indSinc>1</indSinc>${n.xml}</enviNFe></nfeDadosMsg></soap12:Body></soap12:Envelope>`;
    let text;
    try {
      text = await send(endpoint(ufOfKey(n.key), 65, n.official).aut, soap, tls);
    } catch (e) {
      out.push(`Nota ${n.number}: sem conexão com a SEFAZ (${e.message}). Continua pendente.`);
      continue;
    }
    let part = text.match(/<infProt[\s\S]*?<\/infProt>/)?.[0] || text;
    // 204: a SEFAZ já tinha recebido; consulta para pegar o protocolo
    if (part.includes("<cStat>204<")) {
      try {
        text = await send(endpoint(ufOfKey(n.key), 65, n.official).cons, envelope("NFeConsultaProtocolo4", `<consSitNFe xmlns="${NS}" versao="4.00"><tpAmb>${n.official ? 1 : 2}</tpAmb><xServ>CONSULTAR</xServ><chNFe>${n.key}</chNFe></consSitNFe>`), tls);
        part = text.match(/<infProt[\s\S]*?<\/infProt>/)?.[0] || text;
      } catch {
        out.push(`Nota ${n.number}: já recebida, mas a consulta falhou. Tente de novo.`);
        continue;
      }
    }
    const status = part.match(/<cStat>(\d+)</)?.[1] || "";
    if (status === "100") {
      fs.writeFileSync(here(`enviadas/${n.key}.xml`), nfeProc(n.xml, text));
      save("enviadas", { ...n, protocol: part.match(/<nProt>(\d+)</)?.[1] || "" });
      fs.rmSync(here(`pendentes/${n.key}.json`));
      out.push(`Nota ${n.number}: autorizada.`);
    } else out.push(`Nota ${n.number}: ${status} ${part.match(/<xMotivo>([^<]*)</)?.[1] || "resposta sem detalhe"}. Continua pendente; fale com o contador.`);
  }
  return out.join("\n") || "Nada pendente.";
}

const envelope = (service, body) => `<?xml version="1.0" encoding="utf-8"?><soap12:Envelope xmlns:soap12="http://www.w3.org/2003/05/soap-envelope"><soap12:Body><nfeDadosMsg xmlns="${NS}/wsdl/${service}">${body}</nfeDadosMsg></soap12:Body></soap12:Envelope>`;

async function cancel({ key, reason }) {
  const n = list("enviadas").find((x) => x.key === key);
  if (!n || n.cancelled) throw new Error("Só dá para cancelar uma nota autorizada e ainda não cancelada.");
  const signed = signNfce(buildNfceCancel(n.key, n.protocol, config.empresa.cnpj.replace(/\D/g, ""), reason, new Date(), n.official), tls.key, tls.cert, "infEvento", "infEvento");
  const text = await send(endpoint(ufOfKey(n.key), 65, n.official).ev, envelope("NFeRecepcaoEvento4", signed), tls);
  const part = text.match(/<infEvento[\s\S]*?<\/infEvento>/)?.[0] || text;
  const status = part.match(/<cStat>(\d+)</)?.[1] || "";
  if (!["135", "136"].includes(status)) return `${status} ${part.match(/<xMotivo>([^<]*)</)?.[1] || "resposta sem detalhe"}`;
  fs.writeFileSync(here(`enviadas/cancelamento-${n.key}.xml`), signed + text);
  save("enviadas", { ...n, cancelled: true });
  return `Nota ${n.number} cancelada.`;
}

// manda para o sistema as notas autorizadas e os cancelamentos ainda não enviados
async function sync() {
  const s = config.sincronizar;
  if (!s?.url || !s?.token) return "";
  const pending = list("enviadas").filter((n) => n.synced !== (n.cancelled ? "cancelada" : "autorizada")).slice(0, 100);
  if (!pending.length) return "Sistema em dia.";
  try {
    const notes = pending.map((n) => ({ key: n.key, cancelled: n.cancelled === true, xml: fs.readFileSync(here(`enviadas/${n.key}.xml`), "utf8") }));
    const r = await (await fetch(s.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ panel: s.painel, token: s.token, notes }), signal: AbortSignal.timeout(30000) })).json();
    if (r.error) return `Sincronização: ${r.error}`;
    for (const n of pending) if (r.done.includes(n.key)) save("enviadas", { ...n, synced: n.cancelled ? "cancelada" : "autorizada" });
    return `${r.done.length} nota(s) enviada(s) ao sistema.${r.failed.length ? ` Falharam: ${r.failed.join("; ")}` : ""}`;
  } catch {
    return "Não foi possível falar com o sistema. Tente sincronizar depois.";
  }
}

const esc = (v) => String(v).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
async function cupom({ print: p }) {
  const via = `<p><b>${esc(p.name)}</b><br>CNPJ ${p.cnpj} IE ${p.ie}<br>${esc(p.address)}</p><p>Documento Auxiliar da NFC-e</p><p><b>EMITIDA EM CONTINGÊNCIA<br>Pendente de autorização</b></p>${p.test ? "<p><b>HOMOLOGAÇÃO - SEM VALOR FISCAL</b></p>" : ""}<hr>${p.items.map((i) => `<p>${esc(i.name)}<br>${i.qty} x ${i.unit} = ${i.total}</p>`).join("")}<p><b>Total R$ ${p.total}</b></p><p>Consulte em ${p.url}<br>${p.key}</p><p>Nº ${p.number} Série ${p.serie}<br>${new Date(p.date).toLocaleString("pt-BR")}<br>CONSUMIDOR NÃO IDENTIFICADO</p><img src="${await QRCode.toDataURL(p.qr)}" width="200">`;
  return `<style>body{font:11px monospace;width:72mm;margin:auto;text-align:center}.via+.via{break-before:page}</style><div class="via">${via}<p>Via do consumidor</p></div><div class="via">${via}<p>Via do estabelecimento</p></div>`;
}

const page = fs.readFileSync(here("tela.html"));
const HOST = "127.0.0.1:8787";
let busy = false;
http.createServer((req, res) => {
  const reply = (code, data) => (res.writeHead(code, { "Content-Type": "application/json" }), res.end(JSON.stringify(data)));
  if (req.headers.host !== HOST) return reply(403, {});
  if (req.method === "GET" && req.url === "/notas") return reply(200, list("enviadas").map((n) => ({ key: n.key, number: n.number, official: n.official, cancelled: n.cancelled === true })));
  if (req.method === "GET") return res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }), res.end(page);
  // exigir JSON impede que outro site aberto no navegador mande pedidos ao caixa
  if (req.headers["content-type"] !== "application/json") return reply(415, {});
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", async () => {
    if (busy) return reply(409, { error: "Aguarde a operação anterior." });
    busy = true;
    try {
      if (req.url === "/emitir") reply(200, { cupom: await cupom(await emit(JSON.parse(body))) });
      else if (req.url === "/cancelar") reply(200, { message: await cancel(JSON.parse(body)) + "\n" + await sync() });
      else if (req.url === "/sincronizar") reply(200, { message: (await sync()) || "Sincronização não configurada no config.json." });
      else reply(200, { message: `${await transmit()}\n${await sync()}` });
    } catch (e) {
      reply(400, { error: e.message });
    } finally {
      busy = false;
    }
  });
}).listen(8787, "127.0.0.1", () => console.log(`Caixa em http://${HOST} (${official ? "OFICIAL" : "TESTE"})`));
