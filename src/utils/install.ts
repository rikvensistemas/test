// Guarda o convite de instalação do navegador (Chrome/Edge) para usar no botão.
let prompt: any = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; changed(); });
window.addEventListener("appinstalled", () => { prompt = null; changed(); });

export const canInstall = () => prompt !== null;
export const onInstallChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export async function install() {
  const p = prompt;
  if (!p) return;
  prompt = null;
  await p.prompt();
  changed();
}
