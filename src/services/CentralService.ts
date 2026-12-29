import { getFunctions, httpsCallable } from "firebase/functions";
import { sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from "firebase/auth";
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "../firebase/firebaseConfig";
import { slugify } from "../firebase/tenant";
import { NicheId } from "../utils/niches";
import { SegmentId } from "../utils/segments";
import { computePaidUntil, computeTrialEnd } from "../utils/trial";
import { AuthService, SUPPORT_KEY, loginLookupKey } from "./AuthService";
import { PlatformConfigService } from "./PlatformConfigService";
import { TenantService } from "./TenantService";

/** Dados PRIVADOS do painel, só da Central (platformMeta/{código}). */
export interface PanelMeta {
  notes: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  /** Mensalidade combinada, em reais (para estimar a receita recorrente). */
  monthlyPrice: number | null;
}
export const EMPTY_META: PanelMeta = { notes: "", contactName: "", contactPhone: "", contactEmail: "", monthlyPrice: null };

export interface PanelRow {
  id: string;
  panelName: string;
  segment: string;
  niche: string;
  plan: "trial" | "active";
  suspended: boolean;
  trialEndsAt: Date | null;
  /** Assinatura paga até (vazio = sem vencimento). */
  paidUntil: Date | null;
  createdAt: Date | null;
  meta: PanelMeta;
}

export interface LogEntry {
  id: string;
  tenantId: string;
  action: string;
  detail: string;
  by: string;
  at: Date | null;
}

export type PaymentMethod = "pix" | "cartao" | "boleto" | "dinheiro" | "outro";
export const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "pix", label: "Pix" },
  { id: "cartao", label: "Cartão" },
  { id: "boleto", label: "Boleto" },
  { id: "dinheiro", label: "Dinheiro" },
  { id: "outro", label: "Outro" },
];

export interface PaymentEntry {
  id: string;
  tenantId: string;
  panelName: string;
  amount: number;
  method: PaymentMethod;
  months: number;
  note: string;
  paidAt: Date | null;
  by: string;
}

export interface PanelUsage {
  users: { id: string; name: string; email: string; loginUsername: string; role: string; active: boolean }[];
  counts: { label: string; value: number | null }[];
}

/** Coleções que ficam dentro de tenants/{código}. */
const SUBCOLLECTIONS = [
  "orders", "clients", "products", "companySettings", "contractSettings",
  "withdrawalSettings", "logs", "payments", "expenses", "cashFlow", "reports",
  "notifications", "productHistory", "customerCredits", "calendarEvents", "invoices", "users",
  // clínica
  "patients", "appointments", "medicalRecords",
  // oficina
  "vehicles", "parts", "serviceOrders",
  // loja
  "storeProducts", "sales",
  // clínica e oficina
  "staff", "services",
  // agendamentos com clientes (todos os sistemas)
  "bookingConfig", "bookingServices", "bookingStaff", "bookings", "bookingSlots",
];

const toDate = (v: any): Date | null => (v && typeof v.toDate === "function" ? v.toDate() : null);

function parseMeta(x: any): PanelMeta {
  return {
    notes: typeof x?.notes === "string" ? x.notes : "",
    contactName: typeof x?.contactName === "string" ? x.contactName : "",
    contactPhone: typeof x?.contactPhone === "string" ? x.contactPhone : "",
    contactEmail: typeof x?.contactEmail === "string" ? x.contactEmail : "",
    monthlyPrice: typeof x?.monthlyPrice === "number" ? x.monthlyPrice : null,
  };
}

function randomPassword(length = 10) {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export const CentralService = {
  /** Entra com e-mail e senha e confere se a conta é dona da plataforma. */
  async login(email: string, password: string) {
    let cred;
    try {
      cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch {
      throw new Error("E-mail ou senha inválidos.");
    }
    if (!(await AuthService.isPlatformAdmin(cred.user.uid))) {
      await signOut(auth);
      throw new Error("Esta conta não tem acesso à central.");
    }
    sessionStorage.removeItem(SUPPORT_KEY);
  },

  async listPanels(): Promise<PanelRow[]> {
    const [snap, metaSnap] = await Promise.all([getDocs(collection(db, "tenants")), getDocs(collection(db, "platformMeta")).catch(() => null)]);
    const metas = new Map<string, PanelMeta>();
    metaSnap?.docs.forEach((d) => metas.set(d.id, parseMeta(d.data())));
    return snap.docs
      .map((d) => {
        const x = d.data() as any;
        return {
          id: d.id,
          panelName: x.panelName || d.id,
          segment: x.segment || "locacao",
          niche: x.niche || "",
          plan: x.plan === "active" ? "active" : "trial",
          suspended: x.suspended === true,
          trialEndsAt: toDate(x.trialEndsAt),
          paidUntil: toDate(x.paidUntil),
          createdAt: toDate(x.createdAt),
          meta: metas.get(d.id) ?? { ...EMPTY_META },
        } as PanelRow;
      })
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  },

  /** Quem fez a ação, para o histórico. */
  actor(): string {
    return auth.currentUser?.email || "central";
  },

  /** Registra no histórico. Nunca derruba a ação principal se o registro falhar. */
  async log(tenantId: string, action: string, detail = "") {
    try {
      await addDoc(collection(db, "platformLog"), { tenantId, action, detail: detail.slice(0, 300), by: this.actor(), at: serverTimestamp() });
    } catch {
      /* o histórico é um extra: se falhar, a ação já foi feita */
    }
  },

  async listLog(tenantId?: string, max = 60): Promise<LogEntry[]> {
    const q = tenantId
      ? query(collection(db, "platformLog"), where("tenantId", "==", tenantId))
      : query(collection(db, "platformLog"), orderBy("at", "desc"), limit(max));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data() as any;
        return { id: d.id, tenantId: x.tenantId || "", action: x.action || "", detail: x.detail || "", by: x.by || "", at: toDate(x.at) } as LogEntry;
      })
      .sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0))
      .slice(0, max);
  },

  async setSuspended(row: PanelRow, suspended: boolean) {
    await updateDoc(doc(db, "tenants", row.id), { suspended });
    await this.log(row.id, suspended ? "desativado" : "ativado");
  },

  // ---------------------------------------------------------------- teste grátis

  /**
   * Soma (ou tira, com número negativo) dias do teste. O painel volta a ser
   * "em teste". Se o resultado cair no passado, o teste fica encerrado.
   */
  async adjustTrial(row: PanelRow, deltaDays: number, note = "") {
    if (!Number.isFinite(deltaDays) || deltaDays === 0) throw new Error("Informe quantos dias somar ou tirar.");
    const end = computeTrialEnd(row.plan === "trial" ? row.trialEndsAt : null, deltaDays);
    await updateDoc(doc(db, "tenants", row.id), { plan: "trial", trialEndsAt: Timestamp.fromDate(end) });
    await this.log(row.id, "teste_ajustado", `${deltaDays > 0 ? "+" : ""}${deltaDays} dia(s) · novo fim: ${end.toLocaleDateString("pt-BR")}${note ? " · " + note : ""}`);
    return end;
  },

  /** Define uma data exata para o fim do teste. */
  async setTrialEnd(row: PanelRow, end: Date, note = "") {
    await updateDoc(doc(db, "tenants", row.id), { plan: "trial", trialEndsAt: Timestamp.fromDate(end) });
    await this.log(row.id, "teste_data", `fim definido para ${end.toLocaleDateString("pt-BR")}${note ? " · " + note : ""}`);
  },

  /** Encerra o teste agora (o painel é bloqueado no próximo acesso). */
  async endTrialNow(row: PanelRow) {
    await updateDoc(doc(db, "tenants", row.id), { plan: "trial", trialEndsAt: Timestamp.fromMillis(Date.now() - 1000) });
    await this.log(row.id, "teste_encerrado", "encerrado manualmente");
  },

  // ---------------------------------------------------------------- assinatura

  /** Marca como assinante. Com `months`, já define a validade; sem, fica sem vencimento. */
  async activate(row: PanelRow, months?: number) {
    const patch: Record<string, unknown> = { plan: "active" };
    if (months && months > 0) patch.paidUntil = Timestamp.fromDate(computePaidUntil(row.paidUntil, months));
    await updateDoc(doc(db, "tenants", row.id), patch);
    await this.log(row.id, "assinante", months ? `ativado por ${months} mês(es)` : "ativado sem vencimento");
  },

  /** Renova a assinatura somando meses a partir da validade (ou de hoje, se já venceu). */
  async renewSubscription(row: PanelRow, months: number) {
    const until = computePaidUntil(row.paidUntil, months);
    await updateDoc(doc(db, "tenants", row.id), { plan: "active", paidUntil: Timestamp.fromDate(until) });
    await this.log(row.id, "assinatura_renovada", `+${months} mês(es) · válida até ${until.toLocaleDateString("pt-BR")}`);
    return until;
  },

  /** Define a validade exata da assinatura (ou remove, com null = sem vencimento). */
  async setPaidUntil(row: PanelRow, date: Date | null) {
    await updateDoc(doc(db, "tenants", row.id), { plan: "active", paidUntil: date ? Timestamp.fromDate(date) : null });
    await this.log(row.id, "assinatura_data", date ? `válida até ${date.toLocaleDateString("pt-BR")}` : "sem vencimento");
  },

  /** Volta o painel para teste, com N dias a partir de hoje. */
  async backToTrial(row: PanelRow, days: number) {
    const end = new Date(Date.now() + days * 86_400_000);
    await updateDoc(doc(db, "tenants", row.id), { plan: "trial", trialEndsAt: Timestamp.fromDate(end) });
    await this.log(row.id, "voltou_teste", `${days} dia(s) · até ${end.toLocaleDateString("pt-BR")}`);
  },

  /** Registra um pagamento recebido por fora (Pix, cartão...) e já renova a assinatura. */
  async registerPayment(row: PanelRow, input: { amount: number; method: PaymentMethod; months: number; note?: string }) {
    if (!(input.amount > 0)) throw new Error("Informe o valor recebido.");
    if (!(input.months >= 0)) throw new Error("Meses inválidos.");
    const until = input.months > 0 ? computePaidUntil(row.paidUntil, input.months) : null;
    const batch = writeBatch(db);
    batch.set(doc(collection(db, "platformPayments")), {
      tenantId: row.id,
      panelName: row.panelName,
      amount: Math.round(input.amount * 100) / 100,
      method: input.method,
      months: input.months,
      note: (input.note || "").slice(0, 200),
      paidAt: serverTimestamp(),
      by: this.actor(),
    });
    batch.update(doc(db, "tenants", row.id), until ? { plan: "active", paidUntil: Timestamp.fromDate(until) } : { plan: "active" });
    await batch.commit();
    await this.log(
      row.id,
      "pagamento",
      `R$ ${input.amount.toFixed(2).replace(".", ",")} via ${input.method}${until ? ` · válida até ${until.toLocaleDateString("pt-BR")}` : ""}`
    );
    return until;
  },

  async listPayments(opts: { tenantId?: string; since?: Date; max?: number } = {}): Promise<PaymentEntry[]> {
    let q = query(collection(db, "platformPayments"));
    if (opts.tenantId) q = query(collection(db, "platformPayments"), where("tenantId", "==", opts.tenantId));
    else if (opts.since) q = query(collection(db, "platformPayments"), where("paidAt", ">=", Timestamp.fromDate(opts.since)));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data() as any;
        return {
          id: d.id,
          tenantId: x.tenantId || "",
          panelName: x.panelName || x.tenantId || "",
          amount: Number(x.amount) || 0,
          method: (x.method || "outro") as PaymentMethod,
          months: Number(x.months) || 0,
          note: x.note || "",
          paidAt: toDate(x.paidAt),
          by: x.by || "",
        } as PaymentEntry;
      })
      .sort((a, b) => (b.paidAt?.getTime() ?? 0) - (a.paidAt?.getTime() ?? 0))
      .slice(0, opts.max ?? 200);
  },

  // ---------------------------------------------------------------- dados do painel

  async saveMeta(row: PanelRow, meta: PanelMeta) {
    const clean: PanelMeta = {
      notes: meta.notes.slice(0, 2000),
      contactName: meta.contactName.trim().slice(0, 80),
      contactPhone: meta.contactPhone.trim().slice(0, 30),
      contactEmail: meta.contactEmail.trim().slice(0, 120),
      monthlyPrice: meta.monthlyPrice !== null && meta.monthlyPrice >= 0 ? Math.round(meta.monthlyPrice * 100) / 100 : null,
    };
    await setDoc(doc(db, "platformMeta", row.id), { ...clean, updatedAt: serverTimestamp() }, { merge: true });
    await this.log(row.id, "dados_editados", "contato/observações atualizados");
    return clean;
  },

  async rename(row: PanelRow, name: string) {
    const clean = name.trim().slice(0, 60);
    if (!clean) throw new Error("Informe o nome do painel.");
    await updateDoc(doc(db, "tenants", row.id), { panelName: clean });
    await this.log(row.id, "renomeado", `"${row.panelName}" → "${clean}"`);
  },

  /** Usuários do painel e quanto ele já foi usado (contagens baratas, sem baixar os dados). */
  async getUsage(row: PanelRow): Promise<PanelUsage> {
    const usersSnap = await getDocs(collection(db, "tenants", row.id, "users"));
    const users = usersSnap.docs.map((d) => {
      const x = d.data() as any;
      return { id: d.id, name: x.name || "", email: x.email || "", loginUsername: x.loginUsername || "", role: x.role || "", active: x.active !== false };
    });
    const main: Record<string, [string, string]> = {
      locacao: ["orders", "Pedidos"],
      clinica: ["appointments", "Consultas"],
      oficina: ["serviceOrders", "Ordens de serviço"],
      loja: ["sales", "Vendas"],
      barbearia: ["bookings", "Agendamentos"],
    };
    const [coll, label] = main[row.segment] ?? main.locacao;
    const clientsColl = row.segment === "clinica" ? "patients" : "clients";
    const count = async (name: string) => {
      try {
        return (await getCountFromServer(collection(db, "tenants", row.id, name))).data().count;
      } catch {
        return null;
      }
    };
    const [a, b] = await Promise.all([count(clientsColl), count(coll)]);
    return {
      users,
      counts: [
        { label: row.segment === "clinica" ? "Pacientes" : "Clientes", value: a },
        { label, value: b },
      ],
    };
  },

  /** Manda o e-mail de redefinição de senha para um usuário do painel. */
  async sendPasswordReset(row: PanelRow, email: string) {
    if (!email) throw new Error("Este usuário não tem e-mail cadastrado.");
    await sendPasswordResetEmail(auth, email);
    await this.log(row.id, "senha_enviada", `e-mail de redefinição para ${email}`);
  },

  /**
   * Cria o painel já pronto: gera código, usuário "admin" e uma senha.
   * Com `trialDays` diferente do padrão, ajusta o teste logo depois de criar
   * (o cadastro em si só aceita a duração padrão, por segurança).
   */
  async createPanel(input: {
    panelName: string;
    segment?: SegmentId;
    niche: NicheId;
    email: string;
    code?: string;
    trialDays?: number;
    contactPhone?: string;
  }) {
    const code = (input.code?.trim() || slugify(input.panelName)).toLowerCase();
    const username = "admin";
    const password = randomPassword();
    await TenantService.createPanel(
      { segment: input.segment, niche: input.niche, panelName: input.panelName, code, ownerName: "Administrador", username, email: input.email, password },
      { login: false }
    );
    await this.log(code, "criado", `${input.panelName} (${input.segment || "locacao"})`);
    let trialAdjusted = true;
    try {
      const standard = await PlatformConfigService.getTrialDays();
      if (input.trialDays && input.trialDays !== standard) {
        const end = new Date(Date.now() + input.trialDays * 86_400_000);
        await updateDoc(doc(db, "tenants", code), { trialEndsAt: Timestamp.fromDate(end) });
        await this.log(code, "teste_data", `teste de ${input.trialDays} dia(s) definido na criação`);
      }
    } catch {
      trialAdjusted = false; // o painel existe; só o ajuste de dias falhou
    }
    if (input.contactPhone?.trim()) {
      await setDoc(doc(db, "platformMeta", code), { ...EMPTY_META, contactEmail: input.email.trim(), contactPhone: input.contactPhone.trim(), updatedAt: serverTimestamp() }, { merge: true }).catch(() => {});
    }
    return { code, username, password, trialAdjusted };
  },

  /** Abre o painel como administrador, sem senha (modo suporte). */
  enterPanel(id: string) {
    sessionStorage.setItem(SUPPORT_KEY, id);
    window.location.hash = "#/";
    window.location.reload();
  },

  /**
   * Apaga o painel e todos os dados dele no banco. As contas de login
   * (Firebase Authentication) não dá para apagar pelo navegador: ficam
   * no Console do Firebase.
   */
  async deletePanel(id: string) {
    // primeiro o certificado: se falhar, o painel não é excluído e nada fica esquecido
    await httpsCallable(getFunctions(undefined, "southamerica-east1"), "apagarFiscal")({ panel: id });
    const users = await getDocs(collection(db, "tenants", id, "users"));
    for (const u of users.docs) {
      const username = (u.data() as any).loginUsername;
      await deleteDoc(doc(db, "userIndex", u.id)).catch(() => {});
      if (username) await deleteDoc(doc(db, "loginLookup", loginLookupKey(id, username))).catch(() => {});
    }
    for (const name of SUBCOLLECTIONS) {
      const snap = await getDocs(collection(db, "tenants", id, name));
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(db);
        snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, "tenants", id));
    await deleteDoc(doc(db, "platformMeta", id)).catch(() => {});
    // O histórico e os pagamentos ficam guardados de propósito (contabilidade e auditoria).
    await this.log(id, "excluido", "painel e dados apagados");
  },

  async logout() {
    sessionStorage.removeItem(SUPPORT_KEY);
    await signOut(auth);
  },
};
