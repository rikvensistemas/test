import React, { useEffect, useRef, useState } from "react";
import { Modal } from "./Modal";
import { Icon } from "./Icon";
import { normalizeCode } from "../utils/barcode";

/* ==========================================================================
   LEITURA DE CÓDIGO DE BARRAS
   --------------------------------------------------------------------------
   Duas formas de ler, e as duas funcionam em qualquer tela que use estes
   componentes:

   1. BIPADOR (leitor USB ou Bluetooth): ele "digita" o código e aperta Enter.
      Basta o cursor estar no campo de busca (ScanSearchField) — ou, em telas
      sem campo em foco, o hook useBarcodeWedge escuta o bipador.

   2. CÂMERA do celular/computador: botão com ícone de código de barras abre a
      câmera. Usa o leitor nativo do navegador (BarcodeDetector) quando existe
      e, quando não existe (iPhone/Safari, Chrome no Windows), carrega a
      biblioteca ZXing só nesse momento — quem nunca abre a câmera não baixa nada.
   ========================================================================== */

/** Bipe curto de confirmação (agudo = leu; grave = não encontrou). Silencioso se o navegador bloquear áudio. */
let audioCtx: AudioContext | null = null;
export function beep(ok = true) {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "square";
    osc.frequency.value = ok ? 1200 : 220;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + (ok ? 0.09 : 0.22));
  } catch {
    /* sem áudio: só não apita */
  }
}

const NATIVE_FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "code_93", "itf", "codabar", "qr_code"];

/** Mensagem amigável para os erros mais comuns ao abrir a câmera. */
function cameraErrorMessage(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "O navegador bloqueou a câmera. Permita o acesso à câmera nesta página e tente de novo.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Nenhuma câmera foi encontrada neste aparelho.";
  if (name === "NotReadableError") return "A câmera está sendo usada por outro aplicativo. Feche-o e tente de novo.";
  if (!window.isSecureContext) return "A câmera só funciona em página segura (https).";
  return "Não foi possível abrir a câmera.";
}

/**
 * Janela com a câmera. `continuous` mantém a câmera aberta depois de cada
 * leitura (usado na venda: bipa vários produtos seguidos). Sem ele, fecha ao ler.
 */
export function BarcodeCameraModal({
  open,
  onClose,
  onScan,
  continuous = false,
  title = "Ler código de barras",
}: {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
  continuous?: boolean;
  title?: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);
  const [last, setLast] = useState<string | null>(null);
  // sempre os callbacks mais novos, sem reabrir a câmera a cada render
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let stopZxing: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastCode = "";
    let lastAt = 0;

    setError(null);
    setStarting(true);
    setLast(null);

    function handle(raw: string) {
      const code = normalizeCode(raw);
      if (!code) return;
      const now = Date.now();
      // a câmera "enxerga" o mesmo código várias vezes por segundo: conta uma só
      if (code === lastCode && now - lastAt < 2000) {
        lastAt = now;
        return;
      }
      lastCode = code;
      lastAt = now;
      beep(true);
      setLast(code);
      onScanRef.current(code);
      if (!continuous) onCloseRef.current();
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(window.isSecureContext ? "Este navegador não permite usar a câmera." : "A câmera só funciona em página segura (https).");
        setStarting(false);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch (err) {
        if (!cancelled) {
          setError(cameraErrorMessage(err));
          setStarting(false);
        }
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      video.setAttribute("playsinline", "true");
      try {
        await video.play();
      } catch {
        /* o navegador pode recusar o play automático; o vídeo ainda carrega */
      }
      if (cancelled) return;
      setStarting(false);

      const Detector = (window as any).BarcodeDetector;
      if (Detector) {
        try {
          let formats: string[] = NATIVE_FORMATS;
          if (typeof Detector.getSupportedFormats === "function") {
            const supported: string[] = await Detector.getSupportedFormats();
            formats = NATIVE_FORMATS.filter((f) => supported.includes(f));
          }
          if (formats.length > 0) {
            const detector = new Detector({ formats });
            const tick = async () => {
              if (cancelled) return;
              try {
                if (video.readyState >= 2) {
                  const found = await detector.detect(video);
                  if (found?.[0]?.rawValue) handle(found[0].rawValue);
                }
              } catch {
                /* quadro ruim: tenta no próximo */
              }
              if (!cancelled) timer = setTimeout(tick, 180);
            };
            tick();
            return;
          }
        } catch {
          /* cai para o ZXing abaixo */
        }
      }

      // Navegador sem leitor nativo: ZXing, baixado só agora.
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        if (cancelled) return;
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.CODE_93,
          BarcodeFormat.ITF,
          BarcodeFormat.CODABAR,
          BarcodeFormat.QR_CODE,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });
        const controls = await reader.decodeFromStream(stream!, video, (result) => {
          if (result) handle(result.getText());
        });
        stopZxing = () => controls.stop();
        if (cancelled) stopZxing();
      } catch {
        if (!cancelled) setError("Não foi possível iniciar o leitor de código de barras neste navegador.");
      }
    }

    start();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      try {
        stopZxing?.();
      } catch {
        /* já parou */
      }
      stream?.getTracks().forEach((t) => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [open, continuous]);

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-xl border border-ink-600 bg-black">
          <video ref={videoRef} muted playsInline className="aspect-[4/3] w-full object-cover" />
          {!error && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
              <div className="relative h-1/3 w-4/5 rounded-lg border-2 border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
                <div className="absolute inset-x-0 top-1/2 h-0.5 bg-red-500/80" />
              </div>
            </div>
          )}
          {starting && !error && <p className="absolute inset-0 flex items-center justify-center text-sm text-white/80">Abrindo a câmera...</p>}
        </div>
        {error ? (
          <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>
        ) : (
          <p className="text-sm text-mist-500">Aponte a câmera para o código de barras e deixe-o dentro do retângulo, bem iluminado.</p>
        )}
        {continuous && last && (
          <p className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success" aria-live="polite">
            Último código lido: <b className="font-mono">{last}</b>
          </p>
        )}
        <div className="flex justify-end">
          <button type="button" className="btn-secondary" onClick={onClose}>{continuous ? "Concluir" : "Cancelar"}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Botão que abre a câmera para ler um código. */
export function ScanButton({
  onScan,
  continuous,
  label,
  className = "btn-secondary",
  title = "Ler código de barras com a câmera",
}: {
  onScan: (code: string) => void;
  continuous?: boolean;
  label?: string;
  className?: string;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} title={title} aria-label={label || title}>
        <Icon name="barcode" size={16} />
        {label && <span className="ml-1.5">{label}</span>}
      </button>
      <BarcodeCameraModal open={open} onClose={() => setOpen(false)} onScan={onScan} continuous={continuous} />
    </>
  );
}

/**
 * Campo de busca que também lê código de barras.
 *  - digitando, filtra normalmente (onChange);
 *  - bipador: o código chega no campo e o Enter chama onSubmitCode;
 *  - câmera: o botão à direita chama onSubmitCode com o código lido.
 * Quem usa decide o que fazer com o código (adicionar ao carrinho, abrir o produto...).
 */
export function ScanSearchField({
  value,
  onChange,
  onSubmitCode,
  placeholder = "Pesquisar ou ler código de barras...",
  className = "",
  autoFocus,
  inputRef,
  continuousCamera,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmitCode?: (code: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  inputRef?: React.RefObject<HTMLInputElement>;
  /** Câmera continua aberta depois de cada leitura (tela de venda). */
  continuousCamera?: boolean;
}) {
  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    // Enter dentro de um formulário não deve enviá-lo: aqui ele significa "li um código".
    e.preventDefault();
    const code = normalizeCode(value);
    if (code && onSubmitCode) onSubmitCode(code);
  };
  return (
    <div className={`relative ${className}`}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist-500">
        <Icon name="search" size={16} />
      </span>
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
        placeholder={placeholder}
        aria-label={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        enterKeyHint="search"
        className="!pl-9 !pr-11"
      />
      {onSubmitCode && (
        <span className="absolute right-1.5 top-1/2 -translate-y-1/2">
          <ScanButton onScan={onSubmitCode} continuous={continuousCamera} className="btn-ghost !px-2 !py-1.5" />
        </span>
      )}
    </div>
  );
}

/** Campo de código de barras para formulários de cadastro: digita, bipa ou lê com a câmera. */
export function BarcodeField({
  value,
  onChange,
  onGenerate,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Se informado, mostra o botão "Gerar" (cria um código interno para produto sem etiqueta). */
  onGenerate?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="flex gap-2">
      <input
        className="min-w-0 flex-1 font-mono"
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        placeholder={placeholder || "Bipe ou digite o código"}
        onChange={(e) => onChange(e.target.value)}
        // o bipador termina com Enter: não pode enviar o formulário no meio do cadastro
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        onBlur={(e) => {
          const clean = normalizeCode(e.target.value);
          if (clean !== e.target.value) onChange(clean);
        }}
      />
      <ScanButton onScan={onChange} className="btn-secondary !px-2.5" />
      {onGenerate && (
        <button type="button" className="btn-secondary whitespace-nowrap !px-3 text-xs" onClick={onGenerate} title="Cria um código interno válido (EAN-13) para produtos sem código de barras">
          Gerar
        </button>
      )}
    </div>
  );
}
