import React, { useEffect, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../../firebase/firebaseConfig";
import { errorMessage } from "../../utils/errors";

const FIELDS = [["cnpj", "CNPJ da sua empresa"], ["contact", "Nome do contato"], ["email", "E-mail"], ["phone", "Telefone com DDD"], ["csrtId", "Identificador do CSRT (se o estado exigir)"], ["csrt", "Código CSRT (se o estado exigir)"]] as const;
const ref = () => doc(db, "platformMeta", "_responsavel");

/** Dados de quem fez o sistema, enviados nas NF-e e NFC-e de todos os painéis. */
export function TechResponsible() {
  const [form, setForm] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    getDoc(ref())
      .then((s) => (setForm((s.data() as Record<string, string>) ?? {}), setReady(true)))
      .catch((e) => setMsg(errorMessage(e) || "Não foi possível carregar."));
  }, []);

  async function save() {
    try {
      await setDoc(ref(), form);
      setMsg("Dados salvos.");
    } catch (e) {
      setMsg(errorMessage(e) || "Não foi possível salvar.");
    }
  }

  return (
    <details className="card p-5">
      <summary className="cursor-pointer font-semibold">Responsável técnico (preencher quando for emitir)</summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-mist-500">Alguns estados exigem. Os quatro primeiros campos entram na nota quando todos estiverem preenchidos.</p>
        {FIELDS.map(([k, label]) => (
          <div key={k}>
            <label htmlFor={`rt-${k}`}>{label}</label>
            <input id={`rt-${k}`} type={k === "csrt" ? "password" : "text"} autoComplete="off" value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          </div>
        ))}
        <button type="button" className="btn-primary" disabled={!ready} onClick={save}>Salvar</button>
        <p role="status" className="text-sm">{msg}</p>
      </div>
    </details>
  );
}
