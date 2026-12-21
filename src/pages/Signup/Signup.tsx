import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BrandMark } from "../../components/BrandMark";
import { BrandLockup } from "../../components/InteractiveLogo";
import { SilverLights } from "../../components/SilverLights";
import { Icon } from "../../components/Icon";
import { ThemeToggle } from "../../components/ThemeToggle";
import { useAuth } from "../../hooks/useAuth";
import { slugify } from "../../firebase/tenant";
import { NICHES, NicheId, getNiche } from "../../utils/niches";
import { SEGMENTS, SegmentId, getSegment, isSegmentId } from "../../utils/segments";
import { SegmentArt } from "../../components/SegmentArt";
import { TenantService, validateCode, validateUsername } from "../../services/TenantService";
import { useTrialDays } from "../../hooks/useTrialDays";

import { errorMessage } from "../../utils/errors";
type CodeState = "idle" | "checking" | "free" | "taken" | "invalid";

export default function Signup() {
  const trialDays = useTrialDays();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { isAuthenticated } = useAuth();

  // A página inicial manda a pessoa já com o sistema escolhido: ?sistema=clinica
  // (ou ?nicho=trajes, que sempre é de locação).
  const initialNiche = (params.get("nicho") as NicheId | null) || null;
  const validNiche = initialNiche && NICHES.some((n) => n.id === initialNiche) ? initialNiche : null;
  const sistemaParam = params.get("sistema");
  const initialSegment: SegmentId | null = isSegmentId(sistemaParam) ? sistemaParam : validNiche ? "locacao" : null;

  type Step = "sistema" | "nicho" | "dados";
  const [segmentId, setSegmentId] = useState<SegmentId>(initialSegment || "locacao");
  const [step, setStep] = useState<Step>(!initialSegment ? "sistema" : initialSegment === "locacao" ? "nicho" : "dados");
  const [nicheId, setNicheId] = useState<NicheId>(validNiche || "trajes");

  const [panelName, setPanelName] = useState("");
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [codeState, setCodeState] = useState<CodeState>("idle");
  const [ownerName, setOwnerName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const creating = useRef(false);

  useEffect(() => {
    // Quem já está logado não precisa criar outro painel por aqui.
    if (isAuthenticated && !creating.current) navigate("/", { replace: true });
  }, [isAuthenticated]);

  // O código acompanha o nome da empresa, até a pessoa editar por conta própria.
  useEffect(() => {
    if (!codeTouched) setCode(slugify(panelName));
  }, [panelName, codeTouched]);

  // Confere se o código está livre (com um pequeno atraso enquanto digita).
  useEffect(() => {
    if (!code) {
      setCodeState("idle");
      return;
    }
    if (validateCode(code)) {
      setCodeState("invalid");
      return;
    }
    setCodeState("checking");
    let cancelled = false;
    const t = window.setTimeout(async () => {
      try {
        const free = await TenantService.isCodeAvailable(code);
        if (!cancelled) setCodeState(free ? "free" : "taken");
      } catch {
        if (!cancelled) setCodeState("idle");
      }
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [code]);

  const niche = useMemo(() => getNiche(nicheId), [nicheId]);
  const segment = useMemo(() => getSegment(segmentId), [segmentId]);
  // Só locação tem a etapa de nicho; clínica e oficina vão direto para os dados.
  const steps: Step[] = segmentId === "locacao" ? ["sistema", "nicho", "dados"] : ["sistema", "dados"];
  const stepNumber = steps.indexOf(step) + 1;
  const afterSystem: Step = segmentId === "locacao" ? "nicho" : "dados";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const userErr = validateUsername(username);
    if (userErr) return setError(userErr);
    const codeErr = validateCode(code);
    if (codeErr) return setError(codeErr);
    if (codeState === "taken") return setError("Esse código de empresa já está em uso. Escolha outro.");

    setBusy(true);
    creating.current = true;
    try {
      await TenantService.createPanel({
        segment: segmentId,
        niche: nicheId,
        panelName,
        code,
        ownerName,
        username,
        email,
        password,
      });
      navigate("/", { replace: true });
    } catch (err: unknown) {
      creating.current = false;
      setError(errorMessage(err) || "Não foi possível criar o painel.");
    } finally {
      setBusy(false);
    }
  }

  const codeHint: Record<CodeState, { text: string; tone: string }> = {
    idle: { text: "Você usa este código para entrar. Ele não muda depois.", tone: "text-mist-500" },
    checking: { text: "Conferindo se está disponível...", tone: "text-mist-500" },
    free: { text: "Código disponível.", tone: "text-success" },
    taken: { text: "Esse código já está em uso. Escolha outro.", tone: "text-danger" },
    invalid: { text: "Use de 3 a 30 letras minúsculas, números ou hífen.", tone: "text-danger" },
  };

  return (
    <div
      data-segment={segmentId}
      className="min-h-screen lg:grid lg:grid-cols-[minmax(340px,0.8fr)_1.2fr]"
      style={{ backgroundColor: "rgb(var(--c-ink-900))", backgroundImage: "radial-gradient(900px 420px at 90% 0%, var(--bg-glow-a), transparent 65%)" }}
    >
      {/* Lateral escura: marca e o que a pessoa recebe */}
      <aside
        className="relative hidden overflow-hidden px-10 py-12 text-white lg:flex lg:flex-col"
        style={{ background: "radial-gradient(120% 130% at 20% 0%, #1d2330 0%, #0c0e13 65%)" }}
      >
        {/* figuras do sistema escolhido: mudam quando a pessoa troca de sistema */}
        <SilverLights beam={false} />
        <SegmentArt segment={segmentId} count={9} className="text-white opacity-[0.05]" />
        <Link to="/inicio" className="relative flex items-center" aria-label="Voltar para a página inicial">
          <BrandLockup as="span" markHeight={28} wordmarkWidth={118} />
        </Link>

        <div className="relative mt-auto pb-6">
          <h1 className="font-marca text-4xl font-extrabold leading-tight tracking-tight">
            {initialSegment || step !== "sistema" ? segment.signupHeadline : "O sistema certo para o seu negócio, pronto em poucos minutos."}
          </h1>
          <ul className="mt-8 space-y-4 text-sm text-white/75">
            {[
              `${trialDays} dias de teste grátis, sem cartão.`,
              "Você já entra como administrador do painel.",
              "Dados só da sua empresa, separados de todos os outros painéis.",
              "Dê à sua empresa o nome que quiser e mude depois.",
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-steel/25 text-steel-soft">
                  <Icon name="check" size={12} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="relative flex flex-col px-4 py-8 sm:px-8 lg:px-14 lg:py-12">
        <div className="mb-8 flex items-center justify-between lg:justify-end">
          <Link to="/inicio" className="brand-strip flex items-center gap-2 rounded-xl px-3 py-1.5 lg:hidden" aria-label="Página inicial">
            <BrandMark height={22} />
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm font-semibold text-mist-500 hover:text-mist-100">
              Já tenho painel
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <div className="mx-auto w-full max-w-xl flex-1">
          <p className="text-sm font-semibold text-steel">
            Passo {stepNumber} de {steps.length}
          </p>

          {step === "sistema" && (
            <section className="page-enter">
              <h2 className="mt-1 font-marca text-3xl font-bold tracking-tight">Qual sistema você precisa?</h2>
              <p className="mt-2 text-sm text-mist-500">Cada um já vem com as telas certas para o seu tipo de negócio.</p>

              <div role="radiogroup" aria-label="Sistema" className="mt-6 space-y-2.5">
                {SEGMENTS.map((s) => {
                  const active = s.id === segmentId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setSegmentId(s.id)}
                      className={`flex w-full items-center gap-4 rounded-2xl border px-4 py-4 text-left transition-colors ${
                        active ? "border-steel bg-steel/10" : "border-ink-600 bg-ink-800 hover:border-ink-500 hover:bg-ink-700"
                      }`}
                    >
                      <span className={`icon-chip !h-11 !w-11 ${active ? "bg-steel text-white" : "bg-ink-700 text-mist-500"}`}>
                        <Icon name={s.icon} size={21} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold text-mist-100">{s.label}</span>
                        <span className="block text-sm text-mist-500">{s.audience}</span>
                      </span>
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${active ? "border-steel bg-steel text-white" : "border-ink-500"}`}>
                        {active && <Icon name="check" size={12} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-end">
                <button className="btn-primary !px-6 !py-2.5" onClick={() => setStep(afterSystem)}>
                  Continuar
                  <Icon name="arrowRight" size={16} />
                </button>
              </div>
            </section>
          )}

          {step === "nicho" && (
            <section className="page-enter">
              <h2 className="mt-1 font-marca text-3xl font-bold tracking-tight">Qual é o seu nicho de locação?</h2>
              <p className="mt-2 text-sm text-mist-500">Isso prepara categorias e recursos. Você pode mudar o que quiser depois.</p>

              <div role="radiogroup" aria-label="Nicho" className="mt-6 space-y-2.5">
                {NICHES.map((n) => {
                  const active = n.id === nicheId;
                  return (
                    <button
                      key={n.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setNicheId(n.id)}
                      className={`flex w-full items-center gap-4 rounded-2xl border px-4 py-3.5 text-left transition-colors ${
                        active ? "border-steel bg-steel/10" : "border-ink-600 bg-ink-800 hover:border-ink-500 hover:bg-ink-700"
                      }`}
                    >
                      <span className={`icon-chip !h-10 !w-10 ${active ? "bg-steel text-white" : "bg-ink-700 text-mist-500"}`}>
                        <Icon name={n.icon} size={19} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold text-mist-100">{n.label}</span>
                        <span className="block text-sm text-mist-500">{n.tagline}</span>
                      </span>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                          active ? "border-steel bg-steel text-white" : "border-ink-500"
                        }`}
                      >
                        {active && <Icon name="check" size={12} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-8 flex justify-end">
                <button className="btn-ghost mr-2" onClick={() => setStep("sistema")}>
                  Voltar
                </button>
                <button className="btn-primary !px-6 !py-2.5" onClick={() => setStep("dados")}>
                  Continuar
                  <Icon name="arrowRight" size={16} />
                </button>
              </div>
            </section>
          )}

          {step === "dados" && (
            <form onSubmit={handleSubmit} className="page-enter">
              <h2 className="mt-1 font-marca text-3xl font-bold tracking-tight">Dê nome ao seu painel</h2>
              <p className="mt-2 text-sm text-mist-500">
                {segmentId === "locacao" ? "Nicho escolhido" : "Sistema escolhido"}:{" "}
                <span className="font-semibold text-mist-300">{segmentId === "locacao" ? niche.label : segment.label}</span>{" "}
                <button type="button" onClick={() => setStep(initialSegment === null || segmentId !== "locacao" ? "sistema" : "nicho")} className="font-semibold text-steel hover:underline">
                  trocar
                </button>
              </p>

              <div className="mt-6 space-y-5">
                <div>
                  <label htmlFor="panelName">Nome da sua empresa</label>
                  <input
                    id="panelName"
                    required
                    autoFocus
                    maxLength={60}
                    value={panelName}
                    onChange={(e) => setPanelName(e.target.value)}
                    placeholder={segment.companyPlaceholder}
                  />
                </div>

                <div>
                  <label htmlFor="code">Código da empresa (para entrar)</label>
                  <input
                    id="code"
                    required
                    value={code}
                    onChange={(e) => {
                      setCodeTouched(true);
                      setCode(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                    }}
                    maxLength={30}
                    placeholder="locadora-aurora"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                  <p className={`mt-1 text-[11px] ${codeHint[codeState].tone}`}>{codeHint[codeState].text}</p>
                </div>

                <div className="border-t border-ink-600 pt-5">
                  <p className="mb-3 text-sm font-bold text-mist-100">Sua conta de administrador</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="ownerName">Seu nome</label>
                      <input id="ownerName" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} autoComplete="name" />
                    </div>
                    <div>
                      <label htmlFor="username">Usuário para entrar</label>
                      <input
                        id="username"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        autoComplete="username"
                        placeholder="ex.: maria"
                      />
                    </div>
                    <div>
                      <label htmlFor="email">E-mail</label>
                      <input id="email" required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="password">Senha</label>
                      <input
                        id="password"
                        required
                        type="password"
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="new-password"
                        placeholder="Pelo menos 6 caracteres"
                      />
                      <p className="mt-1 text-[11px] text-mist-500">O e-mail serve para você recuperar a senha se esquecer.</p>
                    </div>
                  </div>
                </div>
              </div>

              {error && (
                <div role="alert" className="mt-5 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">
                  {error}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
                <button type="button" className="btn-ghost" onClick={() => setStep(segmentId === "locacao" ? "nicho" : "sistema")} disabled={busy}>
                  Voltar
                </button>
                <button className="btn-primary !px-6 !py-2.5" disabled={busy || codeState === "taken" || codeState === "invalid"}>
                  {busy ? "Criando seu painel..." : "Criar meu painel grátis"}
                </button>
              </div>
              <p className="mt-4 text-center text-xs text-mist-500">
                Ao criar o painel você começa {trialDays} dias de teste grátis e já entra como administrador.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
