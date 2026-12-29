import React from "react";
import { getCurrentTenantId } from "../firebase/tenant";
import { FiscalForm } from "./Central/FiscalTab";

export default function Fiscal() {
  const panel = getCurrentTenantId();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold">Nota fiscal e tributos</h1>
        <p className="text-sm text-mist-500">Preencha com ajuda do seu contador, salve e envie o certificado. A nota oficial libera depois que uma nota de teste for aceita.</p>
      </div>
      {panel && <FiscalForm panel={panel} />}
    </div>
  );
}
