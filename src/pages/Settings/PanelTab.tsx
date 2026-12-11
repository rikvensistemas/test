import React, { useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { TenantService } from "../../services/TenantService";
import { ACCENT_CHOICES, applyAccent } from "../../utils/accent";
import { getNiche } from "../../utils/niches";
import { Icon } from "../../components/Icon";

/** Aba "Painel": o administrador renomeia o painel e escolhe a cor de destaque. */
export default function PanelTab() {
  const { tenant, refreshTenant } = useAuth();
  const [name, setName] = useState(tenant?.panelName || "");
  const [accent, setAccent] = useState<string>(tenant?.accent || "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  if (!tenant) return null;

  if (tenant.legacy) {
    return (
      <div className="card p-5 text-sm text-mist-500">
        Este é o painel original da RIKVEN e mantém a identidade visual da marca. Nome e cor do painel podem ser
        personalizados nos painéis criados pelo teste grátis.
      </div>
    );
  }

  const niche = getNiche(tenant.niche);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      await TenantService.updateBranding({ panelName: name, accent });
      await refreshTenant();
      setMsg({ type: "ok", text: "Painel atualizado." });
    } catch (err: any) {
      setMsg({ type: "err", text: err?.message || "Não foi possível salvar." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="card p-5 space-y-5">
      <div>
        <label>Nome do painel</label>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        <p className="text-[11px] text-mist-500 mt-1">
          Aparece no menu, no topo do sistema e nos documentos. Pode trocar quando quiser.
        </p>
      </div>

      <div>
        <label>Cor de destaque</label>
        <div className="flex flex-wrap gap-2">
          {ACCENT_CHOICES.map((c) => {
            const selected = accent === c.hex;
            return (
              <button
                key={c.id}
                type="button"
                title={c.label}
                aria-label={c.label}
                aria-pressed={selected}
                onClick={() => {
                  setAccent(c.hex);
                  applyAccent(c.hex); // prévia na hora
                }}
                className={`h-9 w-9 rounded-full ring-offset-2 ring-offset-ink-800 transition-shadow flex items-center justify-center text-white ${
                  selected ? "ring-2 ring-mist-100" : "ring-1 ring-ink-500 hover:ring-mist-500"
                }`}
                style={{ backgroundColor: c.hex }}
              >
                {selected && <Icon name="check" size={16} />}
              </button>
            );
          })}
          <button
            type="button"
            className="btn-ghost !py-1 text-xs"
            onClick={() => {
              setAccent("");
              applyAccent(null);
            }}
          >
            Padrão
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-ink-600 bg-ink-700/40 px-3 py-2.5">
          <dt className="text-xs text-mist-500">Código da empresa (usado no login)</dt>
          <dd className="font-semibold text-mist-100 break-all">{tenant.id}</dd>
        </div>
        <div className="rounded-xl border border-ink-600 bg-ink-700/40 px-3 py-2.5">
          <dt className="text-xs text-mist-500">Nicho</dt>
          <dd className="font-semibold text-mist-100">{niche.label}</dd>
        </div>
      </dl>

      {msg && (
        <div
          className={`text-sm rounded-lg px-3 py-2 border ${
            msg.type === "ok" ? "text-success bg-success/10 border-success/30" : "text-danger bg-danger/10 border-danger/30"
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="flex justify-end">
        <button className="btn-primary" disabled={saving}>
          {saving ? "Salvando..." : "Salvar painel"}
        </button>
      </div>
    </form>
  );
}
