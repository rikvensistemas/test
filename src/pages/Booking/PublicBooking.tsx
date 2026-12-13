import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Icon } from "../../components/Icon";
import { BookingConfig, BookingService, BookingStaff } from "../../types";
import { PublicBookingService, PublicBookingData, SLOT_TAKEN } from "../../services/BookingService";
import {
  amountDueFor,
  availableStarts,
  bookingPublicUrl,
  buildPixPayload,
  dayAllowed,
  formatPhone,
  googleCalendarUrl,
  makeBookingCode,
  onlyDigits,
  staffForService,
  staffWorksOn,
  whatsappLink,
} from "../../utils/booking";
import { bookingThemeVars } from "../../utils/bookingTheme";
import { dateBR, parseLocalDate, toYMD, todayYMD } from "../../utils/dates";
import { endTime } from "../../utils/scheduling";
import { brl } from "../../utils/segmentPayments";

type Step = "servico" | "profissional" | "horario" | "dados" | "pronto";
const ANY = "any";

const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const WEEK_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"];

function usePrefersDark() {
  const [dark, setDark] = useState(() => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)").matches : false));
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setDark(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return dark;
}

function paymentLabel(s: BookingService): string | null {
  if (s.paymentMode === "free") return null;
  const due = amountDueFor(s);
  if (due <= 0) return null;
  return s.paymentMode === "full" ? "Pagamento antecipado" : `Sinal de ${brl(due)}`;
}

/* ------------------------------------------------------------------ */

export default function PublicBooking() {
  const { codigo = "" } = useParams();
  const tenantId = codigo.toLowerCase();
  const prefersDark = usePrefersDark();

  const [load, setLoad] = useState<"loading" | "notfound" | "off" | "error" | "ok">("loading");
  const [offName, setOffName] = useState("");
  const [data, setData] = useState<PublicBookingData | null>(null);

  const [step, setStep] = useState<Step>("servico");
  const [service, setService] = useState<BookingService | null>(null);
  const [staffChoice, setStaffChoice] = useState<string>(ANY);
  const [month, setMonth] = useState(() => todayYMD().slice(0, 7));
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState<Record<string, Set<string>> | null>(null);
  const [busyError, setBusyError] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | { code: string; date: string; time: string; serviceName: string; staffName: string; durationMin: number; price: number; amountDue: number; status: string; clientName: string }>(null);
  const [copied, setCopied] = useState(false);

  /* ------------------------------ carregar a página ------------------------------ */
  useEffect(() => {
    let alive = true;
    setLoad("loading");
    PublicBookingService.load(tenantId)
      .then((r) => {
        if (!alive) return;
        if (r.status === "notfound") return setLoad("notfound");
        if (r.status === "off") {
          setOffName(r.panelName);
          return setLoad("off");
        }
        setData(r.data);
        document.title = `${r.data.config.title || r.data.panelName} · Agendamento online`;
        setLoad("ok");
      })
      .catch(() => alive && setLoad("error"));
    return () => {
      alive = false;
    };
  }, [tenantId]);

  const config: BookingConfig | null = data?.config || null;
  const dark = config ? (config.theme === "auto" ? prefersDark : config.theme === "dark") : prefersDark;
  const themeStyle = useMemo(() => bookingThemeVars(config?.accent || "#2f6fa3", dark), [config?.accent, dark]);

  const eligible: BookingStaff[] = useMemo(() => (data && service ? staffForService(service, data.staff) : []), [data, service]);
  const chosenStaff: BookingStaff[] = useMemo(() => (staffChoice === ANY ? eligible : eligible.filter((s) => s.id === staffChoice)), [eligible, staffChoice]);

  /* ------------------------- horários livres do dia escolhido ------------------------- */
  useEffect(() => {
    if (!date || step !== "horario") return;
    let alive = true;
    setBusy(null);
    setBusyError(false);
    PublicBookingService.busyCells(tenantId, date)
      .then((b) => alive && setBusy(b))
      .catch(() => alive && setBusyError(true));
    return () => {
      alive = false;
    };
  }, [date, tenantId, step]);

  /** hora -> quem atende (no "sem preferência", a pessoa com o dia mais vazio). */
  const slots = useMemo(() => {
    if (!data || !service || !date || !busy) return [] as { time: string; staff: BookingStaff }[];
    const byStaff = chosenStaff.map((s) => ({
      staff: s,
      load: busy[s.id]?.size || 0,
      times: availableStarts({ date, staff: s, service, busy: busy[s.id] || new Set(), config: data.config }),
    }));
    const map = new Map<string, { staff: BookingStaff; load: number }>();
    byStaff.forEach(({ staff, load, times }) =>
      times.forEach((t) => {
        const cur = map.get(t);
        if (!cur || load < cur.load) map.set(t, { staff, load });
      })
    );
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([t, v]) => ({ time: t, staff: v.staff }));
  }, [data, service, date, busy, chosenStaff]);

  const chosenSlot = slots.find((s) => s.time === time) || null;

  /* --------------------------------- navegação --------------------------------- */
  function pickService(s: BookingService) {
    setService(s);
    setDate("");
    setTime("");
    setError(null);
    const list = data ? staffForService(s, data.staff) : [];
    if (list.length === 0) {
      setError("Este serviço ainda não tem ninguém disponível para atender. Fale com o estabelecimento.");
      return;
    }
    if (list.length === 1 || !data?.config.allowAnyStaff) {
      setStaffChoice(list.length === 1 ? list[0].id : ANY);
      setStep(list.length === 1 ? "horario" : "profissional");
    } else {
      setStaffChoice(ANY);
      setStep("profissional");
    }
  }

  function pickStaff(id: string) {
    setStaffChoice(id);
    setDate("");
    setTime("");
    setStep("horario");
  }

  function back() {
    setError(null);
    if (step === "dados") return setStep("horario");
    if (step === "horario") return setStep(eligible.length > 1 ? "profissional" : "servico");
    if (step === "profissional") return setStep("servico");
  }

  const phoneDigits = onlyDigits(phone);
  const dataValid = name.trim().length >= 2 && phoneDigits.length >= 10 && (!config?.askEmail || !email || /^\S+@\S+\.\S+$/.test(email));

  async function submit() {
    if (!data || !service || !chosenSlot || sending) return;
    if (!dataValid) return setError("Confira seu nome e o telefone com DDD.");
    setSending(true);
    setError(null);
    const amountDue = amountDueFor(service);
    const code = makeBookingCode();
    const status = data.config.autoConfirm ? "confirmado" : "pendente";
    try {
      await PublicBookingService.create(tenantId, {
        code,
        clientName: name.trim(),
        clientPhone: formatPhone(phone),
        ...(email.trim() ? { clientEmail: email.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        serviceId: service.id,
        serviceName: service.name,
        staffId: chosenSlot.staff.id,
        staffName: chosenSlot.staff.name,
        ...(staffChoice === ANY ? { staffAny: true } : {}),
        date,
        time: chosenSlot.time,
        durationMin: service.durationMin,
        bufferMin: service.bufferMin || 0,
        price: service.price || 0,
        amountDue,
        paymentStatus: amountDue > 0 ? "pendente" : "nao_exigido",
        status,
        source: "link",
      });
      setDone({
        code,
        date,
        time: chosenSlot.time,
        serviceName: service.name,
        staffName: chosenSlot.staff.name,
        durationMin: service.durationMin,
        price: service.price || 0,
        amountDue,
        status,
        clientName: name.trim(),
      });
      setStep("pronto");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: any) {
      if (e?.message === SLOT_TAKEN) {
        setError("Poxa, esse horário acabou de ser reservado por outra pessoa. Escolha outro horário.");
      } else {
        setError("Não foi possível concluir o agendamento agora. Tente outro horário ou fale com o estabelecimento.");
      }
      setTime("");
      setStep("horario");
      setBusy(null);
      PublicBookingService.busyCells(tenantId, date).then(setBusy).catch(() => setBusyError(true));
    } finally {
      setSending(false);
    }
  }

  function reset() {
    setService(null);
    setDate("");
    setTime("");
    setNotes("");
    setDone(null);
    setError(null);
    setStep("servico");
  }

  /* ----------------------------------- telas ----------------------------------- */
  if (load !== "ok" || !data || !config) {
    return (
      <Shell style={themeStyle}>
        <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-6 text-center">
          {load === "loading" ? (
            <p className="text-mist-500">Carregando agenda…</p>
          ) : (
            <>
              <span className="icon-chip !h-14 !w-14 bg-steel/10 text-steel">
                <Icon name="calendar" size={28} />
              </span>
              <h1 className="mt-5 font-display text-2xl text-mist-100">
                {load === "notfound" ? "Página não encontrada" : load === "off" ? "Agendamento indisponível" : "Não foi possível abrir"}
              </h1>
              <p className="mt-2 text-sm text-mist-500">
                {load === "notfound"
                  ? "Confira se o link está completo ou peça o link novamente ao estabelecimento."
                  : load === "off"
                  ? `${offName ? `${offName} ` : "Este estabelecimento "}não está recebendo agendamentos online no momento.`
                  : "Verifique sua internet e tente de novo em instantes."}
              </p>
            </>
          )}
        </div>
      </Shell>
    );
  }

  const stepIndex = { servico: 1, profissional: 2, horario: 3, dados: 4, pronto: 5 }[step];
  const showStaffStep = eligible.length > 1 && data.config.allowAnyStaff !== undefined;
  const labels = ["Serviço", ...(showStaffStep || step === "profissional" ? ["Profissional"] : []), "Data e hora", "Seus dados"];
  const activeLabelIndex = labels.indexOf({ servico: "Serviço", profissional: "Profissional", horario: "Data e hora", dados: "Seus dados", pronto: "Seus dados" }[step]);

  return (
    <Shell style={themeStyle}>
      {/* ------------------------------ topo ------------------------------ */}
      <header className="relative overflow-hidden border-b border-ink-600">
        {config.coverUrl ? (
          <>
            <img src={config.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/40 to-black/20" />
          </>
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-steel/25 via-ink-800 to-ink-900" />
        )}
        <div className="relative mx-auto flex max-w-3xl flex-col items-center px-5 pb-8 pt-10 text-center sm:pt-14">
          {config.logoUrl ? (
            <img src={config.logoUrl} alt="" className="h-20 w-20 rounded-full border-2 border-white/80 bg-white object-cover shadow-pop" />
          ) : (
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-steel text-2xl font-extrabold text-on-diamond shadow-pop">
              {(config.title || data.panelName).trim().charAt(0).toUpperCase()}
            </span>
          )}
          <h1 className={`mt-4 font-display text-3xl sm:text-4xl ${config.coverUrl ? "text-white" : "text-mist-100"}`}>{config.title || data.panelName}</h1>
          {config.subtitle && <p className={`mt-2 max-w-xl text-sm sm:text-base ${config.coverUrl ? "text-white/85" : "text-mist-500"}`}>{config.subtitle}</p>}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
            {config.address && (
              <a
                href={config.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(config.address)}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-full bg-black/35 px-3 py-1.5 font-semibold text-white backdrop-blur hover:bg-black/50"
              >
                📍 {config.address}
              </a>
            )}
            {config.whatsapp && (
              <a href={whatsappLink(config.whatsapp)} target="_blank" rel="noreferrer" className="rounded-full bg-black/35 px-3 py-1.5 font-semibold text-white backdrop-blur hover:bg-black/50">
                💬 WhatsApp
              </a>
            )}
            {config.instagram && (
              <a
                href={`https://instagram.com/${config.instagram.replace(/^@/, "")}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-full bg-black/35 px-3 py-1.5 font-semibold text-white backdrop-blur hover:bg-black/50"
              >
                @{config.instagram.replace(/^@/, "")}
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 sm:py-8">
        {config.description && step === "servico" && <p className="mb-6 whitespace-pre-line text-center text-sm text-mist-300">{config.description}</p>}

        {/* ------------------------------ etapas ------------------------------ */}
        {step !== "pronto" && (
          <ol className="mb-6 flex items-center justify-center gap-2 text-xs" aria-label="Etapas do agendamento">
            {labels.map((l, i) => (
              <li key={l} className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${
                    i <= activeLabelIndex ? "bg-steel text-on-diamond" : "bg-ink-700 text-mist-500"
                  }`}
                >
                  {i + 1}
                </span>
                <span className={`hidden sm:inline ${i === activeLabelIndex ? "font-semibold text-mist-100" : "text-mist-500"}`}>{l}</span>
                {i < labels.length - 1 && <span className="h-px w-4 bg-ink-500 sm:w-8" aria-hidden="true" />}
              </li>
            ))}
          </ol>
        )}

        {step !== "servico" && step !== "pronto" && (
          <button type="button" onClick={back} className="btn-ghost mb-3 !px-2 text-sm">
            ← Voltar
          </button>
        )}

        {error && step !== "pronto" && (
          <div className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
            {error}
          </div>
        )}

        {/* ------------------------------ 1. serviço ------------------------------ */}
        {step === "servico" && (
          <section aria-label="Escolha o serviço">
            <h2 className="mb-3 font-display text-xl text-mist-100">O que você quer agendar?</h2>
            {data.services.length === 0 ? (
              <p className="rounded-xl border border-ink-600 bg-ink-800 p-6 text-center text-sm text-mist-500">Ainda não há serviços disponíveis para agendamento online.</p>
            ) : (
              <div className="space-y-5">
                {groupByCategory(data.services).map(([cat, list]) => (
                  <div key={cat || "_"}>
                    {cat && <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-mist-700">{cat}</p>}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {list.map((s) => {
                        const pay = paymentLabel(s);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => pickService(s)}
                            className="card flex gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:border-steel/60 hover:shadow-pop"
                          >
                            {s.imageUrl && <img src={s.imageUrl} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />}
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold text-mist-100">{s.name}</span>
                              {s.description && <span className="mt-0.5 line-clamp-2 block text-xs text-mist-500">{s.description}</span>}
                              <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mist-300">
                                <span>⏱ {s.durationMin} min</span>
                                {config.showPrices && s.price > 0 && <span className="font-bold text-steel">{brl(s.price)}</span>}
                                {config.showPrices && s.price <= 0 && <span className="font-bold text-success">Grátis</span>}
                              </span>
                              {pay && <span className="mt-2 inline-block rounded-full bg-champagne/15 px-2 py-0.5 text-[11px] font-semibold text-champagne">{pay}</span>}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ------------------------------ 2. profissional ------------------------------ */}
        {step === "profissional" && service && (
          <section aria-label="Escolha quem vai atender">
            <h2 className="mb-3 font-display text-xl text-mist-100">Com quem você prefere?</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {config.allowAnyStaff && (
                <button type="button" onClick={() => pickStaff(ANY)} className="card flex items-center gap-3 p-4 text-left transition hover:border-steel/60 hover:shadow-pop">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-steel/15 text-xl">✨</span>
                  <span>
                    <span className="block font-semibold text-mist-100">Sem preferência</span>
                    <span className="block text-xs text-mist-500">Mostra todos os horários livres da equipe.</span>
                  </span>
                </button>
              )}
              {eligible.map((s) => (
                <button key={s.id} type="button" onClick={() => pickStaff(s.id)} className="card flex items-center gap-3 p-4 text-left transition hover:border-steel/60 hover:shadow-pop">
                  <Avatar staff={s} show={config.showStaffPhotos} />
                  <span className="min-w-0">
                    <span className="block font-semibold text-mist-100">{s.name}</span>
                    {s.role && <span className="block text-xs text-steel">{s.role}</span>}
                    {s.bio && <span className="line-clamp-2 block text-xs text-mist-500">{s.bio}</span>}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* ------------------------------ 3. data e hora ------------------------------ */}
        {step === "horario" && service && (
          <section aria-label="Escolha o dia e o horário">
            <h2 className="mb-1 font-display text-xl text-mist-100">Quando fica bom para você?</h2>
            <p className="mb-4 text-sm text-mist-500">
              {service.name} · {service.durationMin} min
              {staffChoice !== ANY && eligible.find((s) => s.id === staffChoice) ? ` · com ${eligible.find((s) => s.id === staffChoice)!.name}` : ""}
            </p>

            <MonthPicker
              month={month}
              onMonth={setMonth}
              selected={date}
              enabled={(d) => dayAllowed(d, config) && chosenStaff.some((s) => staffWorksOn(s, d))}
              onPick={(d) => {
                setDate(d);
                setTime("");
              }}
            />

            {date && (
              <div className="mt-5">
                <p className="mb-2 text-sm font-semibold text-mist-100 first-letter:uppercase">
                  {parseLocalDate(date).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}
                </p>
                {busyError ? (
                  <p className="text-sm text-danger">Não foi possível ver os horários agora. Tente de novo.</p>
                ) : !busy ? (
                  <p className="text-sm text-mist-500">Buscando horários livres…</p>
                ) : slots.length === 0 ? (
                  <p className="rounded-xl border border-ink-600 bg-ink-800 p-4 text-sm text-mist-500">Não há horários livres nesse dia. Escolha outra data.</p>
                ) : (
                  <div className="space-y-3">
                    {([
                      ["Manhã", (t: string) => t < "12:00"],
                      ["Tarde", (t: string) => t >= "12:00" && t < "18:00"],
                      ["Noite", (t: string) => t >= "18:00"],
                    ] as [string, (t: string) => boolean][]).map(([label, test]) => {
                      const list = slots.filter((s) => test(s.time));
                      if (!list.length) return null;
                      return (
                        <div key={label}>
                          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-mist-700">{label}</p>
                          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                            {list.map((s) => (
                              <button
                                key={s.time}
                                type="button"
                                onClick={() => setTime(s.time)}
                                aria-pressed={time === s.time}
                                className={`rounded-xl border px-2 py-2 text-sm font-semibold transition ${
                                  time === s.time ? "border-steel bg-steel text-on-diamond shadow-card" : "border-ink-600 bg-ink-800 text-mist-100 hover:border-steel/60"
                                }`}
                              >
                                {s.time}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {chosenSlot && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-steel/30 bg-steel/10 p-4">
                <p className="text-sm text-mist-100">
                  <span className="font-semibold">{dateBR(date)}</span> às <span className="font-semibold">{chosenSlot.time}</span>
                  {staffChoice === ANY && <span className="text-mist-500"> · com {chosenSlot.staff.name}</span>}
                </p>
                <button type="button" className="btn-primary" onClick={() => setStep("dados")}>
                  Continuar →
                </button>
              </div>
            )}
          </section>
        )}

        {/* ------------------------------ 4. dados ------------------------------ */}
        {step === "dados" && service && chosenSlot && (
          <section aria-label="Seus dados">
            <h2 className="mb-3 font-display text-xl text-mist-100">Quase lá! Seus dados</h2>

            <div className="card mb-4 space-y-1 p-4 text-sm">
              <Row k="Serviço" v={service.name} />
              <Row k="Com" v={chosenSlot.staff.name} />
              <Row k="Quando" v={`${dateBR(date)} · ${chosenSlot.time} às ${endTime(chosenSlot.time, service.durationMin)}`} />
              {config.showPrices && service.price > 0 && <Row k="Valor" v={brl(service.price)} />}
              {amountDueFor(service) > 0 && <Row k={service.paymentMode === "full" ? "Pagar agora" : "Sinal para garantir"} v={brl(amountDueFor(service))} strong />}
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="bk-name">Seu nome</label>
                <input id="bk-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Como podemos te chamar?" maxLength={80} />
              </div>
              <div>
                <label htmlFor="bk-phone">WhatsApp / telefone</label>
                <input id="bk-phone" value={phone} onChange={(e) => setPhone(formatPhone(e.target.value))} inputMode="tel" autoComplete="tel" placeholder="(00) 00000-0000" />
              </div>
              {config.askEmail && (
                <div>
                  <label htmlFor="bk-email">E-mail (opcional)</label>
                  <input id="bk-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={120} />
                </div>
              )}
              {config.askNotes && (
                <div>
                  <label htmlFor="bk-notes">Alguma observação? (opcional)</label>
                  <textarea id="bk-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={300} />
                </div>
              )}
            </div>

            {config.policy && <p className="mt-4 whitespace-pre-line rounded-xl bg-ink-700 p-3 text-xs text-mist-500">{config.policy}</p>}

            <button type="button" className="btn-primary mt-5 w-full !py-3 text-base" disabled={!dataValid || sending} onClick={submit}>
              {sending ? "Agendando…" : config.buttonLabel || "Confirmar agendamento"}
            </button>
            <p className="mt-2 text-center text-[11px] text-mist-700">Seus dados são usados só para este agendamento.</p>
          </section>
        )}

        {/* ------------------------------ 5. pronto ------------------------------ */}
        {step === "pronto" && done && (
          <section aria-live="polite" className="space-y-4">
            <div className="card p-6 text-center">
              <span className="icon-chip !h-14 !w-14 bg-success/15 text-success">
                <Icon name="check" size={28} />
              </span>
              <h2 className="mt-4 font-display text-2xl text-mist-100">{done.status === "confirmado" ? "Agendamento confirmado!" : "Pedido de agendamento enviado!"}</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-mist-500">
                {config.successMessage ||
                  (done.status === "confirmado"
                    ? `Tudo certo, ${done.clientName.split(" ")[0]}. Esperamos você!`
                    : `Obrigado, ${done.clientName.split(" ")[0]}. Assim que o estabelecimento confirmar, você será avisado.`)}
              </p>
              <p className="mt-4 inline-block rounded-lg bg-ink-700 px-3 py-1.5 text-xs text-mist-300">
                Código: <span className="font-mono text-sm font-bold tracking-widest text-mist-100">{done.code}</span>
              </p>
              <div className="mx-auto mt-4 max-w-sm space-y-1 text-left text-sm">
                <Row k="Serviço" v={done.serviceName} />
                <Row k="Com" v={done.staffName} />
                <Row k="Quando" v={`${dateBR(done.date)} · ${done.time} às ${endTime(done.time, done.durationMin)}`} />
                {config.address && <Row k="Onde" v={config.address} />}
                {config.showPrices && done.price > 0 && <Row k="Valor" v={brl(done.price)} />}
              </div>
            </div>

            {done.amountDue > 0 && <PixBlock config={config} amount={done.amountDue} code={done.code} copied={copied} setCopied={setCopied} done={done} />}

            <div className="flex flex-wrap justify-center gap-2">
              <a
                className="btn-secondary"
                target="_blank"
                rel="noreferrer"
                href={googleCalendarUrl({
                  title: `${done.serviceName} — ${config.title || data.panelName}`,
                  date: done.date,
                  time: done.time,
                  durationMin: done.durationMin,
                  details: `Código do agendamento: ${done.code}`,
                  location: config.address,
                })}
              >
                📅 Adicionar à minha agenda
              </a>
              {config.whatsapp && (
                <a
                  className="btn-secondary"
                  target="_blank"
                  rel="noreferrer"
                  href={whatsappLink(config.whatsapp, `Olá! Sou ${done.clientName} e fiz o agendamento ${done.code} (${done.serviceName}, ${dateBR(done.date)} às ${done.time}). Preciso de ajuda para remarcar ou cancelar.`)}
                >
                  💬 Remarcar ou cancelar
                </a>
              )}
              <button type="button" className="btn-ghost" onClick={reset}>
                Fazer outro agendamento
              </button>
            </div>
          </section>
        )}
      </main>

      <footer className="mx-auto max-w-3xl px-4 pb-8 pt-2 text-center text-[11px] text-mist-700">
        Agendamento online · <a className="underline" href={bookingPublicUrl(tenantId)}>{config.title || data.panelName}</a>
      </footer>
    </Shell>
  );
}

/* ---------------------------------- partes ---------------------------------- */

function Shell({ children, style }: { children: React.ReactNode; style: React.CSSProperties }) {
  return (
    <div style={style} className="min-h-screen bg-ink-900 font-body text-mist-100" data-booking-page>
      {children}
    </div>
  );
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-mist-500">{k}</span>
      <span className={`text-right ${strong ? "font-bold text-steel" : "font-medium text-mist-100"}`}>{v}</span>
    </div>
  );
}

function Avatar({ staff, show }: { staff: BookingStaff; show: boolean }) {
  if (show && staff.photoUrl) return <img src={staff.photoUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover" />;
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-steel/15 text-lg font-bold text-steel">{staff.name.trim().charAt(0).toUpperCase()}</span>
  );
}

function groupByCategory(list: BookingService[]): [string, BookingService[]][] {
  const map = new Map<string, BookingService[]>();
  list.forEach((s) => {
    const k = (s.category || "").trim();
    map.set(k, [...(map.get(k) || []), s]);
  });
  return [...map.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
}

function MonthPicker({
  month,
  onMonth,
  selected,
  enabled,
  onPick,
}: {
  month: string;
  onMonth: (m: string) => void;
  selected: string;
  enabled: (ymd: string) => boolean;
  onPick: (ymd: string) => void;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysIn = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: daysIn }, (_, i) => toYMD(new Date(y, m - 1, i + 1)))];
  while (cells.length % 7) cells.push(null);

  const shift = (d: number) => {
    const n = new Date(y, m - 1 + d, 1);
    onMonth(`${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`);
  };
  const today = todayYMD();
  const isCurrentMonth = today.startsWith(month);

  return (
    <div className="card p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" className="btn-ghost !px-3" onClick={() => shift(-1)} disabled={isCurrentMonth} aria-label="Mês anterior">
          ‹
        </button>
        <p className="font-semibold text-mist-100">
          {MONTHS[m - 1]} {y}
        </p>
        <button type="button" className="btn-ghost !px-3" onClick={() => shift(1)} aria-label="Próximo mês">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEK_SHORT.map((w, i) => (
          <span key={i} className="py-1 text-[11px] font-bold text-mist-700">
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const ok = enabled(d);
          const sel = d === selected;
          return (
            <button
              key={d}
              type="button"
              disabled={!ok}
              onClick={() => onPick(d)}
              aria-pressed={sel}
              aria-label={dateBR(d)}
              className={`aspect-square rounded-lg text-sm font-semibold transition ${
                sel ? "bg-steel text-on-diamond shadow-card" : ok ? "text-mist-100 hover:bg-steel/15" : "cursor-not-allowed text-mist-700/60 line-through decoration-transparent"
              } ${d === today && !sel ? "ring-1 ring-steel/50" : ""}`}
            >
              {Number(d.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PixBlock({
  config,
  amount,
  code,
  copied,
  setCopied,
  done,
}: {
  config: BookingConfig;
  amount: number;
  code: string;
  copied: boolean;
  setCopied: (v: boolean) => void;
  done: { clientName: string; serviceName: string; date: string; time: string };
}) {
  const pix = config.pix;
  const ready = pix?.enabled && pix.key.trim() && pix.beneficiary.trim();
  const payload = useMemo(
    () => (ready ? buildPixPayload({ keyType: pix.keyType, key: pix.key, beneficiary: pix.beneficiary, city: pix.city, amount, txid: code }) : ""),
    [ready, pix, amount, code]
  );

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sem permissão: a pessoa ainda pode selecionar o texto na caixa */
    }
  }

  return (
    <div className="card space-y-3 border-champagne/40 p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-lg text-mist-100">Pagamento para garantir o horário</h3>
        <span className="text-xl font-extrabold text-steel">{brl(amount)}</span>
      </div>
      {ready ? (
        <>
          <p className="text-sm text-mist-500">Pague por Pix. Em seguida, envie o comprovante pelo WhatsApp para o estabelecimento confirmar.</p>
          {pix.qrUrl && <img src={pix.qrUrl} alt="QR Code do Pix" className="mx-auto h-48 w-48 rounded-lg bg-white object-contain p-2" />}
          <div>
            <label htmlFor="pix-copy">Pix copia e cola</label>
            <textarea id="pix-copy" readOnly value={payload} rows={3} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={() => copy(payload)}>
              {copied ? "✓ Copiado!" : "Copiar código Pix"}
            </button>
            {config.whatsapp && (
              <a
                className="btn-secondary"
                target="_blank"
                rel="noreferrer"
                href={whatsappLink(config.whatsapp, `Olá! Sou ${done.clientName}. Segue o comprovante do pagamento (${brl(amount)}) do agendamento ${code} — ${done.serviceName}, ${dateBR(done.date)} às ${done.time}.`)}
              >
                Enviar comprovante
              </a>
            )}
          </div>
          <p className="text-[11px] text-mist-700">
            Favorecido: {pix.beneficiary}. {pix.instructions || ""}
          </p>
        </>
      ) : (
        <p className="text-sm text-mist-500">O estabelecimento vai combinar a forma de pagamento com você pelo contato informado.</p>
      )}
    </div>
  );
}
