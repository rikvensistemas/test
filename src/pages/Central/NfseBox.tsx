import React, { useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { getCurrentTenantId } from "../../firebase/tenant";
import { TestEmission } from "./TestEmission";

/** Emissão da nota de serviço a partir de um atendimento já salvo (só administrador). */
export function NfseBox({ orderId, name, description, value }: { orderId: string; name: string; description: string; value?: number }) {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const panel = getCurrentTenantId();
  if (!isAdmin || !panel) return null;
  return (
    // Enter aqui não pode salvar o formulário de fora
    <div className="text-sm" onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && e.preventDefault()}>
      <button type="button" className="underline" onClick={() => setOpen(!open)}>{open ? "Fechar nota fiscal" : "Emitir nota de serviço"}</button>
      {open && <TestEmission panel={panel} rents={false} services orderId={orderId} initial={{ name, doc: "", description, value: value ? value.toFixed(2) : "" }} />}
    </div>
  );
}
