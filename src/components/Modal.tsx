import React, { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

/* ==========================================================================
   Janelas (modais)
   - Esc fecha. Se houver uma janela por cima da outra (ex.: confirmação sobre
     um formulário), o Esc fecha só a de cima.
   - A página de trás não rola enquanto há janela aberta.
   - Ao abrir, o foco vai para a janela; ao fechar, volta para onde estava.
   - Leitores de tela entendem como diálogo (role, aria-modal, título).
   - São desenhadas direto no <body> (portal). Sem isso, a janela ficava presa
     dentro do conteúdo da página, que tem z-index menor que o do menu lateral:
     o fundo escuro passava POR BAIXO do menu e ele continuava clicável.
   ========================================================================== */

const openStack: number[] = [];
let nextId = 1;
let lockedBy = 0;
let savedOverflow = "";

function lockScroll() {
  if (lockedBy === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
  }
  lockedBy += 1;
}
function unlockScroll() {
  lockedBy = Math.max(0, lockedBy - 1);
  if (lockedBy === 0) document.body.style.overflow = savedOverflow;
}

function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  // sempre a versão mais nova do onClose, sem reinscrever o ouvinte a cada render
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const id = nextId++;
    openStack.push(id);
    lockScroll();

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const node = ref.current;
    // se um campo da janela já pediu foco (autoFocus), deixa como está
    if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openStack[openStack.length - 1] === id) {
        e.stopPropagation();
        closeRef.current();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("keydown", onKey);
      const at = openStack.indexOf(id);
      if (at >= 0) openStack.splice(at, 1);
      unlockScroll();
      if (previouslyFocused && document.contains(previouslyFocused)) previouslyFocused.focus({ preventScroll: true });
    };
  }, [open]);

  return ref;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const ref = useDialog(open, onClose);
  const titleId = useId();
  if (!open) return null;
  return createPortal(
    // Clicar no fundo NÃO fecha de propósito: um clique fora sem querer apagaria o que a pessoa digitou.
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 backdrop-blur-sm py-8 px-4">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`card w-full ${wide ? "max-w-4xl" : "max-w-lg"} p-6 my-auto outline-none animate-[fadeIn_.18s_ease-out]`}
      >
        <div className="flex items-center justify-between mb-5">
          <h2 id={titleId} className="font-display text-2xl text-mist-100">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost !px-2 !py-1 text-lg" aria-label="Fechar" title="Fechar (Esc)">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  onConfirm,
  onCancel,
  danger,
}: {
  open: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  danger?: boolean;
}) {
  const ref = useDialog(open, onCancel);
  const titleId = useId();
  const messageId = useId();
  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4"
      onMouseDown={(e) => {
        // clicar no fundo (e só no fundo) cancela; é seguro porque nada é digitado aqui
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        ref={ref}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        tabIndex={-1}
        className="card w-full max-w-sm p-6 outline-none animate-[fadeIn_.18s_ease-out]"
      >
        <h3 id={titleId} className="font-display text-xl mb-2">
          {title}
        </h3>
        <p id={messageId} className="text-sm text-mist-500 mb-6">
          {message}
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancelar
          </button>
          <button type="button" className={danger ? "btn-danger" : "btn-primary"} onClick={onConfirm}>
            Confirmar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
