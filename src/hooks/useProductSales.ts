import { useEffect, useState } from "react";
import { SettingsService } from "../services/SettingsService";
import { useAuth } from "./useAuth";
import { SegmentId } from "../utils/segments";

/** Sistemas em que a venda de produtos é opcional (a loja sempre tem; a locação tem o próprio fluxo de pedidos). */
export const PRODUCT_SALES_OPTIONAL: SegmentId[] = ["clinica", "oficina", "barbearia"];

/**
 * A venda de produtos (telas Produtos e Vendas + código de barras) está ligada neste painel?
 *   - loja: sempre;
 *   - clínica, barbearia/salão e oficina: quando o administrador liga "Também vendo produtos" nas Configurações;
 *   - locação: não se aplica.
 * `ready` fica falso só enquanto a configuração ainda está carregando (evita piscar ou redirecionar à toa).
 */
export function useProductSales() {
  const { segment, tenant } = useAuth();
  const always = segment.id === "loja";
  const optional = PRODUCT_SALES_OPTIONAL.includes(segment.id);
  const [flag, setFlag] = useState<boolean | null>(null);

  useEffect(() => {
    if (!optional || !tenant) return;
    return SettingsService.subscribeCompanyShared((c) => setFlag(Boolean(c.sellsProducts)));
  }, [optional, tenant?.id]);

  return {
    enabled: always || (optional && flag === true),
    /** Este sistema pode ligar/desligar a venda de produtos (mostra o interruptor nas Configurações). */
    optional,
    ready: !optional || flag !== null,
  };
}
