import {
  CollectionReference,
  DocumentReference,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import { LEGACY_TENANT_ID, tcol, tcolFor, tdoc, tdocFor } from "../firebase/tenant";
import { Booking, BookingConfig, BookingService as ServiceItem, BookingStaff, BookingStatus, SegmentPayment } from "../types";
import { cellsFor, mergeBookingConfig, slotDocId } from "../utils/booking";
import { round2, sumPayments } from "../utils/segmentPayments";
import { clean, makeCrud } from "./crud";

/** Tira `undefined` de objetos e listas aninhados (o Firestore recusa esse valor). */
function deepClean<T>(value: T): T {
  if (Array.isArray(value)) return value.map(deepClean) as unknown as T;
  if (value && typeof value === "object" && !(value as any).toDate) {
    const out: Record<string, any> = {};
    Object.entries(value as any).forEach(([k, v]) => {
      if (v !== undefined) out[k] = deepClean(v);
    });
    return out as T;
  }
  return value;
}

export const SLOT_TAKEN = "SLOT_TAKEN";

/** Células de um agendamento, com o caminho de cada documento. */
function slotRefs(slotsCol: () => CollectionReference, b: { staffId: string; date: string; time: string; durationMin: number; bufferMin: number }) {
  return cellsFor(b.time, b.durationMin, b.bufferMin).map((cell) => ({
    cell,
    ref: doc(slotsCol(), slotDocId(b.staffId, b.date, cell)),
  }));
}

/** Slots que passam a estar livres / ocupados ao trocar de horário (ignora os que se repetem). */
async function writeBookingWithSlots(opts: {
  bookingRef: DocumentReference;
  slotsCol: () => CollectionReference;
  /** Agendamento antigo (a ocupação dele é liberada). */
  previous?: { staffId: string; date: string; time: string; durationMin: number; bufferMin: number } | null;
  /** Novo agendamento (a ocupação dele é criada). null = só liberar. */
  next?: { staffId: string; date: string; time: string; durationMin: number; bufferMin: number } | null;
  bookingId: string;
  write: (tx: any) => void;
}) {
  const oldRefs = opts.previous ? slotRefs(opts.slotsCol, opts.previous) : [];
  const newRefs = opts.next ? slotRefs(opts.slotsCol, opts.next) : [];
  const oldPaths = new Set(oldRefs.map((r) => r.ref.path));
  const newPaths = new Set(newRefs.map((r) => r.ref.path));

  await runTransaction(db, async (tx) => {
    // 1) Leituras primeiro (regra do Firestore): os horários novos precisam estar livres.
    for (const r of newRefs) {
      if (oldPaths.has(r.ref.path)) continue;
      const snap = await tx.get(r.ref);
      if (snap.exists()) throw new Error(SLOT_TAKEN);
    }
    // 2) Escritas.
    opts.write(tx);
    oldRefs.forEach((r) => {
      if (!newPaths.has(r.ref.path)) tx.delete(r.ref);
    });
    if (opts.next) {
      newRefs.forEach((r) => {
        if (oldPaths.has(r.ref.path)) return;
        tx.set(r.ref, { staffId: opts.next!.staffId, date: opts.next!.date, cell: r.cell, bookingId: opts.bookingId });
      });
    }
  });
}

const FREES_SLOT: BookingStatus[] = ["cancelado", "faltou"];
export const bookingFreesSlot = (s: BookingStatus) => FREES_SLOT.includes(s);

const shape = (b: Pick<Booking, "staffId" | "date" | "time" | "durationMin" | "bufferMin">) => ({
  staffId: b.staffId,
  date: b.date,
  time: b.time,
  durationMin: b.durationMin,
  bufferMin: b.bufferMin || 0,
});

/* ============================== painel (com login) ============================== */

const serviceCrud = makeCrud<ServiceItem>("bookingServices", "name");
const staffCrud = makeCrud<BookingStaff>("bookingStaff", "name");

export const BookingConfigService = {
  subscribe(callback: (cfg: BookingConfig | null) => void) {
    return onSnapshot(tdoc("bookingConfig", "main"), (snap) => callback(snap.exists() ? mergeBookingConfig(snap.data() as any) : null));
  },
  async save(cfg: BookingConfig) {
    await setDoc(tdoc("bookingConfig", "main"), { ...deepClean(cfg), updatedAt: serverTimestamp() });
  },
};

export const BookingServiceTypes = {
  ...serviceCrud,
  create: (data: Omit<ServiceItem, "id" | "createdAt" | "updatedAt">) => serviceCrud.create(deepClean(data)),
  update: (id: string, data: Partial<ServiceItem>) => serviceCrud.update(id, deepClean(data)),
};

export const BookingStaffService = {
  ...staffCrud,
  create: (data: Omit<BookingStaff, "id" | "createdAt" | "updatedAt">) => staffCrud.create(deepClean(data)),
  update: (id: string, data: Partial<BookingStaff>) => staffCrud.update(id, deepClean(data)),
  /** Quem já tem agendamentos não pode sumir do histórico — só desativar. */
  async remove(id: string) {
    const used = await getDocs(query(tcol("bookings"), where("staffId", "==", id)));
    if (!used.empty) throw new Error("Esta pessoa já tem agendamentos registrados e não pode ser excluída. Desative-a para tirá-la da página.");
    await staffCrud.remove(id);
  },
};

export type NewBooking = Omit<Booking, "id" | "createdAt" | "updatedAt" | "payments" | "amountPaid">;

export const BookingsService = {
  subscribeAll(callback: (rows: Booking[]) => void) {
    return onSnapshot(query(tcol("bookings"), orderBy("date", "desc")), (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as Booking[]);
    });
  },

  /** Horários ocupados de um dia (todas as pessoas), no painel. */
  async busyCells(date: string): Promise<Record<string, Set<string>>> {
    return readBusy(() => tcol("bookingSlots"), date);
  },

  /** Agendamento criado pelo próprio painel (cliente que ligou ou chegou no balcão). */
  async createManual(data: NewBooking): Promise<string> {
    const bookingRef = doc(tcol("bookings"));
    await writeBookingWithSlots({
      bookingRef,
      slotsCol: () => tcol("bookingSlots"),
      next: shape(data),
      bookingId: bookingRef.id,
      write: (tx) => tx.set(bookingRef, { ...clean(data as any), payments: [], amountPaid: 0, createdAt: serverTimestamp() }),
    });
    return bookingRef.id;
  },

  /** Muda dia, hora ou pessoa; libera os horários antigos e ocupa os novos. */
  async reschedule(b: Booking, to: { staffId: string; staffName: string; date: string; time: string }) {
    const ref = tdoc("bookings", b.id);
    const keeps = !bookingFreesSlot(b.status);
    await writeBookingWithSlots({
      bookingRef: ref,
      slotsCol: () => tcol("bookingSlots"),
      previous: keeps ? shape(b) : null,
      next: keeps ? shape({ ...b, ...to }) : null,
      bookingId: b.id,
      write: (tx) => tx.update(ref, { ...to, updatedAt: serverTimestamp() }),
    });
  },

  /** Cancelar/faltou libera o horário; voltar a ativo ocupa de novo (se ainda estiver livre). */
  async setStatus(b: Booking, status: BookingStatus) {
    const ref = tdoc("bookings", b.id);
    const wasFree = bookingFreesSlot(b.status);
    const willBeFree = bookingFreesSlot(status);
    await writeBookingWithSlots({
      bookingRef: ref,
      slotsCol: () => tcol("bookingSlots"),
      previous: !wasFree && willBeFree ? shape(b) : null,
      next: wasFree && !willBeFree ? shape(b) : null,
      bookingId: b.id,
      write: (tx) => tx.update(ref, { status, updatedAt: serverTimestamp() }),
    });
  },

  async addPayment(b: Booking, payment: SegmentPayment) {
    const payments = [...(b.payments || []), payment];
    await this.savePayments(b, payments);
  },

  async removePayment(b: Booking, paymentId: string) {
    await this.savePayments(b, (b.payments || []).filter((p) => p.id !== paymentId));
  },

  async savePayments(b: Booking, payments: SegmentPayment[]) {
    const amountPaid = round2(sumPayments(payments));
    const due = b.amountDue || 0;
    const paymentStatus = due <= 0 && amountPaid <= 0 ? "nao_exigido" : amountPaid >= due && amountPaid > 0 ? "pago" : "pendente";
    // Pagou o que era exigido: o horário que estava "aguardando" já pode ser confirmado.
    const status = b.status === "pendente" && paymentStatus === "pago" ? "confirmado" : b.status;
    await setDoc(tdoc("bookings", b.id), { payments, amountPaid, paymentStatus, status, updatedAt: serverTimestamp() }, { merge: true });
  },

  async setPaymentStatus(b: Booking, paymentStatus: Booking["paymentStatus"]) {
    await setDoc(tdoc("bookings", b.id), { paymentStatus, updatedAt: serverTimestamp() }, { merge: true });
  },

  async setNotes(id: string, notes: string) {
    await setDoc(tdoc("bookings", id), { notes, updatedAt: serverTimestamp() }, { merge: true });
  },

  /** Exclui de vez (só gerente/admin — as regras do banco conferem). */
  async remove(b: Booking) {
    const ref = tdoc("bookings", b.id);
    const keeps = !bookingFreesSlot(b.status);
    await writeBookingWithSlots({
      bookingRef: ref,
      slotsCol: () => tcol("bookingSlots"),
      previous: keeps ? shape(b) : null,
      next: null,
      bookingId: b.id,
      write: (tx) => tx.delete(ref),
    });
  },
};

async function readBusy(slotsCol: () => CollectionReference, date: string): Promise<Record<string, Set<string>>> {
  const snap = await getDocs(query(slotsCol(), where("date", "==", date)));
  const out: Record<string, Set<string>> = {};
  snap.forEach((d) => {
    const s = d.data() as { staffId: string; cell: string };
    (out[s.staffId] ||= new Set()).add(s.cell);
  });
  return out;
}

/* ====================== página pública (sem login, link externo) ====================== */

export interface PublicBookingData {
  tenantId: string;
  panelName: string;
  /** Logo cadastrada no painel da empresa (usada quando a página não tem uma logo própria). */
  panelLogoUrl?: string;
  config: BookingConfig;
  services: ServiceItem[];
  staff: BookingStaff[];
}

export type PublicLoadResult = { status: "ok"; data: PublicBookingData } | { status: "notfound" } | { status: "off"; panelName: string };

export const PublicBookingService = {
  async load(tenantId: string): Promise<PublicLoadResult> {
    let panelName = "";
    let panelLogoUrl = "";
    if (tenantId !== LEGACY_TENANT_ID) {
      const t = await getDoc(doc(db, "tenants", tenantId));
      if (!t.exists()) return { status: "notfound" };
      const meta = t.data() as any;
      panelName = meta.panelName || "";
      panelLogoUrl = meta.logoUrl || "";
      if (meta.suspended) return { status: "off", panelName };
    }
    const cfgSnap = await getDoc(tdocFor(tenantId, "bookingConfig", "main"));
    if (!cfgSnap.exists()) return { status: "off", panelName };
    const config = mergeBookingConfig(cfgSnap.data() as any, panelName);
    if (!config.enabled) return { status: "off", panelName: config.title || panelName };

    const [svc, stf] = await Promise.all([getDocs(tcolFor(tenantId, "bookingServices")), getDocs(tcolFor(tenantId, "bookingStaff"))]);
    const services = (svc.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as ServiceItem[])
      .filter((s) => s.active)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
    const staff = (stf.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as BookingStaff[])
      .filter((s) => s.active)
      .sort((a, b) => a.name.localeCompare(b.name));
    return { status: "ok", data: { tenantId, panelName: panelName || config.title, panelLogoUrl: panelLogoUrl || undefined, config, services, staff } };
  },

  busyCells(tenantId: string, date: string) {
    return readBusy(() => tcolFor(tenantId, "bookingSlots"), date);
  },

  /** Cria o agendamento e ocupa os horários, tudo de uma vez. Falha se alguém pegou o horário antes. */
  async create(tenantId: string, data: NewBooking): Promise<string> {
    const bookingRef = doc(tcolFor(tenantId, "bookings"));
    await writeBookingWithSlots({
      bookingRef,
      slotsCol: () => tcolFor(tenantId, "bookingSlots"),
      next: shape(data),
      bookingId: bookingRef.id,
      write: (tx) => tx.set(bookingRef, { ...clean(data as any), payments: [], amountPaid: 0, createdAt: serverTimestamp() }),
    });
    return bookingRef.id;
  },
};
