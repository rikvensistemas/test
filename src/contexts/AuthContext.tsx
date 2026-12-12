import React, { createContext, useContext, useEffect, useState } from "react";
import { User as FirebaseUser } from "firebase/auth";
import { AuthService, SUPPORT_KEY } from "../services/AuthService";
import { emptyPermissions } from "../services/EmployeeService";
import { AppUser } from "../types";
import { TenantMeta, setCurrentTenant } from "../firebase/tenant";
import { getSegment } from "../utils/segments";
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
    // Sem cor escolhida, cada sistema usa a sua (locação mantém o padrão).
    applyAccent(meta?.accent || (meta && meta.segment !== "locacao" ? getSegment(meta.segment).tone : null));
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
        console.warn("Não foi possível carregar o perfil:", err);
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
