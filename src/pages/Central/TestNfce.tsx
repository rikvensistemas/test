import React, { useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { errorMessage } from "../../utils/errors";

const FIELDS = [["name", "Nome do produto"], ["ncm", "NCM do produto"], ["cfop", "CFOP"], ["csosn", "CSOSN: MEI e Simples (102, ou 500 se for substituição)"], ["icmsCst", "CST do ICMS: Presumido e Real (00, ou 60 se for substituição)"], ["pIcms", "Alíquota ICMS (%): Presumido e Real"], ["pIcmsDest", "ICMS interno do destino (%): consumidor de outro estado"], ["pFcp", "Fundo de pobreza do destino (%), se houver"], ["pPis", "Alíquota PIS (%): Presumido e Real"], ["pCofins", "Alíquota Cofins (%): Presumido e Real"], ["quantity", "Quantidade"], ["price", "Preço de cada um"], ["ibsCst", "CST do IBS/CBS (000, 200, 400 ou 410)"], ["pRed", "Redução da alíquota (%), só no CST 200"], ["ibsClass", "Classificação IBS/CBS"], ["pIbsUf", "Alíquota IBS estadual (%)"], ["pIbsMun", "Alíquota IBS municipal (%)"], ["pCbs", "Alíquota CBS (%)"], ["pIs", "Imposto Seletivo (%), só fabricante ou importador"], ["isCst", "CST do Imposto Seletivo"], ["isClass", "Classificação do Imposto Seletivo"]] as const;

const EMPTY = { name: "", ncm: "", cfop: "", csosn: "", quantity: "1", price: "", ibsCst: "", ibsClass: "", pIbsUf: "", pIbsMun: "", pCbs: "", pIcms: "", pPis: "", pCofins: "", icmsCst: "", pIcmsDest: "", pFcp: "", pRed: "", pIs: "", isCst: "", isClass: "" };

const DEST = [["name", "Nome do comprador"], ["doc", "CPF ou CNPJ do comprador"], ["ie", "Inscrição estadual do comprador (se tiver)"], ["street", "Rua"], ["number", "Número"], ["district", "Bairro"], ["city", "Cidade"], ["uf", "UF (em branco se for do mesmo estado)"], ["ibge", "Código IBGE da cidade"], ["cep", "CEP"]] as const;

export function TestNfce({ panel, model = 65, orderId, initialItems, initialDest }: { panel: string; model?: 55 | 65; orderId?: string; initialItems?: { name: string; quantity: string; price: string }[]; initialDest?: Record<string, string> }) {
  const label = model === 55 ? "NF-e" : "NFC-e";
  const [dest, setDest] = useState<Record<string, string>>(initialDest ?? {});
  const [sale, setSale] = useState(EMPTY);
  const [items, setItems] = useState<(typeof EMPTY)[]>((initialItems ?? []).map((i) => ({ ...EMPTY, ...i })));
  const [payment, setPayment] = useState("01");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState("");

  const [refKey, setRefKey] = useState("");
  const [offline, setOffline] = useState(false);
  const [why, setWhy] = useState("");
  const [other, setOther] = useState(false);
  const [armed, setArmed] = useState(false);

  async function send(official: boolean) {
    if (official && !armed) return setArmed(true);
    setArmed(false);
    setBusy(true);
    setOut("");
    try {
      const call = httpsCallable<object, { ok: boolean; message: string }>(getFunctions(undefined, "southamerica-east1"), "emitirNfceTeste");
      const { data } = await call({ panel, official, sale: { model, contingency: offline, reason: why, otherSale: other, refKey: refKey.replace(/\s/g, ""), orderId: refKey ? undefined : orderId, dest, payment, items: sale.name ? [...items, sale] : items } });
      setOut(`${data.ok ? `${label} ${official ? "emitida" : "de teste aceita"}` : "A SEFAZ recusou"}: ${data.message}`);
    } catch (e) {
      setOut(errorMessage(e) || "Não foi possível enviar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">{label}</p>
      {model === 55 && (
        <div>
          <label htmlFor="d-ref">É devolução? Cole a chave da nota da venda (44 números)</label>
          <input id="d-ref" value={refKey} onChange={(e) => setRefKey(e.target.value)} />
          {refKey && <p className="text-xs text-mist-500">Informe o comprador que está devolvendo, só os itens devolvidos e o CFOP de entrada dado pelo contador.</p>}
        </div>
      )}
      {model === 55 && DEST.map(([k, text]) => (
        <div key={k}>
          <label htmlFor={`d-${k}`}>{text}</label>
          <input id={`d-${k}`} value={dest[k] ?? ""} onChange={(e) => setDest({ ...dest, [k]: e.target.value })} />
        </div>
      ))}
      {FIELDS.map(([k, label]) => (
        <div key={k}>
          <label htmlFor={`n${model}-${k}`}>{label}</label>
          <input id={`n${model}-${k}`} inputMode={k === "name" ? "text" : "decimal"} value={sale[k]} onChange={(e) => setSale({ ...sale, [k]: k === "name" ? e.target.value : e.target.value.replace(",", ".") })} />
        </div>
      ))}
      <button type="button" className="text-sm underline" disabled={!sale.name} onClick={() => (setItems([...items, sale]), setSale(EMPTY))}>Adicionar outro produto</button>
      {items.map((i, n) => (
        <p key={n} className="text-sm">
          {i.quantity} × {i.name}, {i.price} cada{" "}
          {!i.ncm && <span className="text-danger">falta completar </span>}
          <button type="button" className="mr-2 underline" onClick={() => (setItems([...items.filter((_, x) => x !== n), ...(sale.name ? [sale] : [])]), setSale(i))}>Completar</button>
          <button type="button" className="underline" onClick={() => setItems(items.filter((_, x) => x !== n))}>Remover</button>
        </p>
      ))}
      {(
        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" className="!w-auto" checked={offline} onChange={(e) => (setOffline(e.target.checked), setOther(false))} />{model === 55 ? "Contingência (SEFAZ do estado fora do ar: envia pelo servidor reserva)" : "Contingência (SEFAZ ou internet fora do ar)"}</label>
          {offline && (<>
            <input aria-label="Motivo da contingência" placeholder="Motivo (mínimo 15 letras)" value={why} onChange={(e) => setWhy(e.target.value)} />
            <label className="flex items-center gap-2"><input type="checkbox" className="!w-auto" checked={other} onChange={(e) => setOther(e.target.checked)} />Há nota sem resposta, e esta é OUTRA venda</label>
          </>)}
        </div>
      )}
      <select aria-label="Forma de pagamento" value={payment} onChange={(e) => setPayment(e.target.value)}>
        <option value="01">Dinheiro</option>
        <option value="17">Pix</option>
        <option value="03">Cartão de crédito</option>
        <option value="04">Cartão de débito</option>
      </select>
      <button type="button" className="btn-primary" disabled={busy} onClick={() => send(false)}>{busy ? "Enviando..." : `Emitir ${label} de teste`}</button>
      <button type="button" className="ml-3 text-sm underline" disabled={busy} onClick={() => send(true)}>{armed ? "Confirmar: esta nota vale de verdade" : `Emitir ${label} oficial`}</button>
      <p role="status" className="text-sm">{out}</p>
    </div>
  );
}
