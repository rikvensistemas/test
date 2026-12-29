import React, { useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { errorMessage } from "../../utils/errors";

type Result = { ok: boolean; number: number; accessKey: string; errors: string[] };

export function TestEmission({ panel, rents, services, onNumber, initial, orderId }: { panel: string; rents: boolean; services: boolean; onNumber?: (next: string) => void; initial?: { name: string; doc: string; description: string; value: string }; orderId?: string }) {
  const [nota, setNota] = useState({ kind: rents ? "rent" : "service", name: "", doc: "", description: "", value: "", ...initial });
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const [out, setOut] = useState<string[]>([]);

  async function send(official: boolean) {
    if (official && !armed) return setArmed(true);
    setArmed(false);
    setBusy(true);
    setOut([]);
    try {
      const call = httpsCallable<object, Result>(getFunctions(undefined, "southamerica-east1"), "emitirNota");
      const { data } = await call({ panel, official, nota: { ...nota, orderId, value: Number(nota.value) } });
      if (official) onNumber?.(String(data.number + 1));
      setOut(data.ok ? [`${official ? "Nota emitida" : "Nota de teste aceita"}. Chave: ${data.accessKey}`] : ["O governo recusou. Mostre ao contador:", ...data.errors]);
    } catch (e) {
      setOut([errorMessage(e) || "Não foi possível enviar."]);
    } finally {
      setBusy(false);
    }
  }

  const input = (k: "name" | "doc" | "description" | "value", label: string, type = "text") => (
    <div>
      <label htmlFor={`t-${k}`}>{label}</label>
      <input id={`t-${k}`} type={type} value={nota[k]} onChange={(e) => setNota({ ...nota, [k]: e.target.value })} />
    </div>
  );

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold">Emitir nota</p>
      <p className="text-xs text-mist-500">Salve o cadastro e envie o certificado antes.</p>
      {rents && services && (
        <select aria-label="Tipo da nota" value={nota.kind} onChange={(e) => setNota({ ...nota, kind: e.target.value })}>
          <option value="rent">Aluguel</option>
          <option value="service">Serviço</option>
        </select>
      )}
      {input("name", "Nome do cliente")}
      {input("doc", "CPF ou CNPJ do cliente")}
      {input("description", "O que foi alugado ou feito")}
      {input("value", "Valor", "number")}
      <details>
        <summary className="cursor-pointer text-sm underline">Endereço do cliente (Salvador exige)</summary>
        {([["street", "Rua"], ["number", "Número"], ["district", "Bairro"], ["ibge", "Código IBGE da cidade"], ["uf", "UF"], ["cep", "CEP"]] as const).map(([k, label]) => (
          <input key={k} aria-label={label} placeholder={label} value={(nota as Record<string, string>)[k] ?? ""} onChange={(e) => setNota({ ...nota, [k]: e.target.value })} />
        ))}
      </details>
      <button type="button" className="btn-primary" disabled={busy} onClick={() => send(false)}>{busy ? "Enviando..." : "Emitir nota de teste"}</button>
      <button type="button" className="ml-3 text-sm underline" disabled={busy} onClick={() => send(true)}>{armed ? "Confirmar: esta nota vale de verdade" : "Emitir nota oficial"}</button>
      <div role="status" className="text-sm">{out.map((o) => <p key={o} className="break-all">{o}</p>)}</div>
    </div>
  );
}
