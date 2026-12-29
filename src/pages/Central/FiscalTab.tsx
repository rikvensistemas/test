import React, { useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../../firebase/firebaseConfig";
import { getFunctions, httpsCallable } from "firebase/functions";
import { PanelRow } from "../../services/CentralService";
import { TAX_RULES_DATE, taxRules } from "../../utils/taxRules";
import { IssuedNotes } from "./IssuedNotes";
import { VoidNumbers } from "./VoidNumbers";
import { TechResponsible } from "./TechResponsible";
import { CaixaCode } from "./CaixaCode";
import { TestNfce } from "./TestNfce";
import { TestEmission } from "./TestEmission";
import { CITY_PORTALS } from "../../utils/cityNfse";
import { errorMessage } from "../../utils/errors";

/** Cadastro fiscal do painel, em tenants/{código}/fiscal/cadastro (administrador do painel e dono da plataforma). */
const fiscalDoc = (panel: string) => doc(db, "tenants", panel, "fiscal", "cadastro");
const load = async (panel: string): Promise<Fiscal | null> => {
  const snap = await getDoc(fiscalDoc(panel));
  return snap.exists() ? { ...EMPTY, ...snap.data() } : null;
};
const EMPTY = {
  regime: "", cnpj: "", legalName: "", cep: "", city: "", uf: "", ibge: "", cityRegistration: "", stateRegistration: "",
  nbs: "", indOp: "", ncm: "", ibsCst: "", ibsClass: "", channel: "nacional", phone: "", street: "", streetNumber: "", district: "", spCode: "", spRate: "", spSeries: "", ssaItem: "", ssaCnae: "", ssaRate: "", ssaSeries: "", rents: false, services: false, nfe: false, nfce: false, dpsSeries: "", dpsNext: "", nfeSeries: "", nfeNext: "", nfceSeries: "", nfceNext: "", serviceCode: "", certExpires: "", accountant: "", notes: "",
};
type Fiscal = typeof EMPTY;
type TextKey = { [K in keyof Fiscal]: Fiscal[K] extends string ? K : never }[keyof Fiscal];

const TIPS: Record<string, string> = {
  "": "Se não souber o regime, siga em frente e pergunte ao contador antes de emitir.",
  mei: "MEI: as regras de quando a nota é obrigatória e do IBS/CBS são próprias. Confirme o seu caso antes de começar.",
  simples: "Simples Nacional: confirme com o contador os códigos de cada item e a data em que os campos de IBS e CBS passam a valer para você.",
  presumido: "Lucro Presumido: os impostos vão detalhados na nota. Preencha junto com o contador.",
  real: "Lucro Real: os impostos vão detalhados na nota. Preencha junto com o contador.",
};

function pending(f: Fiscal): string[] {
  const list: [boolean, string][] = [
    [!f.regime, "regime da empresa"],
    [!/^[A-Z0-9]{12}\d{2}$/.test(f.cnpj.replace(/[.\/-]/g, "").toUpperCase()), "CNPJ com 14 caracteres"],
    [!f.legalName, "razão social"],
    [!f.ibge, "cidade (busque pelo CEP)"],
    [!f.rents && !f.services && !f.nfe && !f.nfce, "tipo de nota"],
    [f.services && !f.cityRegistration, "inscrição municipal (confirme se a cidade exige)"],
    [f.services && !f.serviceCode, "código do serviço"],
    [(f.nfe || f.nfce) && !f.stateRegistration, "inscrição estadual"],
    [(f.rents || f.services) && (!f.dpsSeries || !f.dpsNext), "série e próximo número da NFS-e"],
    [f.nfe && (!f.nfeSeries || !f.nfeNext), "série e próximo número da NF-e"],
    [f.nfce && (!f.nfceSeries || !f.nfceNext), "série e próximo número da NFC-e"],
    [!f.certExpires, "certificado digital A1"],
  ];
  return list.filter(([missing]) => missing).map(([, label]) => label);
}

function routes(f: Fiscal): string[] {
  const out: string[] = [];
  if (f.rents) out.push("Aluguel: NFS-e pelo Emissor Nacional.");
  if (f.services)
    out.push(
      f.regime === "mei" || f.regime === "simples"
        ? "Serviço: NFS-e pelo Emissor Nacional (no Simples, confirme com o contador o convênio da cidade e como o ISS é pago)."
        : CITY_PORTALS[f.ibge] ?? "Serviço: depende da cidade (Emissor Nacional ou sistema da prefeitura)."
    );
  if (f.nfe || f.nfce) out.push(`Venda: NF-e ou NFC-e pela Secretaria da Fazenda ${f.uf ? `(${f.uf})` : "do estado"}.`);
  return out;
}

export function FiscalTab({ rows }: { rows: PanelRow[] }) {
  const [id, setId] = useState("");
  return (
    <div className="space-y-4">
      <div className="card p-5">
        <label htmlFor="f-panel">Painel</label>
        <select id="f-panel" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Escolha um painel</option>
          {rows.map((r) => <option key={r.id} value={r.id}>{r.panelName}</option>)}
        </select>
      </div>
      <TechResponsible />
      {id && <FiscalForm key={id} panel={id} />}
    </div>
  );
}

export function FiscalForm({ panel }: { panel: string }) {
  const [form, setForm] = useState<Fiscal>(EMPTY);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getDoc(doc(db, "fiscalRules", "atual"))
      .then((s) => setNotice(String(s.data()?.notice ?? "")))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    load(panel)
      .then((f) => (setForm(f ?? EMPTY), setReady(true)))
      .catch((e) => setMsg(`Não foi possível carregar. Recarregue a página. ${errorMessage(e) || ""}`));
  }, [panel]);

  const set = (patch: Partial<Fiscal>) => (setForm((f) => ({ ...f, ...patch })), setMsg(""));

  async function findCep() {
    const cep = form.cep.replace(/\D/g, "");
    if (cep.length !== 8) return setMsg("O CEP precisa ter 8 números.");
    try {
      const d = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
      if (d.erro) return setMsg("CEP não encontrado.");
      set({ city: d.localidade, uf: d.uf, ibge: d.ibge });
    } catch {
      setMsg("A busca de CEP falhou. Tente de novo.");
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await setDoc(fiscalDoc(panel), { ...form, updatedAt: serverTimestamp() }, { merge: true });
      setMsg("Cadastro salvo.");
    } catch (err) {
      setMsg(`Não foi possível salvar. ${errorMessage(err) || ""}`);
    } finally {
      setBusy(false);
    }
  }

  const [password, setPassword] = useState("");
  const [file, setFile] = useState<File | null>(null);

  async function sendCert() {
    if (!file || !password) return setMsg("Escolha o arquivo e digite a senha.");
    setBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const call = httpsCallable<object, { expires: string }>(getFunctions(undefined, "southamerica-east1"), "salvarCertificado");
      const { data } = await call({ panel, file: btoa(String.fromCharCode(...bytes)), password });
      set({ certExpires: data.expires });
      setPassword("");
      setMsg("Certificado guardado.");
    } catch (err) {
      setMsg(errorMessage(err) || "Não foi possível enviar o certificado.");
    } finally {
      setBusy(false);
    }
  }

  const field = (key: TextKey, label: string, help?: string, type = "text") => (
    <div>
      <label htmlFor={`f-${key}`}>{label}</label>
      <input id={`f-${key}`} type={type} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
      {help && <p className="mt-1 text-xs text-mist-500">{help}</p>}
    </div>
  );

  if (!ready) return <div className="card p-5 text-sm" role="status">{msg || "Carregando cadastro..."}</div>;

  const missing = pending(form);
  const expired = form.certExpires && new Date(`${form.certExpires}T23:59:59`) < new Date();

  return (
        <form onSubmit={save} className="card space-y-5 p-5">
          {notice && <p role="status" className="text-sm font-semibold">{notice}</p>}

          <p className="text-sm text-mist-500" role="status">Passo {step + 1} de 3: {["sobre a empresa", "dados do cadastro", "notas e certificado"][step]}</p>
          {step === 0 && (<>
            <div>
              <label htmlFor="f-regime">Regime da empresa</label>
              <select id="f-regime" value={form.regime} onChange={(e) => set({ regime: e.target.value })}>
                <option value="">Não sei ainda</option>
                <option value="mei">MEI</option>
                <option value="simples">Simples Nacional</option>
                <option value="presumido">Lucro Presumido</option>
                <option value="real">Lucro Real</option>
              </select>
              <p className="mt-1 text-xs text-mist-500">É a forma como a empresa paga impostos. O contador sabe.</p>
            </div>
          {TIPS[form.regime] && <p className="text-sm">{TIPS[form.regime]}</p>}
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">Quais notas a empresa precisa emitir?</legend>
            {([["rents", "NFS-e de aluguel (roupas, equipamentos)"], ["services", "NFS-e de serviço (consulta, corte, conserto)"], ["nfe", "NF-e: venda de produto, em geral para empresa ou com entrega"], ["nfce", "NFC-e: venda no balcão para consumidor"]] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2">
                <input type="checkbox" className="!w-auto" checked={form[k]} onChange={(e) => set({ [k]: e.target.checked })} />
                {label}
              </label>
            ))}
          </fieldset>
          </>)}
          {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {field("cnpj", "CNPJ", "Pode ter letras nos CNPJs novos.")}
            {field("legalName", "Razão social", "O nome oficial que aparece no cartão CNPJ.")}
            <div>
              {field("cep", "CEP da empresa", form.ibge ? `${form.city}/${form.uf}, código IBGE ${form.ibge}` : "Preenche a cidade sozinho.")}
              <button type="button" className="mt-1 text-sm underline" onClick={findCep}>Buscar cidade</button>
            </div>
          </div>

          )}
          {step === 2 && (<>
          <div className="grid gap-4 sm:grid-cols-2">
            {(form.rents || form.services) && (
              <div>
                <label htmlFor="f-channel">Por onde emitir a NFS-e</label>
                <select id="f-channel" value={form.channel} onChange={(e) => set({ channel: e.target.value })}>
                  <option value="nacional">Emissor Nacional</option>
                  <option value="prefeitura">Sistema da prefeitura (ainda não disponível)</option>
                </select>
                <p className="mt-1 text-xs text-mist-500">Na dúvida, confirme com o contador. Aluguel vai pelo Emissor Nacional.</p>
              </div>
            )}
            {(form.nfe || form.nfce) && <p className="text-sm">NF-e e NFC-e vão pela Secretaria da Fazenda do estado. Disponível para empresas de qualquer estado no MEI, Simples, Lucro Presumido ou Real. A oficial libera depois de um teste aceito.</p>}
            {form.services && field("cityRegistration", "Inscrição municipal", "Número da empresa na prefeitura.")}
            {form.services && field("serviceCode", "Código do serviço", "Não chute: peça o código de tributação nacional ao contador.")}
            {(form.nfe || form.nfce) && field("stateRegistration", "Inscrição estadual", "Número da empresa no estado.")}
            {(form.rents || form.services) && field("dpsSeries", "Série da NFS-e", "Pergunte ao contador.")}
            {(form.rents || form.services) && field("dpsNext", "Próximo número da NFS-e", undefined, "number")}
            {(form.rents || form.services) && field("nbs", "Código NBS", "9 números. Peça ao contador.")}
            {(form.rents || form.services) && form.regime !== "mei" && (<>
              {field("indOp", "Indicador da operação (IBS/CBS)", "6 números, do contador.")}
              {field("ibsCst", "CST do IBS/CBS", "3 números, do contador.")}
              {field("ibsClass", "Classificação tributária", "6 números, do contador.")}
              {form.rents && field("ncm", "NCM do item alugado", "8 números, do contador.")}
            </>)}
            {(form.nfe || form.nfce) && (<>
              {field("street", "Rua da empresa")}
              {field("streetNumber", "Número")}
              {field("district", "Bairro")}
              {field("phone", "Telefone da empresa", "Com DDD. Aparece no DANFE.")}
            </>)}
            {form.services && form.ibge === "3550308" && ["presumido", "real"].includes(form.regime) && (<>
              {field("spCode", "Código de serviço de São Paulo", "Peça ao contador.")}
              {field("spRate", "Alíquota do ISS (%)", "Do contador.")}
              {field("spSeries", "Série do RPS", "Se não souber, deixe em branco.")}
            </>)}
            {form.services && form.ibge === "2927408" && ["presumido", "real"].includes(form.regime) && (<>
              {field("ssaItem", "Item da lista de serviços (Salvador)", "Só números. Peça ao contador.")}
              {field("ssaCnae", "CNAE", "7 números.")}
              {field("ssaRate", "Alíquota do ISS (%)", "Do contador.")}
              {field("ssaSeries", "Série do RPS", "Se não souber, deixe em branco.")}
            </>)}
            {form.nfe && field("nfeSeries", "Série da NF-e", "Pergunte ao contador.")}
            {form.nfe && field("nfeNext", "Próximo número da NF-e", undefined, "number")}
            {form.nfce && field("nfceSeries", "Série da NFC-e", "Pergunte ao contador.")}
            {form.nfce && field("nfceNext", "Próximo número da NFC-e", undefined, "number")}
            <div className="space-y-2">
              <label htmlFor="f-cert">Certificado digital A1 (.pfx ou .p12)</label>
              <input id="f-cert" type="file" accept=".pfx,.p12" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <input type="password" aria-label="Senha do certificado" placeholder="Senha do certificado" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" className="text-sm underline" disabled={busy} onClick={sendCert}>Enviar certificado</button>
              <p className="text-xs text-mist-500">{form.certExpires ? `Válido até ${form.certExpires.split("-").reverse().join("/")}.` : "Salve o CNPJ antes de enviar."}</p>
            </div>
            {field("accountant", "Contador (nome e telefone)")}
            {field("notes", "Observações")}
          </div>

          {expired && <p className="text-sm text-danger" role="alert">O certificado digital venceu. A empresa precisa renovar.</p>}
          <div className="text-sm">
            <p className="font-semibold">{missing.length ? "Ainda falta:" : "Cadastro básico completo. Peça ao contador para conferir."}</p>
            <ul className="list-disc pl-5">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
            {routes(form).map((r) => <p key={r} className="mt-1 text-mist-500">{r}</p>)}
            {taxRules(form.regime, form.rents || form.services, form.nfe || form.nfce).map((r) => <p key={r} className="mt-1">{r}</p>)}
            <p className="mt-1 text-xs text-mist-500">Regras conferidas em {TAX_RULES_DATE}. Confirme o seu caso com o contador.</p>
          </div>

          {(form.rents || form.services) && <TestEmission panel={panel} rents={form.rents} services={form.services} onNumber={(dpsNext) => set({ dpsNext })} />}
          {form.nfce && <TestNfce panel={panel} />}
          {form.nfe && <TestNfce panel={panel} model={55} />}
          {form.nfce && <VoidNumbers panel={panel} model={65} />}
          {form.nfe && <VoidNumbers panel={panel} model={55} />}
          {form.nfce && <CaixaCode panel={panel} />}
          <IssuedNotes panel={panel} />
          </>)}
          <div className="flex gap-3">
            {step > 0 && <button type="button" className="text-sm underline" onClick={() => setStep(step - 1)}>Voltar</button>}
            {step < 2 && <button type="button" className="text-sm underline" onClick={() => setStep(step + 1)}>Continuar</button>}
          </div>
          <button className="btn-primary" disabled={busy}>{busy ? "Salvando..." : "Salvar cadastro"}</button>
          {msg && <p className="text-sm" role="status">{msg}</p>}
        </form>
  );
}
