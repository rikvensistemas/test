import { useEffect, useState } from "react";
import { DEFAULT_TRIAL_DAYS, PlatformConfigService } from "../services/PlatformConfigService";

/** Duração atual do teste grátis (começa no padrão e atualiza assim que a configuração da Central chega). */
export function useTrialDays(): number {
  const [days, setDays] = useState(DEFAULT_TRIAL_DAYS);
  useEffect(() => {
    let alive = true;
    PlatformConfigService.getTrialDays().then((d) => alive && setDays(d));
    return () => {
      alive = false;
    };
  }, []);
  return days;
}
