import React, { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../../firebase/firebaseConfig";
import { errorMessage } from "../../utils/errors";

type Rules = {
  off: string[]; notice: string; pisCofinsEnd: string; pIbsUf: string; pIbsMun: string; pCbs: string; ibsClass: string;
  urls: { from: string; to: string }[];
};
const EMPTY: Rules = { off: [], notice: "", pisCofinsEnd: "", pIbsUf: "", pIbsMun: "", pCbs: "", ibsClass: "", urls: [] };
const KINDS = [["service", "NFS-e (aluguel e serviço)"], ["nfce", "NFC-e"], ["nfe", "NF-e"]];
const FIELDS = [["pIbsUf", "Alíquota padrão do IBS estadual (%)"], ["pIbsMun", "Alíquota padrão do IBS municipal (%)"], ["pCbs", "Alíquota padrão da CBS (%)"], ["ibsClass", "Classificação tributária padrão (6 números)"]] as const;
const ref = () => doc(db, "fiscalRules", "atual");

export function RulesTab() {
  const [form, setForm] = useState<Rules>(EMPTY);
  const [previous, setPrevious] = useState<Rules | null>(null);
  const [saved, setSaved] = useState<Rules>(EMPTY);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getDoc(ref())
      .then((s) => {
        const data = { ...EMPTY, ...(s.data() as Partial<Rules> | undefined) };
        setForm(data);
        setSaved(data);
        setPrevious((s.data()?.previous as Rules) ?? null);
        setReady(true);
      })
      .catch((e) => setMsg(errorMessage(e) || "Não foi possível carregar."));
  }, []);

  const set = (patch: Partial<Rules>) => (setForm((f) => ({ ...f, ...patch })), setMsg(""));
  const url = (i: number, patch: Partial<{ from: string; to: string }>) => set({ urls: form.urls.map((u, n) => (n === i ? { ...u, ...patch } : u)) });

  async function save() {
    if (form.urls.some((u) => !/^https:\/\/[^/@:]+\.gov\.br(\/|$)/.test(u.to))) return setMsg("O endereço novo precisa começar com https e ser de um site .gov.br.");
    try {
      const { off, notice, pisCofinsEnd, pIbsUf, pIbsMun, pCbs, ibsClass, urls } = form;
      const clean = { off, notice, pisCofinsEnd, pIbsUf, pIbsMun, pCbs, ibsClass, urls };
      await setDoc(ref(), { ...clean, previous: saved, updatedAt: serverTimestamp() });
      setPrevious(saved);
      setSaved(clean);
      setMsg("Regras salvas. Valem para todos os painéis.");
    } catch (e) {
      setMsg(errorMessage(e) || "Não foi possível salvar.");
    }
  }

  return (
    <div className="card space-y-4 p-5">
      <p className="text-sm text-mist-500">Campo vazio mantém o padrão do sistema. Altere só com a orientação de um contador.</p>
      <fieldset className="space-y-1">
        <legend className="text-sm font-semibold">Parar a emissão (emergência)</legend>
        {KINDS.map(([k, label]) => (
          <label key={k} className="flex items-center gap-2">
            <input type="checkbox" className="!w-auto" checked={form.off.includes(k)} onChange={(e) => set({ off: e.target.checked ? [...form.off, k] : form.off.filter((x) => x !== k) })} />
            Desligar {label}
          </label>
        ))}
      </fieldset>
      <div>
        <label htmlFor="r-notice">Aviso que os clientes veem na tela de nota fiscal</label>
        <textarea id="r-notice" value={form.notice} onChange={(e) => set({ notice: e.target.value })} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map(([k, label]) => (
          <div key={k}>
            <label htmlFor={`r-${k}`}>{label}</label>
            <input id={`r-${k}`} value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
          </div>
        ))}
        <div>
          <label htmlFor="r-pis">Data em que PIS e Cofins deixam de ir na nota</label>
          <input id="r-pis" type="date" value={form.pisCofinsEnd} onChange={(e) => set({ pisCofinsEnd: e.target.value })} />
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold">Endereços do governo que mudaram</p>
        {form.urls.map((u, i) => (
          <div key={i} className="flex flex-wrap gap-2">
            <input aria-label="Endereço antigo" placeholder="Endereço antigo" value={u.from} onChange={(e) => url(i, { from: e.target.value.trim() })} />
            <input aria-label="Endereço novo" placeholder="Endereço novo" value={u.to} onChange={(e) => url(i, { to: e.target.value.trim() })} />
            <button type="button" className="text-sm underline" onClick={() => set({ urls: form.urls.filter((_, n) => n !== i) })}>Remover</button>
          </div>
        ))}
        <button type="button" className="text-sm underline" onClick={() => set({ urls: [...form.urls, { from: "", to: "" }] })}>Adicionar endereço</button>
      </div>
      <div className="flex gap-3">
        <button type="button" className="btn-primary" disabled={!ready} onClick={save}>Salvar regras</button>
        {previous && <button type="button" className="text-sm underline" onClick={() => (setForm({ ...EMPTY, ...previous }), setMsg("Versão anterior carregada. Clique em Salvar para valer."))}>Voltar à versão anterior</button>}
      </div>
      <p role="status" className="text-sm">{msg}</p>
    </div>
  );
}
