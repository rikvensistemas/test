import { Timestamp } from "firebase/firestore";

/** ---------- USUÁRIOS / PERMISSÕES ---------- */

export type ModuleKey =
  | "dashboard"
  | "clients"
  | "orders"
  | "products"
  | "financial"
  | "reports"
  | "contracts"
  | "withdrawal"
  | "settings"
  | "cashFlow"
  | "expenses"
  | "calendar"
  | "invoices"
  // Sistema para clínicas
  | "patients"
  | "appointments"
  | "records"
  // Sistema para oficinas
  | "vehicles"
  | "serviceOrders"
  | "parts"
  // Sistema para lojas
  | "sales"
  | "storeProducts"
  // Usados pela clínica e pela oficina
  | "staff"
  | "catalog"
  // AGENDAMENTOS COM CLIENTES (existe em todos os sistemas)
  | "bookings";

export type PermissionAction =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "print"
  | "downloadPdf"
  | "sendEmail";

export type Permissions = Record<ModuleKey, Partial<Record<PermissionAction, boolean>>>;

export type UserRole = "admin" | "manager" | "seller" | "assistant";

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  manager: "Gerente",
  seller: "Vendedor(a)",
  assistant: "Assistente",
};

export interface AppUser {
  id: string; // uid do Firebase Auth
  loginUsername: string; // nome usado no login
  email: string; // e-mail interno vinculado (e-mail de acesso da conta)
  name: string;
  role: UserRole;
  active: boolean;
  permissions: Permissions;
  createdAt?: Timestamp;
}

/** ---------- CLIENTES ---------- */

export interface Client {
  id: string;
  fullName: string;
  cpf: string;
  rg?: string;
  birthDate?: string;
  birthPlace?: string;
  phone: string;
  whatsapp: string;
  email?: string;
  cep: string;
  city?: string;
  address?: string;
  neighborhood?: string;
  instagram?: string;
  motherName?: string;
  notes?: string;
  availableCredit: number;
  photoUrl?: string; // URL opcional digitada manualmente (sem upload)
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** ---------- PRODUTOS / ESTOQUE ---------- */

export type ProductStatus =
  | "disponivel"
  | "reservado"
  | "em_prova"
  | "alugado"
  | "lavanderia"
  | "manutencao"
  | "indisponivel";

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  disponivel: "Disponível",
  reservado: "Reservado",
  em_prova: "Em prova",
  alugado: "Alugado",
  lavanderia: "Lavanderia",
  manutencao: "Manutenção",
  indisponivel: "Indisponível",
};

export interface Product {
  id: string;
  productType: string; // Tipo do produto
  category: string;
  subcategory?: string;
  name: string;
  internalCode: string;
  barcode?: string;
  qrCode?: string;
  brand?: string;
  color?: string;
  size?: string;
  gender?: string;
  material?: string;
  supplier?: string;
  costValue: number;
  rentValue: number;
  saleValue: number;
  purchaseDate?: string;
  notes?: string;
  photoUrl?: string; // URL opcional (sem upload)

  /** Componentes internos do produto (ex.: Paletó, Calça, Colete de um
   * terno). Genérico — qualquer produto pode ter, não só ternos. Vazio ou
   * ausente = produto sem componentes, funciona como sempre funcionou.
   * A disponibilidade de cada componente é calculada por período (mesma
   * lógica de conflito de datas), não por um contador fixo separado. */
  componentNames?: string[];

  totalQuantity: number;
  availableQuantity: number;
  reservedQuantity: number;
  fittingQuantity: number; // em prova
  rentedQuantity: number;
  laundryQuantity: number;
  maintenanceQuantity: number;
  unavailableQuantity: number;

  status: ProductStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** ---------- PEDIDOS ---------- */

export type OrderType = "venda" | "locacao";

export type OrderStatus =
  | "orcamento"
  | "confirmado"
  | "em_prova"
  | "ajuste_andamento"
  | "pronto_retirada"
  | "retirado"
  | "devolvido"
  | "finalizado"
  | "cancelado";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  orcamento: "Orçamento",
  confirmado: "Confirmado",
  em_prova: "Em prova",
  ajuste_andamento: "Ajuste em andamento",
  pronto_retirada: "Pronto para retirada",
  retirado: "Retirado",
  devolvido: "Devolvido",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

/** Status disponíveis no seletor comum de "andamento do pedido". Não inclui
 * "cancelado" de propósito — cancelar exige aprovação de admin/gerente pelo
 * fluxo dedicado (menu do pedido), não pelo seletor rápido de status. */
export const CHANGEABLE_ORDER_STATUSES = Object.entries(ORDER_STATUS_LABELS).filter(
  ([key]) => key !== "cancelado"
) as [OrderStatus, string][];

export type PaymentMethod =
  | "dinheiro"
  | "pix"
  | "credito"
  | "debito"
  | "credito_cliente";

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  credito: "Cartão de crédito",
  debito: "Cartão de débito",
  credito_cliente: "Crédito do cliente",
};

/** Id da categoria do cliente. As opções vêm do nicho do painel (utils/niches.ts); os ids antigos continuam válidos. */
export type ClientCategory = string;

/** Rótulos dos ids antigos (painel RIKVEN). Para exibir, prefira clientCategoryLabel(). */
export const CLIENT_CATEGORY_LABELS: Record<string, string> = {
  noivo: "Noivo(a)",
  padrinho_madrinha: "Padrinho/Madrinha",
  debutante: "Debutante",
  formando: "Formando(a)",
  convidado: "Convidado(a)",
};

export interface OrderItem {
  productId: string;
  productName: string;
  internalCode: string;
  quantity: number;
  unitValue: number; // rentValue ou saleValue conforme o tipo do pedido
  /** Só relevante se o produto tiver componentNames. Quais componentes
   * foram locados nessa linha (ex.: ["Paletó","Colete"]). Pedidos antigos
   * sem esse campo, num produto com componentes, são tratados como se
   * tivessem selecionado o conjunto completo (compatibilidade). */
  components?: string[];
  /** Acréscimo aplicado direto no valor desta peça (não aparece no contrato).
   * `unitValue` já inclui esse acréscimo; `baseUnitValue` é o preço original. */
  baseUnitValue?: number;
  surchargeIncluded?: number;
  /** Medidas da peça (terno/blazer ou vestido). Uso interno: NÃO aparecem no
   * contrato. Uma entrada por unidade do item (índice 0 = 1ª unidade). */
  measureKind?: MeasureKind;
  measures?: MeasureValues[];
}

/** Tipo de peça que exige medidas no pedido. */
export type MeasureKind = "terno" | "vestido";
/** Valores digitados (texto), indexados pelas chaves de utils/measures.ts. */
export type MeasureValues = Record<string, string>;

/** Como o acréscimo do pedido foi lançado:
 * - "peca": somado ao valor de uma peça — o contrato NÃO mostra acréscimo;
 * - "contrato": aparece no contrato, junto com o motivo. */
export type SurchargeMode = "peca" | "contrato";

export interface Order {
  id: string;
  orderNumber: string; // DS-000001
  clientId: string;
  clientName: string;
  clientCpf: string;
  clientPhone: string;
  type: OrderType;
  items: OrderItem[];

  clientCategory: ClientCategory;
  clientCategoryNotes?: string; // uso interno — nunca aparece no contrato

  /** Anfitrião do evento (opcional): outro cliente cadastrado (noivo, noiva, aniversariante...)
   *  ao qual este pedido pertence. Serve só para organizar — não tem valor, crédito nem pagamento. */
  hostClientId?: string;
  hostName?: string; // cópia do nome, para exibir mesmo se o cadastro mudar

  orderDate: string;
  eventDate?: string;
  fittingDate?: string;
  fittingTime?: string;
  fittingNotes?: string;
  pickupDate?: string;
  pickupTime?: string;
  returnDate?: string;
  returnTime?: string;
  /** Peças já ajustadas, marcadas na lista de separação (chaves de utils/adjustments.ts). */
  adjustedPieces?: string[];
  /** Status anterior à primeira marcação, para voltar a ele se tudo for desmarcado. */
  statusBeforeAdjust?: OrderStatus;

  discount: number;
  surcharge: number; // só o acréscimo "visível" (modo contrato); o aplicado em peça fica embutido no item
  surchargeMode?: SurchargeMode | null;
  surchargeReason?: string; // motivo mostrado no contrato (modo contrato)
  creditUsed: number;
  amountPaid: number;
  paymentMethod: PaymentMethod;
  cardBrand?: string;

  totalValue: number; // soma dos itens
  openValue: number; // total - desconto + acréscimo - crédito usado - pago

  orderDetails?: string; // aparece no contrato
  internalNotes?: string; // não aparece no contrato

  status: OrderStatus;
  sellerId?: string;
  sellerName?: string;

  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** ---------- LOGS ---------- */

export interface LogEntry {
  id?: string;
  userId: string;
  userName: string;
  action: string;
  module: ModuleKey | "auth" | "cashFlow" | "orders";
  recordId?: string;
  details?: string;
  createdAt?: Timestamp;
}

/** ---------- CONFIGURAÇÕES (Empresa / Contrato / Retirada) ---------- */

export interface CompanySettings {
  tradeName: string; // Nome fantasia
  legalName: string; // Razão social
  cnpj: string;
  address: string;
  phone: string;
  email: string;
  /**
   * "Também vendo produtos": clínicas, barbearias/salões e oficinas que vendem
   * produtos no balcão (além dos serviços) ligam isto e ganham as telas de
   * Produtos (estoque, código de barras) e Vendas. A loja sempre tem as duas.
   */
  sellsProducts?: boolean;
}

export interface DocumentSettings {
  title: string;
  introText: string;
  clauses: string[]; // uma cláusula por item
  footer: string;
  clientSignatureLabel: string; // ex: "Nome completo + CPF"
  companySignatureLabel: string; // ex: "Razão social"
}

/** ---------- FINANCEIRO: PAGAMENTOS ---------- */

export interface Payment {
  id: string;
  orderId: string;
  orderNumber: string;
  clientName: string;
  amount: number;
  method: PaymentMethod;
  cardBrand?: string;
  /** Só relevante para "credito" — em quantas vezes a compra foi parcelada (1 a 12). */
  installments?: number;
  date: string; // YYYY-MM-DD
  registeredBy: string;
  registeredByName: string;
  createdAt?: Timestamp;
}

/** ---------- DESPESAS ---------- */

export type ExpenseCategory =
  | "energia"
  | "internet"
  | "lavanderia"
  | "costureira"
  | "funcionarios"
  | "material"
  | "aluguel"
  | "insumos"
  | "pecas"
  | "mercadoria"
  | "marketing"
  | "impostos"
  | "outras";

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  energia: "Energia",
  internet: "Internet",
  lavanderia: "Lavanderia",
  costureira: "Costureira",
  funcionarios: "Funcionários",
  material: "Material",
  aluguel: "Aluguel",
  insumos: "Insumos e materiais",
  pecas: "Compra de peças",
  mercadoria: "Compra de mercadoria",
  marketing: "Marketing",
  impostos: "Impostos e taxas",
  outras: "Outras despesas",
};

/** Categorias de despesa que aparecem no cadastro, conforme o sistema do painel. */
export const EXPENSE_CATEGORIES_BY_SEGMENT: Record<"locacao" | "clinica" | "oficina" | "loja" | "barbearia", ExpenseCategory[]> = {
  locacao: ["energia", "internet", "lavanderia", "costureira", "funcionarios", "material", "outras"],
  clinica: ["aluguel", "energia", "internet", "funcionarios", "insumos", "marketing", "impostos", "outras"],
  oficina: ["aluguel", "energia", "internet", "funcionarios", "pecas", "insumos", "marketing", "impostos", "outras"],
  loja: ["aluguel", "energia", "internet", "funcionarios", "mercadoria", "marketing", "impostos", "outras"],
  barbearia: ["aluguel", "energia", "internet", "funcionarios", "insumos", "marketing", "impostos", "outras"],
};

export interface Expense {
  id: string;
  category: ExpenseCategory;
  description?: string;
  amount: number;
  date: string; // YYYY-MM-DD
  createdAt?: Timestamp;
}

/** ---------- CAIXA (CONTROLE DE CAIXA) ---------- */

export interface CashEntry {
  id: string;
  type: "entrada" | "saida" | "sangria";
  amount: number;
  description: string;
  userName: string;
  createdAt: string; // ISO datetime, gerado no cliente
}

/** ---------- NOTA FISCAL (controle — não emite de verdade, só rastreia) ---------- */

export type InvoiceStatus = "pendente" | "emitida" | "nao_aplicavel";

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  pendente: "Pendente",
  emitida: "Emitida",
  nao_aplicavel: "Não vai emitir",
};

/** Um documento por pedido (id = orderId) — guarda só o controle de "vai
 * emitir nota fiscal?" e o acompanhamento, numa coleção própria separada
 * do pedido, para nunca interferir nos dados/cálculos do pedido em si. */
export interface Invoice {
  id: string; // = orderId
  orderId: string;
  orderNumber: string;
  clientName: string;
  totalValue: number; // cópia do valor do pedido, só para referência rápida na lista
  willIssue: boolean;
  status: InvoiceStatus;
  invoiceNumber?: string;
  issueDate?: string; // YYYY-MM-DD
  notes?: string;
  updatedBy?: string;
  updatedByName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CashRegister {
  id: string; // ID gerado automaticamente — dá para ter mais de um por dia
  date: string; // YYYY-MM-DD
  status: "aberto" | "fechado";
  openingBalance: number;
  entries: CashEntry[];
  closingBalance?: number;
  /** Quanto de pagamento de pedido (detectado automaticamente) foi contado
   * nesta sessão até o fechamento — usado para dividir corretamente o
   * total do dia quando há mais de um caixa aberto/fechado na mesma data. */
  closingSystemInflow?: number;
  openedBy?: string;
  openedByName?: string;
  closedBy?: string;
  closedByName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** ---------- AGENDA (eventos personalizados; provas/retiradas/devoluções
 *  vêm diretamente dos pedidos e não precisam ser duplicadas aqui) ---------- */

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time?: string;
  description?: string;
  clientId?: string;
  clientName?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
}

export type AgendaItemType = "evento" | "prova" | "retirada" | "devolucao";

export interface AgendaItem {
  type: AgendaItemType;
  date: string;
  time?: string;
  title: string;
  subtitle?: string;
  orderId?: string;
  orderNumber?: string;
  eventId?: string;
  clientId?: string;
}


/** =====================================================================
 *  SISTEMAS PARA CLÍNICA E OFICINA
 *  ===================================================================== */

/** Pagamento lançado direto numa consulta ou ordem de serviço. */
export type SegmentPaymentMethod = Exclude<PaymentMethod, "credito_cliente">;

export interface SegmentPayment {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  method: SegmentPaymentMethod;
  note?: string;
  registeredByName?: string;
}

/** Quem executa o serviço: profissional (clínica) ou mecânico (oficina). */
export interface StaffMember {
  id: string;
  name: string;
  /** Especialidade (clínica) ou função (oficina). */
  role: string;
  /** Registro profissional (CRM, CRO, CRP...). Só faz sentido na clínica. */
  registry?: string;
  phone?: string;
  /** Cor usada para identificar a pessoa na agenda (hex). */
  color?: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Procedimento (clínica) ou serviço de mão de obra (oficina). */
export interface CatalogItem {
  id: string;
  photoUrl?: string;
  name: string;
  category?: string;
  price: number;
  /** Duração estimada, em minutos. */
  durationMin: number;
  notes?: string;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** ---------- CLÍNICA ---------- */

export interface Patient {
  id: string;
  fullName: string;
  cpf?: string;
  birthDate?: string;
  sex?: "F" | "M" | "O";
  phone: string;
  whatsapp?: string;
  email?: string;
  city?: string;
  address?: string;
  /** Convênio / plano de saúde (vazio = particular). */
  insurance?: string;
  insuranceNumber?: string;
  allergies?: string;
  medications?: string;
  emergencyContact?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AppointmentStatus = "agendado" | "confirmado" | "em_atendimento" | "concluido" | "faltou" | "cancelado";

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  agendado: "Agendado",
  confirmado: "Confirmado",
  em_atendimento: "Em atendimento",
  concluido: "Concluído",
  faltou: "Faltou",
  cancelado: "Cancelado",
};

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  patientPhone?: string;
  staffId: string;
  staffName: string;
  serviceId?: string;
  serviceName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  durationMin: number;
  status: AppointmentStatus;
  price: number;
  discount: number;
  payments: SegmentPayment[];
  amountPaid: number;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Uma anotação do prontuário (evolução do atendimento). */
export interface MedicalRecord {
  id: string;
  patientId: string;
  appointmentId?: string;
  date: string; // YYYY-MM-DD
  staffName: string;
  complaint: string; // queixa / motivo
  diagnosis?: string;
  conduct?: string; // conduta / procedimento realizado
  prescription?: string;
  notes?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
}

/** ---------- OFICINA ---------- */

export interface Vehicle {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year?: string;
  color?: string;
  fuel?: string;
  km?: number;
  chassis?: string;
  clientId: string;
  clientName: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Part {
  id: string;
  photoUrl?: string;
  code: string;
  name: string;
  brand?: string;
  supplier?: string;
  location?: string; // prateleira / gaveta
  costValue: number;
  saleValue: number;
  quantity: number;
  /** Abaixo (ou igual) disso, aparece o alerta de estoque baixo. */
  minQuantity: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type ServiceOrderStatus = "orcamento" | "aprovado" | "em_execucao" | "aguardando_peca" | "pronto" | "entregue" | "cancelado";

export const SERVICE_ORDER_STATUS_LABELS: Record<ServiceOrderStatus, string> = {
  orcamento: "Orçamento",
  aprovado: "Aprovado",
  em_execucao: "Em execução",
  aguardando_peca: "Aguardando peça",
  pronto: "Pronto p/ retirada",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export interface ServiceOrderItem {
  kind: "servico" | "peca";
  /** id do serviço do catálogo ou da peça do estoque (vazio = item avulso). */
  refId?: string;
  name: string;
  quantity: number;
  unitValue: number;
}

export interface ServiceOrder {
  id: string;
  number: string; // OS-000001
  clientId: string;
  clientName: string;
  clientPhone?: string;
  vehicleId: string;
  vehiclePlate: string;
  vehicleDesc: string; // "Fiat Uno 2012 · Prata"
  km?: number;
  complaint: string; // defeito relatado pelo cliente
  diagnosis?: string;
  staffId?: string;
  staffName?: string;
  items: ServiceOrderItem[];
  discount: number;
  totalValue: number; // itens − desconto
  amountPaid: number;
  openValue: number;
  payments: SegmentPayment[];
  status: ServiceOrderStatus;
  entryDate: string;
  expectedDate?: string;
  deliveredDate?: string;
  /** As peças já foram baixadas do estoque (evita baixar duas vezes). */
  stockDeducted?: boolean;
  internalNotes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** ---------- LOJA ---------- */

/** Produto à venda na loja (não confundir com o "produto de locação"). */
export interface StoreProduct {
  id: string;
  photoUrl?: string;
  code: string; // código interno ou de barras
  name: string;
  category?: string;
  costValue: number;
  saleValue: number;
  quantity: number;
  /** Abaixo (ou igual) disso, aparece o alerta de estoque baixo. */
  minQuantity: number;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SaleItem {
  /** id do produto no estoque (vazio = item avulso, sem baixa de estoque). */
  productId?: string;
  name: string;
  quantity: number;
  unitValue: number;
  /** Custo na hora da venda — guarda o lucro mesmo que o custo mude depois. */
  costValue?: number;
}

export type SaleStatus = "concluida" | "cancelada";

export interface Sale {
  id: string;
  number: string; // VD-000001
  date: string; // YYYY-MM-DD
  clientId?: string;
  clientName: string; // "Consumidor" quando não escolhe cliente
  items: SaleItem[];
  discount: number;
  totalValue: number;
  amountPaid: number;
  /** Quanto ainda falta receber (venda fiado / parcial). */
  openValue: number;
  payments: SegmentPayment[];
  status: SaleStatus;
  sellerName: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}


/** =====================================================================
 *  AGENDAMENTOS COM CLIENTES
 *  Página pública de agendamento (link externo, sem login) + painel interno.
 *  Coleções do painel: bookingConfig (doc "main"), bookingServices,
 *  bookingStaff, bookings e bookingSlots (horários ocupados, sem dados pessoais).
 *  ===================================================================== */

/** "HH:MM" -> "HH:MM" (início e fim de uma faixa de horário). */
export interface TimeRange {
  start: string;
  end: string;
}

/** Folga / bloqueio de agenda de uma pessoa da equipe. */
export interface BookingTimeOff {
  id: string;
  date: string; // YYYY-MM-DD
  allDay: boolean;
  start?: string;
  end?: string;
}

/** Quem atende os clientes: horários de trabalho por dia da semana, pausas e folgas. */
export interface BookingStaff {
  id: string;
  name: string;
  /** Função / especialidade mostrada na página (ex.: Barbeiro, Esteticista). */
  role?: string;
  photoUrl?: string;
  bio?: string;
  /** Cor na agenda interna (hex). */
  color?: string;
  active: boolean;
  /** Horários de trabalho: chave "0" (domingo) a "6" (sábado). Dia sem faixa = folga. */
  weekly: Record<string, TimeRange[]>;
  /** Pausas diárias (almoço etc.), valem para todos os dias de trabalho. */
  breaks: TimeRange[];
  timeOff: BookingTimeOff[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type BookingPaymentMode = "free" | "deposit" | "full";

export const BOOKING_PAYMENT_MODE_LABELS: Record<BookingPaymentMode, string> = {
  free: "Gratuito (sem cobrança)",
  deposit: "Cobrar um sinal",
  full: "Cobrar o valor total",
};

/** Tipo de agendamento que o cliente pode escolher (corte, consulta, prova, reunião...). */
export interface BookingService {
  id: string;
  name: string;
  description?: string;
  category?: string;
  imageUrl?: string;
  durationMin: number;
  /** Intervalo depois do atendimento (limpeza, preparo), em minutos. */
  bufferMin: number;
  price: number;
  paymentMode: BookingPaymentMode;
  depositType: "fixed" | "percent";
  depositValue: number;
  /** Quem pode atender. Vazio = qualquer pessoa ativa da equipe. */
  staffIds: string[];
  /** Aparece na página pública? */
  active: boolean;
  order?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type PixKeyType = "cpf" | "cnpj" | "email" | "telefone" | "aleatoria";

export const PIX_KEY_TYPE_LABELS: Record<PixKeyType, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  telefone: "Telefone",
  aleatoria: "Chave aleatória",
};

export interface BookingPixConfig {
  enabled: boolean;
  keyType: PixKeyType;
  key: string;
  beneficiary: string;
  city: string;
  /** Foto do QR Code (opcional). */
  qrUrl?: string;
  instructions?: string;
}

/** Personalização da página pública e regras gerais (documento bookingConfig/main). */
export interface BookingConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  description: string;
  buttonLabel: string;
  coverUrl?: string;
  logoUrl?: string;
  accent: string; // hex
  theme: "light" | "dark" | "auto";
  phone?: string;
  whatsapp?: string;
  instagram?: string;
  address?: string;
  mapsUrl?: string;
  policy?: string;
  successMessage?: string;
  minAdvanceHours: number;
  maxDaysAhead: number;
  /** De quantos em quantos minutos os horários aparecem (múltiplo de 15). */
  slotStepMin: number;
  /** true = o agendamento já nasce confirmado; false = o dono aprova. */
  autoConfirm: boolean;
  askEmail: boolean;
  askNotes: boolean;
  showPrices: boolean;
  showStaffPhotos: boolean;
  /** Deixa o cliente escolher "sem preferência" de profissional. */
  allowAnyStaff: boolean;
  closedDates: string[];
  pix: BookingPixConfig;
  updatedAt?: Timestamp;
}

export type BookingStatus = "pendente" | "confirmado" | "concluido" | "faltou" | "cancelado";

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pendente: "Aguardando confirmação",
  confirmado: "Confirmado",
  concluido: "Concluído",
  faltou: "Faltou",
  cancelado: "Cancelado",
};

export type BookingPaymentStatus = "nao_exigido" | "pendente" | "informado" | "pago";

export const BOOKING_PAYMENT_STATUS_LABELS: Record<BookingPaymentStatus, string> = {
  nao_exigido: "Sem cobrança",
  pendente: "Pagamento pendente",
  informado: "Pagamento informado",
  pago: "Pago",
};

export interface Booking {
  id: string;
  /** Código curto para o cliente citar (ex.: K7M2QX). */
  code: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  notes?: string;
  serviceId: string;
  serviceName: string;
  staffId: string;
  staffName: string;
  /** O cliente escolheu "sem preferência" e o sistema distribuiu. */
  staffAny?: boolean;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  durationMin: number;
  bufferMin: number;
  price: number;
  /** Valor que precisa ser pago para garantir o horário (sinal ou total). */
  amountDue: number;
  paymentStatus: BookingPaymentStatus;
  payments: SegmentPayment[];
  amountPaid: number;
  status: BookingStatus;
  source: "link" | "painel";
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/** Horário ocupado (um bloco de 15 min de uma pessoa). Sem nenhum dado do cliente. */
export interface BookingSlot {
  id: string;
  staffId: string;
  date: string;
  cell: string; // HHMM
  bookingId: string;
}
