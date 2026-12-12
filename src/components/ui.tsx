import React from "react";
import { Icon, IconName } from "./Icon";

/** Campo de formulário: rótulo + controle, no padrão visual do sistema. */
export function Field({ label, children, className = "", hint }: { label: string; children: React.ReactNode; className?: string; hint?: string }) {
  return (
    <div className={className}>
      <label>{label}</label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-mist-500">{hint}</p>}
    </div>
  );
}

/** Caixa de busca com ícone de lupa. */
export function SearchField({
  value,
  onChange,
  placeholder = "Pesquisar...",
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative ${className}`}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist-500">
        <Icon name="search" size={16} />
      </span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="!pl-9" aria-label={placeholder} />
    </div>
  );
}

/** Aviso de "nada por aqui ainda", com um botão opcional para começar. */
export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: IconName;
  title: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center">
      <span className="icon-chip !h-12 !w-12 bg-steel/10 text-steel">
        <Icon name={icon} size={24} />
      </span>
      <p className="mt-4 font-display text-lg text-mist-100">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-mist-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Etiqueta colorida (status). `tone` usa as mesmas cores dos outros selos do sistema. */
export type BadgeTone = "neutral" | "success" | "warn" | "danger" | "steel" | "champagne";
const BADGE: Record<BadgeTone, string> = {
  neutral: "bg-mist-500/15 text-mist-300",
  success: "bg-success/15 text-success",
  warn: "bg-warn/15 text-warn",
  danger: "bg-danger/15 text-danger",
  steel: "bg-steel/15 text-steel",
  champagne: "bg-champagne/15 text-champagne",
};
export function Pill({ tone = "neutral", children }: { tone?: BadgeTone; children: React.ReactNode }) {
  return <span className={`badge ${BADGE[tone]}`}>{children}</span>;
}

/** Mensagem de erro/aviso dentro de formulários e telas. */
export function Notice({ tone = "danger", children }: { tone?: "danger" | "warn" | "success"; children: React.ReactNode }) {
  const cls =
    tone === "danger"
      ? "border-danger/30 bg-danger/10 text-danger"
      : tone === "warn"
      ? "border-warn/30 bg-warn/10 text-warn"
      : "border-success/30 bg-success/10 text-success";
  return (
    <div role="alert" className={`rounded-lg border px-3 py-2 text-sm ${cls}`}>
      {children}
    </div>
  );
}

/** Telefone para exibir: só mostra o que foi digitado, ou um traço. */
export function phoneOrDash(v?: string) {
  return v && v.trim() ? v : "—";
}
