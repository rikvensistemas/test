import { useEffect, useRef } from "react";
import { normalizeCode } from "../utils/barcode";

/**
 * Escuta o BIPADOR (leitor USB ou Bluetooth) na tela inteira.
 *
 * Esses leitores funcionam como um teclado: "digitam" o código muito rápido
 * (poucos milissegundos entre as teclas) e terminam com Enter. Uma pessoa
 * digitando nunca chega nessa velocidade, então dá para separar uma coisa da
 * outra sem configurar nada no leitor.
 *
 * Só age quando o cursor NÃO está num campo de texto — dentro de um campo, quem
 * trata o Enter é o próprio campo (ScanSearchField / BarcodeField). Assim o
 * operador pode bipar mesmo sem ter clicado em lugar nenhum.
 */
const MAX_GAP_MS = 60; // acima disso é digitação humana
const MIN_LENGTH = 4;

function isEditable(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function useBarcodeWedge(onScan: (code: string) => void, enabled = true) {
  const handler = useRef(onScan);
  handler.current = onScan;

  useEffect(() => {
    if (!enabled) return;
    let buffer = "";
    let lastAt = 0;
    let fast = true;

    const reset = () => {
      buffer = "";
      fast = true;
    };

    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || isEditable(e.target)) {
        reset();
        return;
      }
      const now = performance.now();
      if (e.key === "Enter") {
        const code = normalizeCode(buffer);
        const ok = code.length >= MIN_LENGTH && fast;
        reset();
        if (ok) {
          e.preventDefault();
          e.stopPropagation();
          handler.current(code);
        }
        return;
      }
      if (e.key.length !== 1) return; // Shift, setas, F1... não entram no código
      if (buffer && now - lastAt > MAX_GAP_MS) reset(); // pausa longa: era digitação, recomeça
      if (buffer) fast = fast && now - lastAt <= MAX_GAP_MS;
      buffer += e.key;
      lastAt = now;
    }

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled]);
}
