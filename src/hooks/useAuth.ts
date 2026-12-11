import { useAuthContext } from "../contexts/AuthContext";
import { AuthService } from "../services/AuthService";
import { ModuleKey, PermissionAction } from "../types";
import { getNiche } from "../utils/niches";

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
  };
}
