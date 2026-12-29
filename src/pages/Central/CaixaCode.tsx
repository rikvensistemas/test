import React, { useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { errorMessage } from "../../utils/errors";

/** Gera o código que liga o caixa sem internet a este painel. */
export function CaixaCode({ panel }: { panel: string }) {
  const [out, setOut] = useState("");

  async function generate() {
    try {
      const call = httpsCallable<object, { token: string }>(getFunctions(undefined, "southamerica-east1"), "gerarCodigoCaixa");
      const { data } = await call({ panel });
      setOut(`Painel: ${panel} | Código: ${data.token}`);
    } catch (e) {
      setOut(errorMessage(e) || "Não foi possível gerar.");
    }
  }

  return (
    <div className="space-y-1 text-sm">
      <button type="button" className="underline" onClick={generate}>Gerar código do caixa sem internet</button>
      <p className="text-mist-500">Gerar um novo invalida o anterior. O código só aparece agora.</p>
      <p role="status" className="break-all">{out}</p>
    </div>
  );
}
