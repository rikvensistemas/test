import { createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { collection, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import { LEGACY_TENANT_ID, getCurrentTenantId, isLegacyTenant, tcol, tdoc } from "../firebase/tenant";
import { getSecondaryAuth } from "../firebase/secondaryAuth";
import { AppUser, ModuleKey, PermissionAction, Permissions, UserRole } from "../types";
import { LogService } from "./LogService";
import { SegmentId } from "../utils/segments";
import { AuthService, loginLookupKey } from "./AuthService";

const usersCol = () => tcol("users");

export const ALL_MODULES: ModuleKey[] = [
  "dashboard",
  "clients",
  "orders",
  "products",
  "financial",
  "reports",
  "contracts",
  "withdrawal",
  "settings",
  "cashFlow",
  "expenses",
  "calendar",
  "invoices",
  "patients",
  "appointments",
  "records",
  "vehicles",
  "serviceOrders",
  "parts",
  "staff",
  "catalog",
  "sales",
  "storeProducts",
  "bookings",
];

/** Módulos que existem em cada sistema — é o que aparece na matriz de permissões. */
export const SEGMENT_MODULES: Record<SegmentId, ModuleKey[]> = {
  locacao: ["dashboard", "clients", "orders", "products", "financial", "reports", "contracts", "withdrawal", "settings", "cashFlow", "expenses", "calendar", "invoices", "bookings"],
  // "sales" e "storeProducts" só aparecem nos três abaixo quando "Também vendo produtos" está ligado (ver EmployeesTab).
  clinica: ["dashboard", "patients", "appointments", "records", "catalog", "staff", "sales", "storeProducts", "financial", "expenses", "settings", "bookings"],
  oficina: ["dashboard", "clients", "vehicles", "serviceOrders", "parts", "catalog", "staff", "sales", "storeProducts", "financial", "expenses", "settings", "bookings"],
  loja: ["dashboard", "sales", "storeProducts", "clients", "financial", "expenses", "settings", "bookings"],
  barbearia: ["dashboard", "clients", "bookings", "sales", "storeProducts", "financial", "expenses", "settings"],
};

/** Módulos da venda de produtos: só entram na matriz de permissões quando o painel vende produtos. */
export const PRODUCT_SALES_MODULES: ModuleKey[] = ["sales", "storeProducts"];

/** Módulos do sistema, escondendo os de venda de produtos quando o painel não vende. */
export function segmentModules(segment: SegmentId, sellsProducts: boolean): ModuleKey[] {
  return SEGMENT_MODULES[segment].filter((m) => sellsProducts || segment === "loja" || !PRODUCT_SALES_MODULES.includes(m));
}

export const ALL_ACTIONS: PermissionAction[] = ["view", "create", "edit", "delete", "print", "downloadPdf", "sendEmail"];

export function emptyPermissions(): Permissions {
  const perms = {} as Permissions;
  ALL_MODULES.forEach((m) => {
    perms[m] = {};
  });
  return perms;
}

/** Permissões padrão sugeridas para um vendedor: opera o dia a dia, mas não
 * mexe em configurações nem exclui pedidos. */
export function defaultSellerPermissions(segment: SegmentId = "locacao"): Permissions {
  const perms = emptyPermissions();
  const full = { view: true, create: true, edit: true, print: true, downloadPdf: true, sendEmail: true };

  if (segment === "barbearia") {
    // Recepção: vê a agenda e cadastra clientes. Financeiro só com liberação.
    (["dashboard", "clients", "bookings", "sales"] as ModuleKey[]).forEach((m) => (perms[m] = { ...full }));
    perms.storeProducts = { view: true };
    return perms;
  }

  if (segment === "clinica") {
    // Recepção: cuida de pacientes e agenda. O prontuário (dado de saúde) só
    // abre se o administrador liberar de propósito.
    (["dashboard", "patients", "appointments"] as ModuleKey[]).forEach((m) => (perms[m] = { ...full }));
    perms.catalog = { view: true };
    perms.staff = { view: true };
    perms.bookings = { ...full };
    perms.sales = { ...full };
    perms.storeProducts = { view: true };
    return perms;
  }

  if (segment === "loja") {
    // Balcão: vende, consulta produtos e cadastra clientes. Financeiro só com liberação.
    (["dashboard", "sales", "clients"] as ModuleKey[]).forEach((m) => (perms[m] = { ...full }));
    perms.storeProducts = { view: true };
    perms.bookings = { ...full };
    return perms;
  }

  if (segment === "oficina") {
    (["dashboard", "clients", "vehicles", "serviceOrders", "parts"] as ModuleKey[]).forEach((m) => (perms[m] = { ...full }));
    perms.catalog = { view: true };
    perms.staff = { view: true };
    perms.bookings = { ...full };
    perms.sales = { ...full };
    perms.storeProducts = { view: true };
    return perms;
  }

  (["dashboard", "clients", "orders", "products", "calendar"] as ModuleKey[]).forEach((m) => {
    perms[m] = { ...full };
  });
  perms.financial = { view: true };
  perms.reports = { view: true };
  perms.invoices = { view: true, edit: true };
  perms.bookings = { ...full };
  return perms;
}

export const EmployeeService = {
  subscribeAll(callback: (users: AppUser[]) => void) {
    const q = query(usersCol(), orderBy("name", "asc"));
    return onSnapshot(q, (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as AppUser[]);
    });
  },

  /** Cria a conta no Authentication (via app secundário) e o perfil no Firestore. */
  async create(
    data: { loginUsername: string; email: string; password: string; name: string; role: UserRole; permissions: Permissions },
    admin: { id: string; name: string }
  ) {
    const login = data.loginUsername.trim();
    if (!login) throw new Error("Informe o login do funcionário.");
    if (await AuthService.findEmailByUsername(login)) {
      throw new Error("Já existe um usuário com esse login. Escolha outro.");
    }
    const secondaryAuth = getSecondaryAuth();
    const credential = await createUserWithEmailAndPassword(secondaryAuth, data.email, data.password);
    const uid = credential.user.uid;
    await signOut(secondaryAuth); // não deixa a sessão secundária pendurada

    await setDoc(tdoc("users", uid), {
      loginUsername: login,
      email: data.email,
      name: data.name,
      role: data.role,
      active: true,
      permissions: data.permissions,
      createdAt: serverTimestamp(),
    });

    // Todos os painéis (inclusive o original): o login acha o e-mail pelo
    // índice `loginLookup`. Só os painéis novos usam também o `userIndex`.
    const tenantId = getCurrentTenantId() || LEGACY_TENANT_ID;
    if (!isLegacyTenant(tenantId)) {
      await setDoc(doc(db, "userIndex", uid), { tenantId });
    }
    await setDoc(doc(db, "loginLookup", loginLookupKey(tenantId, login)), { tenantId, uid, email: data.email });

    await LogService.record({
      userId: admin.id,
      userName: admin.name,
      action: "funcionario_criado",
      module: "settings",
      recordId: uid,
      details: `Funcionário ${data.name} (${data.loginUsername}) criado`,
    });

    return uid;
  },

  /**
   * Painel original (RIKVEN): garante que cada funcionário já cadastrado tenha
   * o registro em `loginLookup` (necessário porque `users` deixou de ser
   * legível sem login). Só roda para o administrador do painel original e é
   * seguro repetir: apenas cria o que estiver faltando.
   */
  async syncLegacyLoginLookup(): Promise<void> {
    const snap = await getDocs(collection(db, "users"));
    for (const d of snap.docs) {
      const u = d.data() as { loginUsername?: string; email?: string };
      if (!u.loginUsername || !u.email) continue;
      const ref = doc(db, "loginLookup", loginLookupKey(LEGACY_TENANT_ID, u.loginUsername));
      if ((await getDoc(ref)).exists()) continue;
      await setDoc(ref, { tenantId: LEGACY_TENANT_ID, uid: d.id, email: u.email });
    }
  },

  async updatePermissions(uid: string, permissions: Permissions, admin: { id: string; name: string }) {
    await updateDoc(tdoc("users", uid), { permissions });
    await LogService.record({
      userId: admin.id,
      userName: admin.name,
      action: "permissoes_alteradas",
      module: "settings",
      recordId: uid,
    });
  },

  async setActive(uid: string, active: boolean, admin: { id: string; name: string }) {
    await updateDoc(tdoc("users", uid), { active });
    await LogService.record({
      userId: admin.id,
      userName: admin.name,
      action: active ? "funcionario_ativado" : "funcionario_desativado",
      module: "settings",
      recordId: uid,
    });
  },

  async updateBasicInfo(uid: string, data: { name: string; role: UserRole }) {
    await updateDoc(tdoc("users", uid), data);
  },
};
