import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";

/** Duração padrão do teste grátis (usada se a Central ainda não definiu outra). */
export const DEFAULT_TRIAL_DAYS = 30;
export const MIN_TRIAL_DAYS = 1;
export const MAX_TRIAL_DAYS = 90;

const CACHE_KEY = "rikven-trial-days";
const CACHE_MS = 10 * 60 * 1000;

export function clampTrialDays(n: unknown): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return DEFAULT_TRIAL_DAYS;
  return Math.min(MAX_TRIAL_DAYS, Math.max(MIN_TRIAL_DAYS, v));
}

function readCache(): number | null {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { v, t } = JSON.parse(raw) as { v: number; t: number };
    return Date.now() - t < CACHE_MS ? clampTrialDays(v) : null;
  } catch {
    return null;
  }
}
function writeCache(v: number | null) {
  try {
    if (v === null) sessionStorage.removeItem(CACHE_KEY);
    else sessionStorage.setItem(CACHE_KEY, JSON.stringify({ v, t: Date.now() }));
  } catch {
    /* sem armazenamento: só não guarda */
  }
}

/**
 * Configurações da plataforma, em platformConfig/main (leitura pública, gravação só
 * pelo dono da plataforma). Hoje só guarda a duração padrão do teste, para dar
 * para mudar na Central sem publicar o site de novo.
 */
export const PlatformConfigService = {
  /** Duração do teste para painéis NOVOS. Se não conseguir ler, usa o padrão. */
  async getTrialDays(): Promise<number> {
    const cached = readCache();
    if (cached !== null) return cached;
    try {
      const snap = await getDoc(doc(db, "platformConfig", "main"));
      const v = snap.exists() ? clampTrialDays((snap.data() as { trialDays?: unknown }).trialDays) : DEFAULT_TRIAL_DAYS;
      writeCache(v);
      return v;
    } catch {
      return DEFAULT_TRIAL_DAYS;
    }
  },

  async setTrialDays(days: number) {
    const v = clampTrialDays(days);
    await setDoc(doc(db, "platformConfig", "main"), { trialDays: v, updatedAt: serverTimestamp() }, { merge: true });
    writeCache(null);
    return v;
  },
};
