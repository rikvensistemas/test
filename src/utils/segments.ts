import type { IconName } from "../components/Icon";

/**
 * SISTEMAS (segmentos) do ERP
 * ----------------------------------------------------------------------------
 * Ao criar o painel, a empresa escolhe qual sistema precisa:
 *
 *   - locacao : pedidos, estoque por período, agenda de retirada/devolução;
 *   - clinica : pacientes, agenda de consultas, prontuário e procedimentos;
 *   - oficina : clientes, veículos, ordens de serviço e peças;
 *   - loja    : vendas no balcão, produtos com estoque, clientes e caixa;
 *   - barbearia : barbearias e salões — agendamentos com clientes, equipe, serviços e faturamento.
 *
 * O segmento é gravado no documento do painel (tenants/{codigo}.segment) e
 * decide o menu, o dashboard e quais telas existem. Painéis antigos, criados
 * antes desta divisão, não têm o campo e continuam sendo "locacao".
 */
export type SegmentId = "locacao" | "clinica" | "oficina" | "loja" | "barbearia";

export const DEFAULT_SEGMENT_ID: SegmentId = "locacao";

export interface SegmentConfig {
  id: SegmentId;
  /** Nome completo, usado em títulos. */
  label: string;
  /** Nome curto, usado em botões e etiquetas. */
  shortLabel: string;
  /** "Para quem é" — frase do cartão de escolha. */
  audience: string;
  /** Uma frase sobre o que o sistema resolve. */
  tagline: string;
  icon: IconName;
  /** Exemplos de negócios que usam esse sistema. */
  examples: string[];
  /** O que vem pronto no painel (usado no cartão de escolha). */
  highlights: string[];
  /** Exemplo de nome de empresa para o campo do cadastro. */
  companyPlaceholder: string;
  /** Texto do título da lateral do cadastro. */
  signupHeadline: string;
  /** Nome de quem é atendido / de quem contrata. */
  clientWord: string;
  /** Nome do serviço cadastrado (procedimento / serviço / produto). */
  serviceWord: string;
  /** Nome de quem executa (profissional / mecânico). */
  staffWord: string;
  /** Cor da marca do sistema, só para realçar os cartões (hex). */
  tone: string;
}

export const SEGMENTS: SegmentConfig[] = [
  {
    id: "locacao",
    label: "Sistema de Locação",
    shortLabel: "Locação",
    audience: "Para quem aluga produtos e equipamentos",
    tagline: "Pedidos, estoque por período e agenda de retirada e devolução, sem conflito de datas.",
    icon: "package",
    examples: ["Trajes e moda festa", "Festas e eventos", "Equipamentos", "Veículos"],
    highlights: ["Pedidos de locação e venda", "Estoque com disponibilidade por período", "Contrato e retirada em PDF"],
    companyPlaceholder: "Ex.: Locadora Aurora",
    signupHeadline: "Seu painel de locação, pronto em poucos minutos.",
    clientWord: "Cliente",
    serviceWord: "Produto",
    staffWord: "Funcionário",
    tone: "#2f6fa3",
  },
  {
    id: "clinica",
    label: "Sistema para Clínicas",
    shortLabel: "Clínica",
    audience: "Para clínicas, consultórios e estúdios de saúde e estética",
    tagline: "Agenda de consultas, cadastro de pacientes, prontuário e faturamento num lugar só.",
    icon: "stethoscope",
    examples: ["Clínica médica", "Odontologia", "Psicologia", "Estética e fisioterapia"],
    highlights: ["Agenda por profissional, sem choque de horário", "Prontuário e histórico do paciente", "Procedimentos e faturamento"],
    companyPlaceholder: "Ex.: Clínica Vida",
    signupHeadline: "Sua clínica organizada, da recepção ao prontuário.",
    clientWord: "Paciente",
    serviceWord: "Procedimento",
    staffWord: "Profissional",
    tone: "#0f766e",
  },
  {
    id: "oficina",
    label: "Sistema para Oficinas",
    shortLabel: "Oficina",
    audience: "Para oficinas mecânicas, auto centers e funilarias (prestação de serviço)",
    tagline: "Ordens de serviço, veículos dos clientes, peças em estoque e o caixa da oficina.",
    icon: "wrench",
    examples: ["Mecânica geral", "Auto elétrica", "Funilaria e pintura", "Motos"],
    highlights: ["Ordem de serviço com peças e mão de obra", "Veículos e histórico por placa", "Estoque de peças com alerta de mínimo"],
    companyPlaceholder: "Ex.: Auto Center Silva",
    signupHeadline: "Sua oficina no controle, da entrada do carro à entrega.",
    clientWord: "Cliente",
    serviceWord: "Serviço",
    staffWord: "Mecânico",
    tone: "#c2410c",
  },
  {
    id: "loja",
    label: "Sistema para Lojas",
    shortLabel: "Loja",
    audience: "Para lojinhas, comércios e vendas no balcão",
    tagline: "Venda rápida no balcão, produtos com estoque, clientes e o caixa do dia, sem complicação.",
    icon: "store",
    examples: ["Roupas e acessórios", "Papelaria e presentes", "Mercearia e conveniência", "Cosméticos"],
    highlights: ["Tela de venda rápida com carrinho", "Produtos com estoque e alerta de mínimo", "Caixa do dia e vendas fiado"],
    companyPlaceholder: "Ex.: Lojinha da Ana",
    signupHeadline: "Sua loja vendendo e organizada, do balcão ao caixa.",
    clientWord: "Cliente",
    serviceWord: "Produto",
    staffWord: "Vendedor",
    tone: "#6d28d9",
  },
  {
    id: "barbearia",
    label: "Sistema para Barbearias e Salões",
    shortLabel: "Barbearia / Salão",
    audience: "Para barbearias, salões de beleza, estúdios e studios de unhas",
    tagline: "Seus clientes agendam sozinhos por um link, e você controla a agenda de cada profissional e o faturamento.",
    icon: "scissors",
    examples: ["Barbearia", "Salão de beleza", "Manicure e estética", "Studio de sobrancelhas"],
    highlights: ["Página de agendamento online com link próprio", "Agenda por profissional, sem choque de horário", "Sinal por Pix e faturamento do mês"],
    companyPlaceholder: "Ex.: Barbearia Dom Corte",
    signupHeadline: "Sua agenda cheia e organizada, sem ficar respondendo mensagem.",
    clientWord: "Cliente",
    serviceWord: "Serviço",
    staffWord: "Profissional",
    tone: "#be185d",
  },
];

export function isSegmentId(value: unknown): value is SegmentId {
  return SEGMENTS.some((s) => s.id === value);
}

export function getSegment(id?: string | null): SegmentConfig {
  return SEGMENTS.find((s) => s.id === id) || SEGMENTS[0];
}

/* ---------------------------------------------------------------------------
   Textos que dependem de QUANTOS sistemas existem. Ficam aqui, derivados da
   lista SEGMENTS, para a página não "esquecer" de atualizar um número escrito
   à mão quando um sistema novo é adicionado.
   ------------------------------------------------------------------------- */
const COUNT_WORDS = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];

/** Número por extenso em português (até dez; acima disso, o próprio algarismo). */
export function countWord(n: number): string {
  return COUNT_WORDS[n] ?? String(n);
}

/** Como cada sistema aparece numa frase ("para locação, clínicas, oficinas..."). */
const SEGMENT_PLURAL: Record<SegmentId, string> = {
  locacao: "locação",
  clinica: "clínicas",
  oficina: "oficinas",
  loja: "lojas",
  barbearia: "barbearias",
};

/** "locação, clínicas, oficinas, lojas e barbearias" — sempre em dia com SEGMENTS. */
export function segmentsSentence(): string {
  const names = SEGMENTS.map((s) => SEGMENT_PLURAL[s.id] ?? s.shortLabel.toLowerCase());
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}
