export type Item = { name: string; desc: string; price: string; image: string; pay: string };
export type Block = { type: "hero" | "texto" | "itens" | "links" | "agenda"; title: string; text: string; image: string; align: "left" | "center"; size: number; cols: number; items: Item[] };
export type Site = { published: boolean; theme: string; bg: string; fg: string; accent: string; font: string; radius: number; whatsapp: string; checkout?: boolean; blocks: Block[] };

export const THEMES: Record<string, [string, string, string, string]> = {
  "Claro": ["#ffffff", "#1c1f26", "#2563eb", "Poppins"],
  "Barbearia": ["#14110f", "#f3ece2", "#c89b5a", "Oswald"],
  "Boutique": ["#fdf7f5", "#3b2b2f", "#b4536b", "Playfair Display"],
  "Saúde": ["#f4faf9", "#12343b", "#0f766e", "Nunito"],
  "Oficina": ["#111418", "#eef1f4", "#f97316", "Barlow"],
};
export const FONTS = ["Poppins", "Nunito", "Barlow", "Oswald", "Playfair Display", "Lora", "Montserrat", "Dancing Script", "Bebas Neue", "Raleway"];
export const LABELS = { hero: "Capa", texto: "Texto", itens: "Produtos e serviços", links: "Redes sociais e links", agenda: "Agendamento" };

export const item = (): Item => ({ name: "", desc: "", price: "", image: "", pay: "" });
export const block = (type: Block["type"]): Block => ({
  type, title: type === "hero" ? "Sua marca aqui" : LABELS[type], text: "", image: "", align: "center", size: 2, cols: 3,
  items: type === "itens" || type === "links" ? [item()] : [],
});
export const EMPTY: Site = { published: false, theme: "Claro", bg: "#ffffff", fg: "#1c1f26", accent: "#2563eb", font: "Poppins", radius: 16, whatsapp: "", blocks: [block("hero"), block("itens")] };

/** Só aceita endereços https (evita links maliciosos na página pública). */
export const safeUrl = (u: string) => (/^https:\/\/[^\s"')]+$/i.test(u.trim()) ? u.trim() : "");
