import type { IconName } from "../components/Icon";

/**
 * SISTEMAS (segmentos) do ERP
 * ----------------------------------------------------------------------------
 * Ao criar o painel, a empresa escolhe qual sistema precisa:
 *
 *   - locacao : pedidos, estoque por período, agenda de retirada/devolução;
 *   - clinica : pacientes, agenda de consultas, prontuário e procedimentos;
 *   - oficina : clientes, veículos, ordens de serviço e peças.
 *
 * O segmento é gravado no documento do painel (tenants/{codigo}.segment) e
 * decide o menu, o dashboard e quais telas existem. Painéis antigos, criados
 * antes desta divisão, não têm o campo e continuam sendo "locacao".
 */
export type SegmentId = "locacao" | "clinica" | "oficina" | "loja";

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
    tone: "#1f8a62",
  },
  {
    id: "oficina",
    label: "Sistema para Oficinas",
    shortLabel: "Oficina",
    audience: "Para oficinas mecânicas, auto centers e funilarias",
    tagline: "Ordens de serviço, veículos dos clientes, peças em estoque e o caixa da oficina.",
    icon: "wrench",
    examples: ["Mecânica geral", "Auto elétrica", "Funilaria e pintura", "Motos"],
    highlights: ["Ordem de serviço com peças e mão de obra", "Veículos e histórico por placa", "Estoque de peças com alerta de mínimo"],
    companyPlaceholder: "Ex.: Auto Center Silva",
    signupHeadline: "Sua oficina no controle, da entrada do carro à entrega.",
    clientWord: "Cliente",
    serviceWord: "Serviço",
    staffWord: "Mecânico",
    tone: "#b4741a",
  },
  {
    id: "loja",
    label: "Sistema para Lojas",
    shortLabel: "Loja",
    audience: "Para lojinhas de roupa, joias, acessórios e presentes",
    tagline: "Vendas no balcão, produtos em estoque e o dinheiro da loja.",
    icon: "bag",
    examples: ["Roupas", "Joias e semijoias", "Calçados", "Presentes"],
    highlights: ["Venda rápida com baixa no estoque", "Alerta de estoque baixo", "Financeiro e despesas"],
    companyPlaceholder: "Ex.: Boutique Bella",
    signupHeadline: "Sua loja organizada, da vitrine ao caixa.",
    clientWord: "Cliente",
    serviceWord: "Produto",
    staffWord: "Vendedor",
    tone: "#b2405a",
  },
];

export function isSegmentId(value: unknown): value is SegmentId {
  return SEGMENTS.some((s) => s.id === value);
}

export function getSegment(id?: string | null): SegmentConfig {
  return SEGMENTS.find((s) => s.id === id) || SEGMENTS[0];
}
