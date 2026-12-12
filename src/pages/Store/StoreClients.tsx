import React, { useEffect, useState } from "react";
import { PageHeader } from "../../components/PageHeader";
import { EmptyState, Field, Notice, SearchField } from "../../components/ui";
import { ClientService } from "../../services/ClientService";
import { Client } from "../../types";
import { useSearchParams } from "react-router-dom";

export default function StoreClients() {
  const [clients, setClients] = useState<Client[]>([]);
  const [params] = useSearchParams();
  const [term, setTerm] = useState(params.get("buscar") || "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [editing, setEditing] = useState("");
  const [error, setError] = useState("");
  useEffect(() => ClientService.subscribeAll(setClients), []);
  useEffect(() => setTerm(params.get("buscar") || ""), [params]);

  function reset() {
    setName("");
    setPhone("");
    setEditing("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const data = { fullName: name.trim(), phone, whatsapp: phone };
      if (editing) await ClientService.update(editing, data);
      else await ClientService.create({ ...data, cpf: "", cep: "" } as Parameters<typeof ClientService.create>[0]);
      reset();
    } catch {
      setError("Não foi possível salvar.");
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Clientes" subtitle="Quem compra na sua loja." icon="users" />
      <form onSubmit={save} className="card grid gap-4 p-4 sm:grid-cols-3">
        <Field label="Nome"><input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Telefone / WhatsApp"><input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <div className="flex items-end gap-2">
          <button className="btn-primary">{editing ? "Salvar" : "Cadastrar"}</button>
          {editing && <button type="button" className="btn-ghost" onClick={reset}>Cancelar</button>}
        </div>
        {error && <Notice>{error}</Notice>}
      </form>
      <SearchField value={term} onChange={setTerm} placeholder="Buscar cliente..." className="max-w-sm" />
      <div className="card overflow-x-auto">
        {clients.length === 0 ? <EmptyState icon="users" title="Nenhum cliente" text="Cadastre o primeiro acima." /> : (
          <table className="table-shell">
            <thead><tr><th>Nome</th><th>Telefone</th><th></th></tr></thead>
            <tbody>{ClientService.search(clients, term).map((c) => (
              <tr key={c.id}><td>{c.fullName}</td><td>{c.phone || "—"}</td>
                <td><button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => { setEditing(c.id); setName(c.fullName); setPhone(c.phone || ""); }}>Editar</button></td></tr>
            ))}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}
