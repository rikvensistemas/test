import React, { useState } from "react";

/** Dados para preencher a guia do DIFAL (GNRE) no portal oficial, lidos do XML autorizado. */
export function GnreHelp({ xml }: { xml: string }) {
  const [msg, setMsg] = useState("");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const tag = (name: string, from: string) => doc.getElementsByTagName(from)[0]?.getElementsByTagName(name)[0]?.textContent ?? "";
  const difal = Number(tag("vICMSUFDest", "ICMSTot"));
  const fund = Number(tag("vFCPUFDest", "ICMSTot"));
  if (!(difal > 0 || fund > 0)) return null;
  const money = (v: number) => v.toFixed(2).replace(".", ",");
  const lines = [
    `UF favorecida: ${tag("UF", "enderDest")}`,
    `CNPJ do emitente: ${tag("CNPJ", "emit")}`,
    `Chave da NF-e: ${tag("chNFe", "infProt")}`,
    ...(difal > 0 ? [`Receita 100102 (DIFAL por operação): R$ ${money(difal)}`] : []),
    ...(fund > 0 ? [`Receita 100129 (fundo de pobreza por operação): R$ ${money(fund)}`] : []),
  ];

  return (
    <details className="text-sm">
      <summary className="cursor-pointer underline">Guia do DIFAL (pagar antes de a mercadoria sair)</summary>
      <div className="mt-2 space-y-1">
        {lines.map((l) => <p key={l} className="break-all">{l}</p>)}
        <button type="button" className="mr-3 underline" onClick={() => navigator.clipboard.writeText(lines.join("\n")).then(() => setMsg("Dados copiados."), () => setMsg("Não foi possível copiar."))}>Copiar dados</button>
        <a className="underline" href="https://www.gnre.pe.gov.br" target="_blank" rel="noreferrer">Abrir o portal GNRE</a>
        <p className="text-mist-500">Confirme com o contador os códigos, o vencimento e se o estado usa guia própria.</p>
        <p role="status">{msg}</p>
      </div>
    </details>
  );
}
