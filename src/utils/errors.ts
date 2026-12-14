/**
 * Texto de um erro capturado com `catch (err: unknown)`.
 * Devolve "" quando não há mensagem — use com `||` para dar um texto padrão:
 *   setError(errorMessage(err) || "Não foi possível salvar.");
 */
export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err) {
    const m = (err as { message?: unknown }).message;
    if (typeof m === "string") return m;
  }
  return "";
}
