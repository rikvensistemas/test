import React, { useState } from "react";
import { getCurrentTenantId } from "../../firebase/tenant";
import { Client, Order } from "../../types";
import { TestNfce } from "./TestNfce";

/** Nota de venda a partir de um pedido salvo. */
export function OrderSaleBox({ order, client }: { order: Order; client: Client }) {
  const [model, setModel] = useState<0 | 55 | 65>(0);
  const panel = getCurrentTenantId();
  if (!panel) return null;
  // desconto e acréscimo gerais ainda não vão para a nota: evita emitir com valor diferente do pedido
  if (order.discount || order.surcharge) return <p className="mt-3 text-sm">Este pedido tem desconto ou acréscimo geral. Emita a nota pela tela Nota fiscal, ajustando os preços.</p>;
  return (
    <div className="mt-3 text-sm" onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && e.preventDefault()}>
      <button type="button" className="mr-3 underline" onClick={() => setModel(65)}>Emitir NFC-e</button>
      <button type="button" className="underline" onClick={() => setModel(55)}>Emitir NF-e</button>
      {model !== 0 && (
        <TestNfce key={model} panel={panel} model={model} orderId={order.id}
          initialDest={{ name: client.fullName, doc: client.cpf, cep: client.cep, street: client.address ?? "", district: client.neighborhood ?? "", city: client.city ?? "" }}
          initialItems={order.items.map((i) => ({ name: i.productName, quantity: String(i.quantity), price: i.unitValue.toFixed(2) }))} />
      )}
    </div>
  );
}
