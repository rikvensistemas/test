import React, { useState } from "react";
import { useAuth } from "../../hooks/useAuth";
import { TenantService } from "../../services/TenantService";
import { ACCENT_CHOICES, applyAccent } from "../../utils/accent";
import { getNiche } from "../../utils/niches";
import { Icon } from "../../components/Icon";
import { ImageUpload } from "../../components/ImageUpload";

import { errorMessage } from "../../utils/errors";
type ThemeDefault = "light" | "dark" | "auto";

/** Aba "Painel": o administrador define nome da empresa, logo, cor de destaque e tema do painel. */
export default function PanelTab() {
  const { tenant, refreshTenant } = useAuth();
  const [name, setName] = useState(tenant?.panelName || "");
  const [accent, setAccent] = useState<string>(tenant?.accent || "");
  const [logoUrl, setLogoUrl] = useState<string>(tenant?.logoUrl || "");
  const [themeDefault, setThemeDefault] = useState<ThemeDefault>(tenant?.themeDefault || "auto");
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
      await TenantService.updateBranding({ panelName: name, accent, logoUrl, themeDefault });
      await refreshTenant();
      setMsg({ type: "ok", text: "Painel atualizado." });
    } catch (err: unknown) {
      setMsg({ type: "err", text: errorMessage(err) || "Não foi possível salvar." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="card p-5 space-y-5">
      <div>
        <label>Nome da empresa</label>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
        <p className="text-[11px] text-mist-500 mt-1">
          Fica fixo no menu do painel, aparece nos documentos e na página de agendamento do cliente.
        </p>
      </div>

      <div>
        <label>Logo da empresa</label>
        <ImageUpload value={logoUrl} onChange={setLogoUrl} folder="logos" maxKB={120} />
        <p className="text-[11px] text-mist-500 mt-1">
          Aparece no menu do painel e na página de agendamento, ao lado do nome da empresa. Prefira uma imagem quadrada ou com fundo transparente (PNG).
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
          <label className="relative !mb-0 flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full ring-1 ring-ink-500 hover:ring-mist-500" title="Escolher outra cor" aria-label="Escolher outra cor">
            <span
              className="absolute inset-0"
              style={{ background: "conic-gradient(#e11d48, #f59e0b, #22c55e, #0ea5e9, #7c3aed, #e11d48)" }}
            />
            <input
              type="color"
              value={/^#[0-9a-f]{6}$/i.test(accent) ? accent : "#2f6fa3"}
              onChange={(e) => {
                setAccent(e.target.value);
                applyAccent(e.target.value);
              }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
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
        <p className="text-[11px] text-mist-500 mt-1">
          Use as cores prontas ou a roda de cores para escolher qualquer tom. A cor vale para o menu, botões e destaques do painel.
        </p>
      </div>

      <div>
        <label>Tema do painel</label>
        <div className="flex flex-wrap gap-2">
          {([
            ["auto", "Automático"],
            ["light", "Claro"],
            ["dark", "Escuro"],
          ] as [ThemeDefault, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={themeDefault === id}
              className={themeDefault === id ? "btn-primary !py-1.5 text-xs" : "btn-secondary !py-1.5 text-xs"}
              onClick={() => setThemeDefault(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-mist-500 mt-1">
          É o tema com que o painel abre para a equipe. Cada pessoa ainda pode trocar pelo botão de tema no topo.
        </p>
      </div>

      {/* Prévia: como o nome e a logo ficam fixos no menu do painel */}
      <div>
        <label>Prévia do menu</label>
        <div className="flex items-center gap-3 rounded-xl bg-ink-900 px-4 py-3 max-w-xs border border-ink-600">
          {logoUrl ? (
            <img src={logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-lg bg-white object-contain p-0.5" />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-steel text-sm font-extrabold text-white">
              {(name || "?").trim().charAt(0).toUpperCase()}
            </span>
          )}
          <span className="truncate text-sm font-bold text-white">{name || "Nome da empresa"}</span>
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
