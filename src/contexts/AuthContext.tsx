import React, { createContext, useContext, useEffect, useState } from "react";
import { User as FirebaseUser } from "firebase/auth";
import { AuthService, SUPPORT_KEY } from "../services/AuthService";
import { EmployeeService, emptyPermissions } from "../services/EmployeeService";
import { AppUser } from "../types";
import {
  BLOCK_EXPIRED_SUBSCRIPTION,
  BLOCK_EXPIRED_TRIAL,
  SUBSCRIPTION_ENDED_MESSAGE,
  TRIAL_ENDED_MESSAGE,
  TenantMeta,
  isSubscriptionExpired,
  isTrialExpired,
  setCurrentTenant,
} from "../firebase/tenant";
import { applyAccent } from "../utils/accent";

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: AppUser | null;
  /** Painel (empresa) em que a pessoa está logada. */
  tenant: TenantMeta | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  /** Recarrega nome, cor e período de teste do painel (depois de editar). */
  refreshTenant: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  firebaseUser: null,
  profile: null,
  tenant: null,
  loading: true,
  refreshProfile: async () => {},
  refreshTenant: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<AppUser | null>(null);
  const [tenant, setTenant] = useState<TenantMeta | null>(null);
  const [loading, setLoading] = useState(true);

  function applyTenant(meta: TenantMeta | null) {
    // Ordem importa: o painel ativo precisa estar definido ANTES de qualquer
    // tela tentar ler dados — assim nada nunca cai no painel errado.
    setCurrentTenant(meta);
    applyAccent(meta?.accent);
    setTenant(meta);
  }

  async function loadProfile(uid: string) {
    // Modo suporte: o dono da plataforma abriu um painel pela central
    // (/#/central) e entra nele como administrador, sem senha da empresa.
    const supportId = sessionStorage.getItem(SUPPORT_KEY);
    if (supportId && (await AuthService.isPlatformAdmin(uid))) {
      applyTenant(await AuthService.loadTenantMeta(supportId));
      setProfile({
        id: uid,
        loginUsername: "suporte",
        email: "",
        name: "Suporte RIKVEN",
        role: "admin",
        active: true,
        permissions: emptyPermissions(),
      });
      return;
    }
    const meta = await AuthService.resolveTenant(uid);
    if (meta.suspended) {
      // Painel desativado pela central: derruba a sessão.
      await AuthService.logout();
      setProfile(null);
      applyTenant(null);
      return;
    }
    if (BLOCK_EXPIRED_TRIAL && isTrialExpired(meta)) {
      // Teste grátis encerrado: derruba a sessão e avisa na tela de login.
      try {
        sessionStorage.setItem("ds_login_notice", TRIAL_ENDED_MESSAGE);
      } catch {
        /* sem armazenamento: só desconecta */
      }
      await AuthService.logout();
      setProfile(null);
      applyTenant(null);
      return;
    }
    if (BLOCK_EXPIRED_SUBSCRIPTION && isSubscriptionExpired(meta)) {
      // Assinatura vencida (depois da carência): mesmo tratamento do teste encerrado.
      try {
        sessionStorage.setItem("ds_login_notice", SUBSCRIPTION_ENDED_MESSAGE);
      } catch {
        /* sem armazenamento: só desconecta */
      }
      await AuthService.logout();
      setProfile(null);
      applyTenant(null);
      return;
    }
    applyTenant(meta);
    const p = await AuthService.getProfile(uid);
    // Se a conta foi desativada (mesmo com a sessão ainda válida no navegador,
    // ex.: aba deixada aberta), força a saída em vez de deixar continuar.
    if (p && p.active === false) {
      await AuthService.logout(p);
      setProfile(null);
      applyTenant(null);
      return;
    }
    setProfile(p);

    // Painel original: o admin cria, uma vez por sessão, os registros de
    // login (`loginLookup`) que faltarem — o login deixou de ler `users`.
    if (p && meta.legacy && p.role === "admin" && !sessionStorage.getItem("ds_lookup_synced")) {
      sessionStorage.setItem("ds_lookup_synced", "1");
      EmployeeService.syncLegacyLoginLookup().catch((err: unknown) => {
        if (import.meta.env.DEV) console.warn("Não foi possível sincronizar o índice de login:", err);
      });
    }
  }

  useEffect(() => {
    const unsub = AuthService.onChange(async (user) => {
      setFirebaseUser(user);
      try {
        if (user) {
          await loadProfile(user.uid);
        } else {
          setProfile(null);
          applyTenant(null);
        }
      } catch (err) {
        // Falha ao ler o perfil (rede, regras): não deixa a tela travada em
        // "carregando" — cai para o estado sem perfil.
        if (import.meta.env.DEV) console.warn("Não foi possível carregar o perfil:", err);
        setProfile(null);
        applyTenant(null);
      } finally {
        setLoading(false);
      }
    });
    return unsub;
  }, []);

  const refreshProfile = async () => {
    if (firebaseUser) await loadProfile(firebaseUser.uid);
  };

  const refreshTenant = async () => {
    if (!tenant) return;
    applyTenant(await AuthService.loadTenantMeta(tenant.id));
  };

  return (
    <AuthContext.Provider value={{ firebaseUser, profile, tenant, loading, refreshProfile, refreshTenant }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuthContext() {
  return useContext(AuthContext);
}
