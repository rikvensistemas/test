import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { DrillDown, DrillDownModal } from "../../components/DrillDownModal";
import { PeriodFilter, usePeriod } from "../../components/PeriodFilter";
import { QuickNav } from "../../components/QuickNav";
import { StatCard } from "../../components/StatCard";
import { EmptyState, Pill } from "../../components/ui";
import { useAuth } from "../../hooks/useAuth";
import { useSegmentPayments } from "../../hooks/useSegmentPayments";
import { AppointmentService } from "../../services/AppointmentService";
import { PatientService } from "../../services/PatientService";
import { AppointmentStatus, APPOINTMENT_STATUS_LABELS, Patient } from "../../types";
import { dateBR, parseLocalDate, todayYMD } from "../../utils/dates";
import { endTime } from "../../utils/scheduling";
import { brl, round2 } from "../../utils/segmentPayments";
import { APPOINTMENT_TONE } from "../../utils/statusTones";

export default function ClinicDashboard() {
  const navigate = useNavigate();
  const [drill, setDrill] = useState<DrillDown | null>(null);
  const per = usePeriod();
  const go = (to: string) => () => navigate(to);
  const { user, can } = useAuth();
  const { appointments, payments } = useSegmentPayments("clinica");
  const [patients, setPatients] = useState<Patient[]>([]);

  useEffect(() => PatientService.subscribeAll(setPatients), []);

  const today = todayYMD();
  const month = today.slice(0, 7);

  const data = useMemo(() => {
    const live = appointments.filter((a) => a.status !== "cancelado");
    const todayList = live.filter((a) => a.date === today).sort((a, b) => a.time.localeCompare(b.time));
    const upcoming = live
      .filter((a) => a.date > today && a.status !== "faltou")
      .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
      .slice(0, 6);
    const waiting = todayList.filter((a) => a.status === "agendado" || a.status === "confirmado").length;
    const done = todayList.filter((a) => a.status === "concluido").length;
    const receivedMonth = round2(payments.filter((p) => per.has(p.date)).reduce((s, p) => s + p.amount, 0));
    const toReceive = round2(
      appointments
        .filter((a) => a.status === "concluido" || a.status === "em_atendimento")
        .reduce((s, a) => s + Math.max(0, (a.price || 0) - (a.discount || 0) - (a.amountPaid || 0)), 0)
    );
    const missedMonth = appointments.filter((a) => a.status === "faltou" && per.has(a.date)).length;
    return { todayList, upcoming, waiting, done, receivedMonth, toReceive, missedMonth };
  }, [appointments, payments, today, month, per.start, per.end]);

  const showAppts = (title: string, list: typeof appointments) => () => setDrill({ title, subtitle: `${list.length} consulta(s)`, rows: list.map((a) => ({
    label: a.patientName, sub: `${dateBR(a.date)} ${a.time} · ${a.serviceName} · ${a.staffName} · ${APPOINTMENT_STATUS_LABELS[a.status]}`,
    value: can("financial", "view") ? brl(a.price) : "", openLabel: "Ver na agenda", onOpen: go(`/consultas?data=${a.date}`),
    onOpenSecondary: can("patients", "view") ? { label: "Paciente", onClick: go(`/pacientes?paciente=${a.patientId}`) } : undefined,
  })) });
  const showReceived = () => { const list = payments.filter((p) => per.has(p.date)); setDrill({ title: `Recebido ${per.label}`, subtitle: `${list.length} pagamento(s) · total ${brl(data.receivedMonth)}`, rows: list.map((p) => ({ label: `${p.who} · ${p.what}`, sub: dateBR(p.date), value: brl(p.amount), onOpen: go("/financeiro") })) }); };
  const firstName = (user?.name || "").split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader title={`Olá${firstName ? `, ${firstName}` : ""}`} subtitle="Veja como está o dia na clínica." icon="stethoscope">
        {can("appointments", "create") && (
          <button className="btn-primary" onClick={() => navigate("/consultas?novo=1")}>
            <span aria-hidden="true">+</span> Nova consulta
          </button>
        )}
        {can("patients", "create") && (
          <button className="btn-secondary" onClick={() => navigate("/pacientes?novo=1")}>
            Novo paciente
          </button>
        )}
      </PageHeader>

      <QuickNav items={[["appointments","/consultas","calendar","Consultas","Agendar e atender"],["patients","/pacientes","users","Pacientes","Fichas e prontuários"],["staff","/profissionais","stethoscope","Profissionais","Equipe"],["catalog","/procedimentos","tag","Procedimentos","Valores e fotos"]]} />
      <PeriodFilter p={per} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Consultas hoje" value={data.todayList.length} tone="steel" icon="calendar" hint={`${data.done} concluída(s)`} onClick={showAppts("Consultas hoje", data.todayList)} />
        <StatCard label="Aguardando atendimento" value={data.waiting} tone={data.waiting > 0 ? "champagne" : "neutral"} icon="clock" hint="Agendadas ou confirmadas hoje" onClick={showAppts("Aguardando atendimento", data.todayList.filter((a) => a.status === "agendado" || a.status === "confirmado"))} />
        <StatCard label="Pacientes" value={patients.length} tone="neutral" icon="users" hint="Cadastrados" onClick={can("patients", "view") ? () => navigate("/pacientes") : undefined} />
        {can("financial", "view") ? (
          <StatCard label={`Recebido ${per.label}`} value={brl(data.receivedMonth)} tone="success" icon="coins" hint={data.toReceive > 0 ? `${brl(data.toReceive)} a receber` : "Nada pendente"} onClick={showReceived} />
        ) : (
          <StatCard label="Faltas no período" value={data.missedMonth} tone={data.missedMonth > 0 ? "warn" : "neutral"} icon="alert" />
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card" aria-label="Agenda de hoje">
          <header className="flex items-center justify-between gap-3 border-b border-ink-600 px-4 py-3">
            <h2 className="font-display text-lg text-mist-100">Agenda de hoje</h2>
            <button className="text-sm font-semibold text-steel hover:underline" onClick={() => navigate("/consultas")}>
              Abrir agenda →
            </button>
          </header>
          {data.todayList.length === 0 ? (
            <EmptyState icon="calendar" title="Nenhuma consulta hoje" text="Quando houver agendamentos para hoje, eles aparecem aqui em ordem de horário." />
          ) : (
            <ul className="divide-y divide-ink-600">
              {data.todayList.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                  <div className="w-16 shrink-0">
                    <p className="font-display text-lg leading-none text-mist-100">{a.time}</p>
                    <p className="text-[11px] text-mist-500">até {endTime(a.time, a.durationMin)}</p>
                  </div>
                  <div role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.click()} onClick={showAppts(a.patientName, [a])} className="cursor-pointer min-w-0 flex-1 basis-40">
                    <p className="truncate font-semibold text-mist-100">{a.patientName}</p>
                    <p className="truncate text-xs text-mist-500">
                      {a.serviceName} · {a.staffName}
                    </p>
                  </div>
                  {can("appointments", "edit") ? (
                    <select
                      aria-label={`Situação de ${a.patientName}`}
                      className="!w-auto !py-1.5 text-xs"
                      value={a.status}
                      onChange={(e) => AppointmentService.setStatus(a.id, e.target.value as AppointmentStatus)}
                    >
                      {Object.entries(APPOINTMENT_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Pill tone={APPOINTMENT_TONE[a.status]}>{APPOINTMENT_STATUS_LABELS[a.status]}</Pill>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-label="Próximas consultas">
          <header className="border-b border-ink-600 px-4 py-3">
            <h2 className="font-display text-lg text-mist-100">Próximas consultas</h2>
          </header>
          {data.upcoming.length === 0 ? (
            <EmptyState icon="clock" title="Nada marcado para os próximos dias" />
          ) : (
            <ul className="divide-y divide-ink-600">
              {data.upcoming.map((a) => (
                <li key={a.id}>
                  <button className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-ink-700/60" onClick={showAppts(a.patientName, [a])}>
                    <span className="w-14 shrink-0 text-center">
                      <span className="block text-xs font-bold uppercase text-steel">
                        {parseLocalDate(a.date).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}
                      </span>
                      <span className="block text-sm text-mist-100">{dateBR(a.date).slice(0, 5)}</span>
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-mist-100">{a.patientName}</span>
                      <span className="block truncate text-xs text-mist-500">
                        {a.time} · {a.serviceName}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <DrillDownModal drillDown={drill} onClose={() => setDrill(null)} />
    </div>
  );
}
