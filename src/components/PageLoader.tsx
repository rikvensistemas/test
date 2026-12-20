import React from "react";

/** Indicador de carregamento: um anel fino prateado, sem texto piscando. */
export function PageLoader({ fullScreen = false, label = "Carregando" }: { fullScreen?: boolean; label?: string }) {
  return (
    <div
      className={`flex items-center justify-center text-mist-500 ${fullScreen ? "h-screen bg-ink-900" : "min-h-[40vh]"}`}
      role="status"
      aria-live="polite"
    >
      <span className="loader-ring" aria-hidden="true" />
      <span className="sr-only">{label}...</span>
    </div>
  );
}
