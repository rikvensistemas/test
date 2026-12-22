import React from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { BLOCK_EXPIRED_TRIAL, SUBSCRIPTION_GRACE_DAYS } from "../firebase/tenant";

/**
 * Faixa de aviso no topo do painel:
 *  - teste grátis: quantos dias restam (para todos da empresa);
 *  - assinatura com validade: só para o administrador, nos últimos 7 dias e durante a carência.
 * Some no painel original e para assinantes sem data de validade.
 */
export function TrialBanner() {
  const { tenant, isAdmin } = useAuth();
  if (!tenant || tenant.legacy) return null;

  // ------------------------------------------------------------ assinatura
  if (tenant.plan === "active") {
    if (!tenant.paidUntil || !isAdmin) return null;
    const msLeft = tenant.paidUntil.getTime() - Date.now();
    const days = Math.ceil(msLeft / 86_400_000);
    if (days > 7) return null;
    const late = msLeft <= 0;
    const tone = late ? "border-danger/40 bg-danger/10 text-danger" : "border-warn/40 bg-warn/10 text-warn";
    return (
      <div className={`mb-4 rounded-xl border px-4 py-2.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-1 ${tone}`} role="status">
        <span className="font-semibold">
          {late
            ? "Sua assinatura venceu."
            : days <= 1
            ? "Sua assinatura vence amanhã."
            : `Sua assinatura vence em ${days} dias (${tenant.paidUntil.toLocaleDateString("pt-BR")}).`}
        </span>
        <span className="text-mist-500">
          {late
            ? `O acesso é encerrado ${SUBSCRIPTION_GRACE_DAYS} dias depois do vencimento. Fale com a RIKVEN para renovar — seus dados continuam guardados.`
            : "Renove para não perder o acesso."}
        </span>
        <Link to="/meu-plano" className="ml-auto text-xs font-semibold underline">Renovar agora</Link>
      </div>
    );
  }

  // ----------------------------------------------------------------- teste
  if (tenant.plan !== "trial" || !tenant.trialEndsAt) return null;

  const msLeft = tenant.trialEndsAt.getTime() - Date.now();
  const days = Math.ceil(msLeft / 86_400_000);
  const expired = msLeft <= 0;
  const urgent = !expired && days <= 3;

  const tone = expired
    ? "border-danger/40 bg-danger/10 text-danger"
    : urgent
    ? "border-warn/40 bg-warn/10 text-warn"
    : "border-steel/30 bg-steel/10 text-mist-300";

  return (
    <div className={`mb-4 rounded-xl border px-4 py-2.5 text-sm flex flex-wrap items-center gap-x-3 gap-y-1 ${tone}`}>
      <span className="font-semibold">
        {expired
          ? "Seu teste grátis terminou."
          : days === 1
          ? "Seu teste grátis termina amanhã."
          : `Teste grátis: ${days} dias restantes.`}
      </span>
      <span className="text-mist-500">
        {expired
          ? BLOCK_EXPIRED_TRIAL
            ? "O acesso será encerrado no próximo login. Seus dados continuam guardados — fale com a RIKVEN para ativar."
            : "Seus dados continuam guardados. Fale com a RIKVEN para ativar o painel."
          : "Use tudo à vontade: pedidos, estoque, agenda, caixa e equipe."}
      </span>
      {isAdmin && (
        <Link to="/meu-plano" className="ml-auto text-xs font-semibold underline">Ver planos</Link>
      )}
      {isAdmin && (
        <Link to="/configuracoes" className="text-xs font-semibold underline underline-offset-2 hover:opacity-80">
          Personalizar painel
        </Link>
      )}
    </div>
  );
}
