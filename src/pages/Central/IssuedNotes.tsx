import React, { useEffect, useState } from "react";
import { collection, onSnapshot } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "../../firebase/firebaseConfig";
import { Danfce, printDanfce } from "../../utils/danfce";
import { printDanfe } from "../../utils/danfe";
import { GnreHelp } from "./GnreHelp";
import { errorMessage } from "../../utils/errors";

type Note = { id: string; number: number; status: string; kind?: string; official: boolean; accessKey?: string; nfseXml?: string; print?: Danfce; procXml?: string; cancelXml?: string; ssa?: boolean; spNumber?: string; spCode?: string; nfceKey?: string; corrections?: { seq: number; xml: string }[] };

export function IssuedNotes({ panel }: { panel: string }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [open, setOpen] = useState("");
  const [code, setCode] = useState("1");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [fix, setFix] = useState({ id: "", text: "" });

  useEffect(
    () => onSnapshot(collection(db, "tenants", panel, "fiscalNotes"), (s) => setNotes(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Note, "id">) })).sort((a, b) => b.number - a.number)), () => setMsg("Não foi possível carregar as notas.")),
    [panel]
  );

  async function correct(noteId: string) {
    const text = fix.text.trim();
    setBusy(true);
    setMsg("");
    try {
      const call = httpsCallable<object, { ok: boolean; message: string }>(getFunctions(undefined, "southamerica-east1"), "cartaCorrecao");
      const { data } = await call({ panel, noteId, text });
      setMsg(data.message);
      if (data.ok) setFix({ id: "", text: "" });
    } catch (e) {
      setMsg(errorMessage(e) || "Não foi possível enviar.");
    } finally {
      setBusy(false);
    }
  }

  async function resolve(noteId: string) {
    setBusy(true);
    setMsg("");
    try {
      const call = httpsCallable<object, { message: string }>(getFunctions(undefined, "southamerica-east1"), "resolverNota");
      setMsg((await call({ panel, noteId })).data.message);
    } catch (e) {
      setMsg(errorMessage(e) || "Não foi possível consultar.");
    } finally {
      setBusy(false);
    }
  }

  async function consult(noteId: string) {
    setBusy(true);
    try {
      const call = httpsCallable<object, { message: string }>(getFunctions(undefined, "southamerica-east1"), "consultarPrefeitura");
      setMsg((await call({ panel, noteId })).data.message);
    } catch (e) {
      setMsg(errorMessage(e) || "Não foi possível consultar.");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    setMsg("");
    try {
      const call = httpsCallable<object, { ok: boolean; errors: string[] }>(getFunctions(undefined, "southamerica-east1"), notes.find((n) => n.id === open)?.kind?.startsWith("nf") ? "cancelarNfce" : "cancelarNota");
      const { data } = await call({ panel, noteId: open, code: Number(code), reason });
      setMsg(data.ok ? "Nota cancelada." : `O governo recusou o cancelamento: ${data.errors.join("; ")}`);
      if (data.ok) setOpen("");
    } catch (e) {
      setMsg(errorMessage(e) || "Não foi possível cancelar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 text-sm">
      <p className="font-semibold">Notas enviadas</p>
      {!notes.length && <p className="text-mist-500">Nenhuma nota ainda.</p>}
      {notes.map((n) => (
        <div key={n.id} className="space-y-2">
          <p className="break-all">
            Nº {n.number}, {n.official ? "oficial" : "teste"}, {n.status}{" "}
            {n.accessKey && (
              <a className="mr-3 underline" target="_blank" rel="noreferrer" href={`https://www.${n.official ? "" : "producaorestrita."}nfse.gov.br/ConsultaPublica/?tpc=1&chave=${n.accessKey}`}>Ver no site do governo</a>
            )}
            {n.nfceKey && ["aceita no teste", "emitida"].includes(n.status) && (
              <button type="button" className="mr-3 underline" onClick={() => navigator.clipboard.writeText(n.nfceKey!).then(() => setMsg("Chave copiada."), () => setMsg(`Chave: ${n.nfceKey}`))}>Copiar chave</button>
            )}
            {(n.kind === "nfce" || n.kind === "nfe") && ["sem resposta", "enviando", "contingência"].includes(n.status) && (
              <button type="button" className="mr-3 underline" disabled={busy} onClick={() => resolve(n.id)}>{n.status === "contingência" ? "Transmitir" : "Consultar na SEFAZ"}</button>
            )}
            {n.spNumber && <span className="mr-3">NFS-e {n.spNumber}, verificação {n.spCode}</span>}
            {n.ssa && n.status === "processando" && <button type="button" className="mr-3 underline" disabled={busy} onClick={() => consult(n.id)}>Consultar na prefeitura</button>}
            {n.print && n.status !== "cancelada" && (
              <button type="button" className="mr-3 underline" onClick={() => {
                const win = window.open("", "_blank", "width=380,height=640");
                if (!win) return setMsg("Libere as janelas pop-up para imprimir.");
                printDanfce(win, n.print!).catch(() => setMsg("Não foi possível montar o cupom."));
              }}>Imprimir cupom</button>
            )}
            {n.kind === "nfe" && n.procXml && n.status !== "cancelada" && (
              <button type="button" className="mr-3 underline" onClick={() => {
                const win = window.open("", "_blank");
                if (!win) return setMsg("Libere as janelas pop-up para imprimir.");
                try { printDanfe(win, n.procXml!); } catch { win.close(); setMsg("Não foi possível montar o DANFE."); }
              }}>Imprimir DANFE</button>
            )}
            {[["XML da nota", n.procXml, "nota"], ["XML do cancelamento", n.cancelXml, "cancelamento"]].map(([label, xml, file]) => xml && (
              <a key={file} className="mr-3 underline" download={`${file}-${n.id}.xml`} href={`data:application/xml;charset=utf-8,${encodeURIComponent(xml)}`}>{label}</a>
            ))}
            {n.nfseXml && (
              <a className="mr-3 underline" download={`nfse-${n.accessKey}.xml`} href={`data:application/xml;charset=utf-8,${encodeURIComponent(n.nfseXml)}`}>Baixar XML</a>
            )}
            {(n.accessKey || (n.spNumber && !n.ssa) || n.kind === "nfce" || n.kind === "nfe") && ["aceita no teste", "emitida"].includes(n.status) && (
              <button type="button" className="underline" onClick={() => (setOpen(n.id), setReason(""), setMsg(""))}>Cancelar</button>
            )}
          </p>
          {n.kind === "nfe" && ["aceita no teste", "emitida"].includes(n.status) && (
            <p>
              <button type="button" className="mr-3 underline" onClick={() => setFix({ id: n.id, text: "" })}>Carta de correção</button>
              {n.corrections?.map((c) => (
                <a key={c.seq} className="mr-3 underline" download={`correcao-${c.seq}-${n.id}.xml`} href={`data:application/xml;charset=utf-8,${encodeURIComponent(c.xml)}`}>XML da correção {c.seq}</a>
              ))}
            </p>
          )}
          {fix.id === n.id && (
            <div className="space-y-2">
              <p className="text-mist-500">Não corrige valor, imposto, comprador, destinatário nem data. Cada carta nova substitui a anterior: repita tudo o que precisa corrigir.</p>
              <textarea aria-label="Texto da correção" value={fix.text} onChange={(e) => setFix({ id: n.id, text: e.target.value })} />
              <button type="button" className="btn-primary" disabled={busy} onClick={() => correct(n.id)}>Enviar correção</button>
            </div>
          )}
          {n.kind === "nfe" && n.procXml && n.status === "emitida" && <GnreHelp xml={n.procXml} />}
          {open === n.id && (
            <div className="space-y-2">
              <select aria-label="Motivo do cancelamento" value={code} onChange={(e) => setCode(e.target.value)}>
                <option value="1">Erro na emissão</option>
                <option value="2">Serviço não prestado</option>
                <option value="9">Outro</option>
              </select>
              <input aria-label="Explicação" placeholder="Explique o motivo (mínimo 15 letras)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button type="button" className="btn-primary" disabled={busy} onClick={cancel}>{busy ? "Cancelando..." : "Confirmar cancelamento"}</button>
              <button type="button" className="ml-3 underline" onClick={() => setOpen("")}>Manter a nota</button>
            </div>
          )}
        </div>
      ))}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
