import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { Timestamp, collection, deleteDoc, doc, getDocs, updateDoc, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase/firebaseConfig";
import { slugify } from "../firebase/tenant";
import { NicheId } from "../utils/niches";
import { SegmentId } from "../utils/segments";
import { AuthService, SUPPORT_KEY, loginLookupKey } from "./AuthService";
import { TenantService } from "./TenantService";

export interface PanelRow {
  id: string;
  panelName: string;
  segment: string;
  niche: string;
  plan: "trial" | "active";
  suspended: boolean;
  trialEndsAt: Date | null;
  createdAt: Date | null;
}

/** Coleções que ficam dentro de tenants/{código}. */
const SUBCOLLECTIONS = [
  "orders", "clients", "products", "employees", "companySettings", "contractSettings",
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
    const snap = await getDocs(collection(db, "tenants"));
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
          createdAt: toDate(x.createdAt),
        } as PanelRow;
      })
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  },

  setSuspended(id: string, suspended: boolean) {
    return updateDoc(doc(db, "tenants", id), { suspended });
  },

  /** Marca o painel como assinante (sem fim de teste) ou volta para teste. */
  setPlan(id: string, plan: "trial" | "active") {
    return updateDoc(doc(db, "tenants", id), { plan });
  },

  /** Soma dias ao fim do teste (a partir de hoje, se já tiver vencido). */
  async extendTrial(row: PanelRow, days: number) {
    const base = Math.max(row.trialEndsAt?.getTime() ?? 0, Date.now());
    await updateDoc(doc(db, "tenants", row.id), {
      plan: "trial",
      trialEndsAt: Timestamp.fromMillis(base + days * 86400000),
    });
  },

  /** Cria o painel já pronto: gera código, usuário "admin" e uma senha. */
  async createPanel(input: { panelName: string; segment?: SegmentId; niche: NicheId; email: string; code?: string }) {
    const code = (input.code?.trim() || slugify(input.panelName)).toLowerCase();
    const username = "admin";
    const password = randomPassword();
    await TenantService.createPanel(
      { segment: input.segment, niche: input.niche, panelName: input.panelName, code, ownerName: "Administrador", username, email: input.email, password },
      { login: false }
    );
    return { code, username, password };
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
  },

  async logout() {
    sessionStorage.removeItem(SUPPORT_KEY);
    await signOut(auth);
  },
};
