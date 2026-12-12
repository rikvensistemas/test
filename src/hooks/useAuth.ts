import { useAuthContext } from "../contexts/AuthContext";
import { AuthService } from "../services/AuthService";
import { ModuleKey, PermissionAction } from "../types";
import { getNiche } from "../utils/niches";
import { getSegment } from "../utils/segments";

export function useAuth() {
  const { firebaseUser, profile, tenant, loading, refreshProfile, refreshTenant } = useAuthContext();

  function can(moduleKey: ModuleKey, action: PermissionAction) {
    return AuthService.hasPermission(profile, moduleKey, action);
  }

  return {
    firebaseUser,
    user: profile,
    isAuthenticated: Boolean(firebaseUser && profile),
    loading,
    isAdmin: profile?.role === "admin",
    can,
    refreshProfile,
    tenant,
    refreshTenant,
    niche: getNiche(tenant?.niche),
    /** Sistema do painel (locação, clínica ou oficina). */
    segment: getSegment(tenant?.segment),
  };
}
