import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  User as FirebaseUser,
} from "firebase/auth";
import { doc, getDoc, Timestamp } from "firebase/firestore";
import { auth, db } from "../firebase/firebaseConfig";
import {
  LEGACY_TENANT_ID,
  LEGACY_TENANT_META,
  BLOCK_EXPIRED_SUBSCRIPTION,
  BLOCK_EXPIRED_TRIAL,
  SUBSCRIPTION_ENDED_MESSAGE,
  TRIAL_ENDED_MESSAGE,
  isSubscriptionExpired,
  isTrialExpired,
  TenantMeta,
  getCurrentTenantId,
  setCurrentTenantId,
  tdoc,
} from "../firebase/tenant";
import { getNiche } from "../utils/niches";
import { getSegment } from "../utils/segments";
import { AppUser, Permissions } from "../types";
import { LogService } from "./LogService";

/** Chave pública usada para achar o e-mail de um usuário ANTES do login. */
export function loginLookupKey(tenantId: string, username: string) {
  return `${tenantId}__${encodeURIComponent(username.trim().toLowerCase())}`;
}

const LAST_TENANT_KEY = "ds_last_tenant";
export function getLastTenantCode(): string {
  try {
    return localStorage.getItem(LAST_TENANT_KEY) || "";
  } catch {
    return "";
  }
}
function rememberTenantCode(code: string) {
  try {
    if (code) localStorage.setItem(LAST_TENANT_KEY, code);
    else localStorage.removeItem(LAST_TENANT_KEY);
  } catch {
    /* sem armazenamento: segue sem lembrar */
  }
}

const LOCKOUT_KEY_PREFIX = "ds_login_attempts_";
const MAX_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

interface LockoutState {
  attempts: number;
  lockedUntil: number | null;
}

function lockKey(username: string) {
  return `${getCurrentTenantId() || "?"}:${username.toLowerCase()}`;
}

function readLockout(username: string): LockoutState {
  const raw = localStorage.getItem(LOCKOUT_KEY_PREFIX + lockKey(username));
  if (!raw) return { attempts: 0, lockedUntil: null };
  try {
    return JSON.parse(raw);
  } catch {
    return { attempts: 0, lockedUntil: null };
  }
}

function writeLockout(username: string, state: LockoutState) {
  localStorage.setItem(
    LOCKOUT_KEY_PREFIX + lockKey(username),
    JSON.stringify(state)
  );
}

/** Guarda, na aba, o painel que o dono da plataforma abriu pela central. */
export const SUPPORT_KEY = "ds_support_tenant";

export const AuthService = {
  /** Esta conta é dona da plataforma? (só dá para ler o próprio registro) */
  async isPlatformAdmin(uid: string): Promise<boolean> {
    try {
      return (await getDoc(doc(db, "platformAdmins", uid))).exists();
    } catch {
      return false;
    }
  },

  /** Permite login digitando apenas o "usuário" (nome de usuário). Internamente
   *  buscamos no Firestore qual e-mail está vinculado a esse login. */
  async findEmailByUsername(username: string): Promise<string | null> {
    const tenantId = getCurrentTenantId();
    if (!tenantId) return null;

    // Todos os painéis (inclusive o original, rikven): índice público
    // `loginLookup` — só leitura direta pela chave, sem listar ninguém.
    // A coleção `users` não é mais legível sem login.
    const snap = await getDoc(doc(db, "loginLookup", loginLookupKey(tenantId, username)));
    if (!snap.exists()) return null;
    const email = (snap.data() as { email?: unknown }).email;
    return typeof email === "string" ? email : null;
  },

  /** Descobre a qual painel o usuário logado pertence e carrega os dados dele. */
  async resolveTenant(uid: string): Promise<TenantMeta> {
    const idxSnap = await getDoc(doc(db, "userIndex", uid));
    if (idxSnap.exists()) {
      const tenantId = (idxSnap.data() as any).tenantId as string;
      return this.loadTenantMeta(tenantId);
    }
    // Sem vínculo com um painel novo: só é do painel original (RIKVEN) quem
    // realmente tem perfil na raiz (users/{uid}). Qualquer outra conta é
    // recusada — antes ela caía por engano nos dados do RIKVEN.
    let isLegacyUser = false;
    try {
      isLegacyUser = (await getDoc(doc(db, "users", uid))).exists();
    } catch {
      isLegacyUser = false;
    }
    if (!isLegacyUser) {
      throw new Error("Esta conta não está ligada a nenhum painel. Fale com o administrador.");
    }
    return this.loadTenantMeta(LEGACY_TENANT_ID);
  },

  async loadTenantMeta(tenantId: string): Promise<TenantMeta> {
    if (tenantId === LEGACY_TENANT_ID) return LEGACY_TENANT_META;
    const snap = await getDoc(doc(db, "tenants", tenantId));
    if (!snap.exists()) throw new Error("Painel não encontrado.");
    const d = snap.data() as any;
    const ends: Timestamp | undefined = d.trialEndsAt;
    return {
      id: tenantId,
      panelName: d.panelName || "Meu painel",
      // Painéis criados antes da divisão por sistema não têm o campo: são de locação.
      segment: getSegment(d.segment).id,
      niche: getNiche(d.niche).id,
      accent: d.accent || undefined,
      logoUrl: d.logoUrl || undefined,
      themeDefault: d.themeDefault === "light" || d.themeDefault === "dark" ? d.themeDefault : "auto",
      plan: d.plan === "active" ? "active" : "trial",
      trialEndsAt: ends && typeof ends.toDate === "function" ? ends.toDate() : null,
      paidUntil: d.paidUntil && typeof d.paidUntil.toDate === "function" ? d.paidUntil.toDate() : null,
      legacy: false,
      suspended: d.suspended === true,
    };
  },

  isLockedOut(username: string): { locked: boolean; minutesLeft?: number } {
    const state = readLockout(username);
    if (state.lockedUntil && Date.now() < state.lockedUntil) {
      return {
        locked: true,
        minutesLeft: Math.ceil((state.lockedUntil - Date.now()) / 60000),
      };
    }
    return { locked: false };
  },

  async registerFailedAttempt(username: string) {
    const state = readLockout(username);
    const attempts = state.attempts + 1;
    const next: LockoutState = { attempts, lockedUntil: null };
    if (attempts >= MAX_ATTEMPTS) {
      next.lockedUntil = Date.now() + LOCKOUT_MINUTES * 60 * 1000;
    }
    writeLockout(username, next);
    await LogService.record({
      userId: "anonimo",
      userName: username,
      action: "login_falhou",
      module: "auth",
      details: `Tentativa ${attempts}/${MAX_ATTEMPTS}`,
    });
    return next;
  },

  clearAttempts(username: string) {
    localStorage.removeItem(LOCKOUT_KEY_PREFIX + lockKey(username));
  },

  /** Define o painel (empresa) em que o login vai acontecer. Vazio = painel original. */
  selectTenant(companyCode?: string) {
    const code = (companyCode || "").trim().toLowerCase();
    setCurrentTenantId(code || LEGACY_TENANT_ID);
    return code || LEGACY_TENANT_ID;
  },

  async login(username: string, password: string, companyCode?: string) {
    const tenantCode = this.selectTenant(companyCode);
    if (tenantCode === LEGACY_TENANT_ID) throw new Error("Informe o código da sua empresa.");
    if (tenantCode !== LEGACY_TENANT_ID) {
      const tSnap = await getDoc(doc(db, "tenants", tenantCode));
      if (tSnap.exists() && (tSnap.data() as any).suspended === true) {
        throw new Error("Este painel está desativado. Fale com o suporte da RIKVEN.");
      }
      if (BLOCK_EXPIRED_TRIAL && tSnap.exists()) {
        const d = tSnap.data() as { plan?: string; trialEndsAt?: Timestamp };
        const ends = d.trialEndsAt && typeof d.trialEndsAt.toDate === "function" ? d.trialEndsAt.toDate() : null;
        if (isTrialExpired({ legacy: false, plan: d.plan === "active" ? "active" : "trial", trialEndsAt: ends })) {
          throw new Error(TRIAL_ENDED_MESSAGE);
        }
      }
      if (BLOCK_EXPIRED_SUBSCRIPTION && tSnap.exists()) {
        const d = tSnap.data() as { plan?: string; paidUntil?: Timestamp };
        const paid = d.paidUntil && typeof d.paidUntil.toDate === "function" ? d.paidUntil.toDate() : null;
        if (isSubscriptionExpired({ legacy: false, plan: d.plan === "active" ? "active" : "trial", paidUntil: paid })) {
          throw new Error(SUBSCRIPTION_ENDED_MESSAGE);
        }
      }
    }
    const lock = this.isLockedOut(username);
    if (lock.locked) {
      throw new Error(
        `Conta bloqueada temporariamente. Tente novamente em ${lock.minutesLeft} minuto(s).`
      );
    }

    const email = await this.findEmailByUsername(username);
    if (!email) {
      await this.registerFailedAttempt(username);
      throw new Error("Usuário ou senha inválidos.");
    }

    let credential;
    try {
      credential = await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      await this.registerFailedAttempt(username);
      throw new Error("Usuário ou senha inválidos.");
    }

    const profile = await this.getProfile(credential.user.uid);
    if (!profile) {
      await signOut(auth);
      throw new Error(
        "Seu acesso ainda não foi configurado no sistema (perfil não encontrado). Fale com o administrador."
      );
    }
    if (profile.active === false) {
      await signOut(auth);
      await LogService.record({
        userId: credential.user.uid,
        userName: username,
        action: "login_bloqueado_inativo",
        module: "auth",
      });
      throw new Error("Este usuário está desativado. Fale com o administrador do sistema.");
    }

    this.clearAttempts(username);
    rememberTenantCode(tenantCode === LEGACY_TENANT_ID ? "" : tenantCode);
    await LogService.record({
      userId: credential.user.uid,
      userName: username,
      action: "login_sucesso",
      module: "auth",
    });
    return credential.user;
  },

  /** Envia e-mail de redefinição de senha (Firebase cuida do link, sem backend próprio). */
  async resetPassword(username: string, companyCode?: string) {
    this.selectTenant(companyCode);
    const email = await this.findEmailByUsername(username);
    if (!email) {
      throw new Error("Usuário não encontrado.");
    }
    await sendPasswordResetEmail(auth, email);
    return email;
  },

  async logout(currentUser?: AppUser | null) {
    if (currentUser) {
      await LogService.record({
        userId: currentUser.id,
        userName: currentUser.name,
        action: "logout",
        module: "auth",
      });
    }
    await signOut(auth);
    setCurrentTenantId(null);
  },

  onChange(callback: (user: FirebaseUser | null) => void) {
    return onAuthStateChanged(auth, callback);
  },

  async getProfile(uid: string): Promise<AppUser | null> {
    const snap = await getDoc(tdoc("users", uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as any) } as AppUser;
  },

  hasPermission(
    user: AppUser | null,
    moduleKey: keyof Permissions,
    action: keyof Permissions[keyof Permissions]
  ): boolean {
    if (!user) return false;
    if (user.role === "admin") return true;
    return Boolean(user.permissions?.[moduleKey]?.[action]);
  },
};
