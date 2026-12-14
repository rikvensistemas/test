import React from "react";
import { Booking, BookingStaff } from "../../types";
import { BookingActionHandler, BookingCard } from "./BookingCard";

interface Props {
  bookings: Booking[];
  staff: BookingStaff[];
  /** Mostra só essa pessoa (filtro da agenda). */
  onlyStaffId?: string;
  colorOf: (staffId: string) => string;
  busyId: string | null;
  canEdit: boolean;
  canDelete: boolean;
  onAction: BookingActionHandler;
}

/** O dia em colunas: uma por profissional, para ver de relance quem está livre. */
export function DayColumns({ bookings, staff, onlyStaffId, colorOf, busyId, canEdit, canDelete, onAction }: Props) {
  // Colunas = equipe ativa + quem tem agendamento no dia (mesmo que tenha sido desativado depois).
  const withBookings = new Set(bookings.map((b) => b.staffId));
  const people = staff
    .filter((s) => (s.active || withBookings.has(s.id)) && (!onlyStaffId || s.id === onlyStaffId))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {people.map((p) => {
        const list = bookings.filter((b) => b.staffId === p.id);
        return (
          <section key={p.id} className="min-w-[290px] flex-1" aria-label={`Agenda de ${p.name}`}>
            <header className="mb-2 flex items-center gap-2 rounded-xl border border-ink-600 bg-ink-800 px-3 py-2">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: colorOf(p.id) }} aria-hidden="true" />
              <p className="min-w-0 flex-1 truncate text-sm font-bold text-mist-100">{p.name}</p>
              <span className="text-xs text-mist-500">{list.length === 0 ? "livre" : `${list.length} agend.`}</span>
            </header>
            {list.length === 0 ? (
              <p className="rounded-xl border border-dashed border-ink-600 px-3 py-6 text-center text-xs text-mist-500">Nenhum agendamento neste dia.</p>
            ) : (
              <ul className="space-y-3">
                {list.map((b) => (
                  <BookingCard key={b.id} booking={b} compact color={colorOf(b.staffId)} busy={busyId === b.id} canEdit={canEdit} canDelete={canDelete} onAction={onAction} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
