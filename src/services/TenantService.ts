import { createUserWithEmailAndPassword, deleteUser, signOut } from "firebase/auth";
import { doc, getDoc, serverTimestamp, Timestamp, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";
import { getSecondaryAuth, getSecondaryDb } from "../firebase/secondaryAuth";
import { RESERVED_TENANT_CODES, TENANT_CODE_RE, getCurrentTenantId, isLegacyTenant } from "../firebase/tenant";
import { NicheId, getNiche } from "../utils/niches";
import { DEFAULT_SEGMENT_ID, SegmentId, getSegment } from "../utils/segments";
import { AuthService, loginLookupKey } from "./AuthService";
import { emptyPermissions } from "./EmployeeService";
import { DEFAULT_TRIAL_DAYS, PlatformConfigService } from "./PlatformConfigService";

/**
 * Duração PADRÃO do teste grátis, em dias. O valor real é definido na Central
 * (Ajustes) e lido de platformConfig/main; este só vale enquanto nada foi definido.
 */
export const TRIAL_DAYS = DEFAULT_TRIAL_DAYS;

export interface NewPanelInput {
  /** Sistema escolhido (locação, clínica ou oficina). Sem valor = locação. */
  segment?: SegmentId;
  /** Nicho de locação — ignorado nos demais sistemas. */
  niche: NicheId;
  /** Nome do painel (a empresa pode trocar depois). */
  panelName: string;
  /** Código da empresa — usado no login e não muda. */
  code: string;
  ownerName: string;
  username: string;
  email: string;
  password: string;
}

export function validateCode(code: string): string | null {
  if (!TENANT_CODE_RE.test(code)) return "Use de 3 a 30 letras minúsculas, números ou hífen (sem começar nem terminar com hífen).";
  if (RESERVED_TENANT_CODES.has(code)) return "Esse código é reservado. Escolha outro.";
  return null;
}

export function validateUsername(username: string): string | null {
  if (!/^[a-z0-9._-]{3,30}$/i.test(username.trim())) return "Use de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.";
  return null;
}

export const TenantService = {
  /** O código está livre? (a leitura de um painel específico é pública, listar não.) */
  async isCodeAvailable(code: string): Promise<boolean> {
    if (validateCode(code)) return false;
    const snap = await getDoc(doc(db, "tenants", code));
    return !snap.exists();
  },

  /**
   * Cria o painel de uma empresa nova: espaço isolado no banco, dono já como
   * administrador e período de teste. Usa a sessão secundária do Firebase para
   * não depender de ninguém estar logado, e no fim já entra no painel.
   */
  async createPanel(input: NewPanelInput, opts: { login?: boolean } = {}) {
    const code = input.code.trim().toLowerCase();
    const username = input.username.trim();
    const codeError = validateCode(code);
    if (codeError) throw new Error(codeError);
    const userError = validateUsername(username);
    if (userError) throw new Error(userError);
    if (input.password.length < 6) throw new Error("A senha precisa ter ao menos 6 caracteres.");
    if (!input.panelName.trim()) throw new Error("Informe o nome da empresa.");
    if (!(await this.isCodeAvailable(code))) throw new Error("Esse código de empresa já está em uso. Escolha outro.");

    const trialDays = await PlatformConfigService.getTrialDays();
    const segment = getSegment(input.segment || DEFAULT_SEGMENT_ID);
    // Nicho só faz sentido na locação; clínica e oficina começam "em branco".
    const niche = getNiche(segment.id === "locacao" ? input.niche : "outros");
    const secAuth = getSecondaryAuth();
    const secDb = getSecondaryDb();

    let credential;
    try {
      credential = await createUserWithEmailAndPassword(secAuth, input.email.trim(), input.password);
    } catch (err: unknown) {
      const code = (err as { code?: string } | null)?.code;
      if (code === "auth/email-already-in-use") throw new Error("Esse e-mail já tem uma conta. Use outro e-mail ou entre no painel existente.");
      if (code === "auth/invalid-email") throw new Error("E-mail inválido.");
      if (code === "auth/weak-password") throw new Error("Senha fraca. Use ao menos 6 caracteres.");
      throw new Error("Não foi possível criar a conta. Tente novamente.");
    }
    const uid = credential.user.uid;

    try {
      const trialEndsAt = Timestamp.fromMillis(Date.now() + trialDays * 24 * 60 * 60 * 1000);
      const batch = writeBatch(secDb);
      batch.set(doc(secDb, "tenants", code), {
        panelName: input.panelName.trim(),
        segment: segment.id,
        niche: niche.id,
        ownerUid: uid,
        plan: "trial",
        trialEndsAt,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(secDb, "tenants", code, "users", uid), {
        loginUsername: username,
        email: input.email.trim(),
        name: input.ownerName.trim() || username,
        role: "admin",
        active: true,
        permissions: emptyPermissions(),
        createdAt: serverTimestamp(),
      });
      batch.set(doc(secDb, "userIndex", uid), { tenantId: code });
      batch.set(doc(secDb, "loginLookup", loginLookupKey(code, username)), {
        tenantId: code,
        uid,
        email: input.email.trim(),
      });
      batch.set(doc(secDb, "tenants", code, "companySettings", "main"), {
        tradeName: input.panelName.trim(),
        legalName: "",
        cnpj: "",
        address: "",
        phone: "",
        email: input.email.trim(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      // Não deixa uma conta "órfã" (sem painel) para trás.
      try {
        await deleteUser(credential.user);
      } catch {
        /* se não conseguir apagar, a pessoa ainda pode tentar de novo com outro e-mail */
      }
      throw new Error("Não foi possível criar o painel agora. Confira os dados e tente novamente.");
    }

    await signOut(secAuth);
    // Criado pela central: não entra no painel, só devolve o código.
    if (opts.login === false) return { code };
    // Entra no painel recém-criado, já como administrador.
    await AuthService.login(username, input.password, code);
    return { code };
  },

  /** Só o administrador do painel pode mudar nome, cor, logo e tema. */
  async updateBranding(data: {
    panelName?: string;
    accent?: string | null;
    logoUrl?: string | null;
    themeDefault?: "light" | "dark" | "auto";
  }) {
    const id = getCurrentTenantId();
    if (!id || isLegacyTenant(id)) throw new Error("Este painel não permite renomear.");
    const patch: Record<string, any> = { updatedAt: serverTimestamp() };
    if (data.panelName !== undefined) {
      const name = data.panelName.trim();
      if (!name) throw new Error("Informe o nome do painel.");
      patch.panelName = name.slice(0, 60);
    }
    if (data.accent !== undefined) patch.accent = data.accent || "";
    if (data.logoUrl !== undefined) patch.logoUrl = data.logoUrl || "";
    if (data.themeDefault !== undefined) patch.themeDefault = data.themeDefault;
    await updateDoc(doc(db, "tenants", id), patch);
  },
};
