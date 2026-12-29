/** Regras de IBS/CBS conferidas em 23/12/2026. Mudam com frequência: revisar antes de usar em emissão. */
export const TAX_RULES_DATE = "23/12/2026";

export function taxRules(regime: string, service: boolean, goods: boolean): string[] {
  const out: string[] = [];
  if (!regime || (!service && !goods)) return out;
  if (regime === "mei") out.push("MEI: dispensado de preencher IBS e CBS na nota. Os valores entram fixos no DAS.");
  else if (regime === "simples") {
    if (service) out.push("Aluguel e serviços em geral: campos de IBS e CBS na NFS-e a partir de 01/01/2027 (há exceções).");
    if (goods) out.push("NF-e e NFC-e: campos de IBS e CBS a partir de 01/03/2027.");
  } else {
    out.push("Os campos de IBS e CBS já são exigidos na maioria das notas (há exceções).");
    out.push("Cobrança a partir de 01/03/2027: CBS de 10,4% e IBS de 0,1% na regra geral. Há reduções por atividade.");
  }
  return out;
}
