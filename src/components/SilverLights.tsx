import React from "react";

/**
 * Luzes prateadas de ambiente: manchas de luz muito suaves e um feixe fino,
 * à deriva bem devagar. Fica atrás do conteúdo (position: absolute), então o
 * elemento pai precisa ter "relative" e, de preferência, "overflow-hidden".
 * Os estilos estão em src/index.css (.silver-lights).
 */
export function SilverLights({ className = "", beam = true }: { className?: string; beam?: boolean }) {
  return (
    <div className={`silver-lights ${className}`} aria-hidden="true">
      <span className="sl sl-a" />
      <span className="sl sl-b" />
      <span className="sl sl-c" />
      {beam && <span className="sl-beam" />}
    </div>
  );
}
