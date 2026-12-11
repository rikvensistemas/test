import type { IconName } from "../components/Icon";

/**
 * Nichos de locação. O nicho escolhido na criação do painel define:
 *  - quais recursos aparecem (medidas, provas);
 *  - as categorias de cliente do pedido;
 *  - sugestões de tipo/categoria ao cadastrar produtos.
 * Tudo pode ser ajustado depois pelo administrador do painel — o nicho é só
 * o ponto de partida.
 */
export type NicheId = "trajes" | "eventos" | "equipamentos" | "audiovisual" | "veiculos" | "outros";

export interface NicheConfig {
  id: NicheId;
  label: string;
  /** Frase curta para o cartão de escolha. */
  tagline: string;
  /** Exemplos de itens alugados nesse nicho. */
  examples: string[];
  icon: IconName;
  productTypes: string[];
  categories: string[];
  clientCategories: { id: string; label: string }[];
  features: {
    /** Medidas de terno/vestido no pedido + tela "Ajuda com medidas". */
    measures: boolean;
    /** Data de prova no pedido. */
    fittings: boolean;
  };
}

export const DEFAULT_NICHE_ID: NicheId = "trajes";

export const NICHES: NicheConfig[] = [
  {
    id: "trajes",
    label: "Trajes e moda festa",
    tagline: "Ternos, vestidos, noivas e looks para cerimônia.",
    examples: ["Ternos", "Vestidos de festa", "Noivas", "Acessórios"],
    icon: "bag",
    productTypes: ["Terno", "Vestido", "Blazer", "Acessório"],
    categories: ["Masculino", "Feminino", "Noivas", "Infantil", "Acessórios"],
    clientCategories: [
      { id: "noivo", label: "Noivo(a)" },
      { id: "padrinho_madrinha", label: "Padrinho/Madrinha" },
      { id: "debutante", label: "Debutante" },
      { id: "formando", label: "Formando(a)" },
      { id: "convidado", label: "Convidado(a)" },
    ],
    features: { measures: true, fittings: true },
  },
  {
    id: "eventos",
    label: "Festas e eventos",
    tagline: "Mesas, cadeiras, decoração, brinquedos e som.",
    examples: ["Mesas e cadeiras", "Decoração", "Pula-pula", "Som e iluminação"],
    icon: "calendar",
    productTypes: ["Mobiliário", "Decoração", "Brinquedo", "Som e luz", "Louça e utensílios"],
    categories: ["Mesas", "Cadeiras", "Toalhas", "Painéis", "Infláveis", "Buffet"],
    clientCategories: [
      { id: "casamento", label: "Casamento" },
      { id: "aniversario", label: "Aniversário" },
      { id: "corporativo", label: "Corporativo" },
      { id: "formatura", label: "Formatura" },
      { id: "outro", label: "Outro evento" },
    ],
    features: { measures: false, fittings: false },
  },
  {
    id: "equipamentos",
    label: "Equipamentos e ferramentas",
    tagline: "Máquinas, andaimes e ferramentas para obra e jardim.",
    examples: ["Betoneiras", "Andaimes", "Furadeiras", "Roçadeiras"],
    icon: "package",
    productTypes: ["Máquina", "Ferramenta elétrica", "Andaime", "Compressor", "Gerador"],
    categories: ["Construção", "Jardinagem", "Limpeza", "Elétrica", "Pintura"],
    clientCategories: [
      { id: "obra", label: "Obra" },
      { id: "reforma", label: "Reforma" },
      { id: "industria", label: "Indústria" },
      { id: "pessoa_fisica", label: "Pessoa física" },
    ],
    features: { measures: false, fittings: false },
  },
  {
    id: "audiovisual",
    label: "Foto, vídeo e som",
    tagline: "Câmeras, lentes, iluminação e áudio por diária.",
    examples: ["Câmeras", "Lentes", "Refletores", "Microfones"],
    icon: "image",
    productTypes: ["Câmera", "Lente", "Iluminação", "Áudio", "Tripé e suporte"],
    categories: ["Foto", "Vídeo", "Iluminação", "Áudio", "Acessórios"],
    clientCategories: [
      { id: "produtora", label: "Produtora" },
      { id: "fotografo", label: "Fotógrafo(a)" },
      { id: "evento", label: "Evento" },
      { id: "pessoa_fisica", label: "Pessoa física" },
    ],
    features: { measures: false, fittings: false },
  },
  {
    id: "veiculos",
    label: "Veículos e transporte",
    tagline: "Carros, motos, bicicletas e utilitários por período.",
    examples: ["Carros", "Motos", "Bicicletas", "Utilitários"],
    icon: "truck",
    productTypes: ["Carro", "Moto", "Bicicleta", "Utilitário", "Van"],
    categories: ["Econômico", "SUV", "Executivo", "Carga", "Passeio"],
    clientCategories: [
      { id: "passeio", label: "Passeio" },
      { id: "viagem", label: "Viagem" },
      { id: "trabalho", label: "Trabalho" },
      { id: "empresa", label: "Empresa" },
    ],
    features: { measures: false, fittings: false },
  },
  {
    id: "outros",
    label: "Outro tipo de locação",
    tagline: "Comece em branco e monte do seu jeito.",
    examples: ["Qualquer item", "Você define as categorias"],
    icon: "settings",
    productTypes: [],
    categories: [],
    clientCategories: [
      { id: "pessoa_fisica", label: "Pessoa física" },
      { id: "empresa", label: "Empresa" },
      { id: "evento", label: "Evento" },
    ],
    features: { measures: false, fittings: false },
  },
];

export function getNiche(id?: string | null): NicheConfig {
  return NICHES.find((n) => n.id === id) || NICHES[0];
}

/** Rótulos antigos (pedidos criados antes de existirem nichos). */
const LEGACY_CLIENT_CATEGORY_LABELS: Record<string, string> = {
  noivo: "Noivo(a)",
  padrinho_madrinha: "Padrinho/Madrinha",
  debutante: "Debutante",
  formando: "Formando(a)",
  convidado: "Convidado(a)",
};

/** Nome amigável da categoria do cliente (procura no nicho, depois nos rótulos antigos). */
export function clientCategoryLabel(id: string | undefined | null, niche: NicheConfig): string {
  if (!id) return "—";
  return (
    niche.clientCategories.find((c) => c.id === id)?.label ||
    LEGACY_CLIENT_CATEGORY_LABELS[id] ||
    id
  );
}
