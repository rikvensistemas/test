import React, { useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { errorMessage } from "../../utils/errors";

const FIELDS = [["from", "Do número"], ["to", "Até o número"], ["reason", "Motivo (mínimo 15 letras)"]] as const;

/** Inutiliza números de NF-e ou NFC-e que foram pulados e nunca serão usados. */
export function VoidNumbers({ panel, model }: { panel: string; model: 55 | 65 }) {
  const [form, setForm] = useState({ from: "", to: "", reason: "" });
  const [official, setOfficial] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function send() {
    setBusy(true);
    setMsg("");
    try {
      const call = httpsCallable<object, { message: string }>(getFunctions(undefined, "southamerica-east1"), "inutilizarNumeros");
      const { data } = await call({ panel, model, official, from: Number(form.from), to: Number(form.to), reason: form.reason });
      setMsg(data.message);
    } catch (e) {
      setMsg(errorMessage(e) || "Não foi possível enviar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="text-sm">
      <summary className="cursor-pointer underline">Inutilizar numeração de {model === 55 ? "NF-e" : "NFC-e"}</summary>
      <div className="mt-2 space-y-2">
        <p className="text-mist-500">Só para números pulados que nunca viraram nota. Não dá para desfazer.</p>
        {FIELDS.map(([k, label]) => (
          <input key={k} aria-label={label} placeholder={label} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
        ))}
        <label className="flex items-center gap-2">
          <input type="checkbox" className="!w-auto" checked={official} onChange={(e) => setOfficial(e.target.checked)} />
          Vale de verdade (numeração oficial)
        </label>
        <button type="button" className="btn-primary" disabled={busy} onClick={send}>{busy ? "Enviando..." : "Inutilizar"}</button>
        <p role="status">{msg}</p>
      </div>
    </details>
  );
}
