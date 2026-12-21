/**
 * CÓDIGO DE BARRAS
 * ----------------------------------------------------------------------------
 * Tudo que o sistema precisa para trabalhar com bipador (leitor USB/Bluetooth,
 * que "digita" o código e aperta Enter) ou com a câmera do celular:
 *
 *   - normalizeCode : limpa o que o leitor mandou (espaços, quebras de linha);
 *   - sameCode      : compara dois códigos (EAN-13 e UPC-A com zero à esquerda são o mesmo);
 *   - findByCode    : acha o item cujo código bate EXATAMENTE com o lido;
 *   - generateEan13 : cria um código interno válido para produto sem etiqueta de fábrica;
 *   - code128Svg    : desenha o código de barras (para imprimir etiquetas).
 */

/** Remove espaços, quebras de linha e caracteres de controle que alguns leitores acrescentam. */
export function normalizeCode(raw: string): string {
  // eslint-disable-next-line no-control-regex
  return String(raw ?? "").replace(/[\u0000-\u001f\u007f\s]+/g, "").trim();
}

const DIGITS = /^\d+$/;

/**
 * Dois códigos são o mesmo produto? Ignora maiúsculas e, para códigos só de
 * números, os zeros à esquerda (um UPC-A de 12 dígitos é o EAN-13 com um 0 na frente).
 */
export function sameCode(a?: string | null, b?: string | null): boolean {
  const x = normalizeCode(a || "").toLowerCase();
  const y = normalizeCode(b || "").toLowerCase();
  if (!x || !y) return false;
  if (x === y) return true;
  if (DIGITS.test(x) && DIGITS.test(y) && x.length >= 8 && y.length >= 8) {
    return x.replace(/^0+/, "") === y.replace(/^0+/, "");
  }
  return false;
}

/**
 * Procura, na lista, o item cujo código (qualquer um dos informados em `codes`)
 * bate exatamente com o lido. Se mais de um bater, devolve o primeiro.
 */
export function findByCode<T>(items: T[], scanned: string, codes: (item: T) => (string | undefined | null)[]): T | undefined {
  const code = normalizeCode(scanned);
  if (!code) return undefined;
  return items.find((item) => codes(item).some((c) => sameCode(c, code)));
}

/** Dígito verificador do EAN-13 (recebe os 12 primeiros dígitos). */
export function ean13CheckDigit(first12: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

/** O texto é um EAN-13 válido? */
export function isValidEan13(code: string): boolean {
  return /^\d{13}$/.test(code) && ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);
}

/**
 * Gera um código EAN-13 interno. Começa com 2 (faixa reservada pela GS1 para
 * uso dentro da própria loja, então nunca conflita com código de fábrica).
 * `exists` deixa quem chama garantir que o código ainda não está em uso.
 */
export function generateEan13(exists: (code: string) => boolean = () => false): string {
  for (let tries = 0; tries < 50; tries++) {
    const bytes = crypto.getRandomValues(new Uint32Array(2));
    const body = "2" + String((bytes[0] * 4294967296 + bytes[1]) % 100000000000).padStart(11, "0");
    const code = body + ean13CheckDigit(body);
    if (!exists(code)) return code;
  }
  // Praticamente impossível; devolve o último gerado mesmo assim.
  const body = "2" + String(Date.now()).padStart(11, "0").slice(-11);
  return body + ean13CheckDigit(body);
}

/* ---------------------------------------------------------------------------
   Code 128 (subconjunto B) — aceita letras, números e símbolos, e é lido por
   qualquer leitor comum. Usado para imprimir etiquetas.
   ------------------------------------------------------------------------- */

/** Larguras (barra, espaço, barra, espaço, barra, espaço) dos 107 símbolos. */
const C128: string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

const START_B = 104;
const STOP = 106;

/** Sequência de larguras dos módulos (1 = barra fina) do texto em Code 128-B. */
export function code128Modules(text: string): number[] {
  const chars = Array.from(text).filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) <= 126);
  const values = chars.map((ch) => ch.charCodeAt(0) - 32);
  let checksum = START_B;
  values.forEach((v, i) => (checksum += v * (i + 1)));
  checksum %= 103;
  const symbols = [START_B, ...values, checksum, STOP];
  return symbols.flatMap((s) => C128[s].split("").map(Number));
}

/**
 * Desenha o código de barras como SVG (string pronta para colar no HTML de
 * impressão). Devolve texto vazio se não houver nada a desenhar.
 */
export function code128Svg(text: string, opts: { height?: number; moduleWidth?: number; showText?: boolean } = {}): string {
  const clean = Array.from(text || "").filter((ch) => ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) <= 126).join("");
  if (!clean) return "";
  const { height = 46, moduleWidth = 1.6, showText = true } = opts;
  const widths = code128Modules(clean);
  const quiet = 10; // zona de silêncio dos dois lados
  let x = quiet;
  let bars = "";
  widths.forEach((w, i) => {
    const px = w * moduleWidth;
    if (i % 2 === 0) bars += `<rect x="${x.toFixed(2)}" y="0" width="${px.toFixed(2)}" height="${height}" fill="#000"/>`;
    x += px;
  });
  const total = x + quiet;
  const textH = showText ? 14 : 0;
  const esc = clean.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total.toFixed(2)} ${height + textH}" width="${total.toFixed(0)}" height="${height + textH}" role="img" aria-label="Código de barras ${esc}"><rect width="100%" height="100%" fill="#fff"/>${bars}${
    showText ? `<text x="${(total / 2).toFixed(2)}" y="${height + 11}" font-family="monospace" font-size="11" text-anchor="middle" fill="#000">${esc}</text>` : ""
  }</svg>`;
}
