import {
  collection,
  doc,
  CollectionReference,
  DocumentReference,
  Firestore,
} from "firebase/firestore";
import { db } from "./firebaseConfig";
import { closeSharedListeners } from "../services/sharedListener";
import { DEFAULT_NICHE_ID, NicheId } from "../utils/niches";
import { DEFAULT_SEGMENT_ID, SegmentId } from "../utils/segments";

/**
 * ISOLAMENTO POR PAINEL (multi-empresa)
 * ----------------------------------------------------------------------------
 * Cada empresa que cria um painel ganha um "espaço" próprio no Firestore:
 *
 *     tenants/{codigo-da-empresa}/clients/...
 *     tenants/{codigo-da-empresa}/orders/...
 *     tenants/{codigo-da-empresa}/products/...   (e assim por diante)
 *
 * Todo o sistema acessa o banco SÓ por aqui (tcol / tdoc). Como o caminho
 * sempre começa pelo painel ativo, um painel não consegue ler nem gravar nos
 * dados de outro — e as regras do Firestore (firestore.rules) reforçam isso
 * no servidor.
 *
 * O painel original (RIKVEN) continua usando as coleções na raiz do banco,
 * exatamente como sempre foi — por isso nenhum dado existente precisa ser
 * migrado. Ele é tratado como o painel "legado".
 */

export const LEGACY_TENANT_ID = "rikven";

/**
 * REGRA DO TESTE GRÁTIS: quando o teste de um painel acaba (plano "trial" com
 * data vencida), o painel é BLOQUEADO — o login é recusado e quem está logado
 * é desconectado. Os dados continuam guardados; a RIKVEN reativa pela Central
 * (ativar o plano ou estender o teste). Para voltar a só AVISAR (sem bloquear),
 * troque para false: o TrialBanner continua mostrando o aviso.
 */
export const BLOCK_EXPIRED_TRIAL = true;
export const TRIAL_ENDED_MESSAGE =
  "O período de teste deste painel terminou. Seus dados continuam guardados — fale com a RIKVEN para ativar o painel.";

/**
 * REGRA DA ASSINATURA: painel "assinante" COM data de validade (campo paidUntil,
 * definido na Central) é bloqueado quando a validade passa, depois de alguns
 * dias de carência. Painel assinante SEM data de validade nunca vence — é o
 * comportamento de antes, então nenhum assinante atual é afetado.
 */
export const BLOCK_EXPIRED_SUBSCRIPTION = true;
export const SUBSCRIPTION_GRACE_DAYS = 3;
export const SUBSCRIPTION_ENDED_MESSAGE =
  "A assinatura deste painel venceu. Seus dados continuam guardados — fale com a RIKVEN para renovar.";

/** Assinatura vencida (já descontada a carência)? */
export function isSubscriptionExpired(meta: { legacy?: boolean; plan?: string; paidUntil?: Date | null }): boolean {
  if (meta.legacy || meta.plan !== "active" || !meta.paidUntil) return false;
  return meta.paidUntil.getTime() + SUBSCRIPTION_GRACE_DAYS * 86_400_000 <= Date.now();
}

/** Teste vencido? (painel original e painéis assinantes nunca vencem.) */
export function isTrialExpired(meta: { legacy?: boolean; plan?: string; trialEndsAt?: Date | null }): boolean {
  return !meta.legacy && meta.plan === "trial" && !!meta.trialEndsAt && meta.trialEndsAt.getTime() <= Date.now();
}

export interface TenantMeta {
  id: string;
  /** Nome do painel — a empresa pode renomear quando quiser. */
  panelName: string;
  /** Qual sistema o painel usa: locação, clínica ou oficina. */
  segment: SegmentId;
  /** Nicho de locação (nos demais sistemas fica como "outros"). */
  niche: NicheId;
  /** Cor de destaque escolhida pela empresa (hex). */
  accent?: string;
  /** Logo da empresa (URL). Aparece no menu do painel e na página de agendamento do cliente. */
  logoUrl?: string;
  /** Tema padrão do painel para quem ainda não escolheu claro/escuro. */
  themeDefault?: "light" | "dark" | "auto";
  plan: "legacy" | "trial" | "active";
  trialEndsAt?: Date | null;
  /** Até quando a assinatura está paga (vazio = sem vencimento). */
  paidUntil?: Date | null;
  legacy: boolean;
  /** Painel desativado pela central: ninguém da empresa consegue entrar. */
  suspended?: boolean;
}

export const LEGACY_TENANT_META: TenantMeta = {
  id: LEGACY_TENANT_ID,
  panelName: "RIKVEN Sistemas",
  segment: "locacao",
  niche: "trajes",
  plan: "legacy",
  trialEndsAt: null,
  legacy: true,
};

let currentId: string | null = null;
let currentMeta: TenantMeta | null = null;

export function setCurrentTenant(meta: TenantMeta | null) {
  if ((meta?.id ?? null) !== currentId) closeSharedListeners();
  currentMeta = meta;
  currentId = meta ? meta.id : null;
}

/** Só troca o id (usado no login, antes de o painel ser carregado). */
export function setCurrentTenantId(id: string | null) {
  if (id !== currentId) closeSharedListeners();
  currentId = id;
  if (!id || currentMeta?.id !== id) currentMeta = null;
}

export function getCurrentTenantId(): string | null {
  return currentId;
}

export function getCurrentTenantMeta(): TenantMeta | null {
  return currentMeta;
}

export function getCurrentNicheId(): NicheId {
  return currentMeta?.niche || DEFAULT_NICHE_ID;
}

export function getCurrentSegmentId(): SegmentId {
  return currentMeta?.segment || DEFAULT_SEGMENT_ID;
}

export function getPanelName(): string {
  return currentMeta?.panelName || "Meu painel";
}

function requireId(): string {
  if (!currentId) {
    throw new Error("Nenhum painel ativo. Faça login para continuar.");
  }
  return currentId;
}

export function isLegacyTenant(id: string | null = currentId) {
  return id === LEGACY_TENANT_ID;
}

/** Segmentos de caminho de uma coleção do painel ativo. */
function base(tenantId: string): string[] {
  return tenantId === LEGACY_TENANT_ID ? [] : ["tenants", tenantId];
}

/** Coleção do painel ativo (ex.: tcol("orders")). */
export function tcol(name: string): CollectionReference {
  const id = requireId();
  const [first, ...rest] = [...base(id), name];
  return collection(db, first, ...rest);
}

/** Documento do painel ativo (ex.: tdoc("orders", id)). */
export function tdoc(name: string, ...segments: string[]): DocumentReference {
  const id = requireId();
  const [first, ...rest] = [...base(id), name, ...segments];
  return doc(db, first, ...rest);
}

/** Versões para uma instância específica do Firestore (sessão secundária). */
export function tdocIn(database: Firestore, name: string, ...segments: string[]): DocumentReference {
  const id = requireId();
  const [first, ...rest] = [...base(id), name, ...segments];
  return doc(database, first, ...rest);
}

/** Coleção de um painel específico (usado no login, antes de existir painel ativo). */
export function tcolFor(tenantId: string, name: string): CollectionReference {
  const [first, ...rest] = [...base(tenantId), name];
  return collection(db, first, ...rest);
}

/** Documento de um painel específico (página pública de agendamento, sem login). */
export function tdocFor(tenantId: string, name: string, ...segments: string[]): DocumentReference {
  const [first, ...rest] = [...base(tenantId), name, ...segments];
  return doc(db, first, ...rest);
}

/** Código de empresa válido: letras minúsculas, números e hífen (3 a 30). */
export const TENANT_CODE_RE = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;
export const RESERVED_TENANT_CODES = new Set([
  "rikven",
  "admin",
  "app",
  "www",
  "api",
  "login",
  "suporte",
  "teste",
  "painel",
  "sistema",
]);

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/g, "");
}
