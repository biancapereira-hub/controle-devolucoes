export type Platform =
  | 'Mercado Livre'
  | 'Shopee'
  | 'TikTok Shop'
  | 'Amazon'
  | 'Magalu'
  | 'Shein'
  | 'Loja Própria'
  | 'Outro'

export type ReturnStatus =
  | 'aguardando'
  | 'recebido'
  | 'conferido'
  | 'contestacao'

export type InspectionCondition =
  | ''
  | 'intacto'
  | 'embalagem_avariada'
  | 'produto_avariado'
  | 'incompleto'
  | 'divergente'

export type TeamRole = 'admin' | 'expedicao'

export type StoreCompany = '' | 'RTB' | 'RISC' | 'SYS'

export const COMPANY_LABELS: Record<Exclude<StoreCompany, ''>, string> = {
  RTB: 'RTB',
  RISC: 'RISC Tech',
  SYS: 'SYS Solutions',
}

export const COMPANY_STYLES: Record<
  Exclude<StoreCompany, ''>,
  {
    bg: string
    text: string
    border: string
    activeBg: string
    activeText: string
    activeBorder: string
    dot: string
  }
> = {
  RTB: {
    bg: 'bg-blue-50',
    text: 'text-blue-950',
    border: 'border-blue-300',
    activeBg: 'bg-blue-950',
    activeText: 'text-white',
    activeBorder: 'border-blue-950',
    dot: 'bg-blue-950',
  },
  RISC: {
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-200',
    activeBg: 'bg-orange-500',
    activeText: 'text-white',
    activeBorder: 'border-orange-500',
    dot: 'bg-orange-500',
  },
  SYS: {
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
    activeBg: 'bg-teal-500',
    activeText: 'text-white',
    activeBorder: 'border-teal-500',
    dot: 'bg-teal-500',
  },
}

export const COMPANY_PLATFORMS: Record<
  Exclude<StoreCompany, ''>,
  Platform[]
> = {
  RTB: ['Shopee', 'Amazon', 'Mercado Livre', 'TikTok Shop'],
  RISC: ['Amazon', 'Shopee'],
  SYS: ['Mercado Livre', 'Shopee', 'TikTok Shop'],
}

export const ALL_COMPANIES: Array<Exclude<StoreCompany, ''>> = [
  'RTB',
  'RISC',
  'SYS',
]

export function getCompaniesForPlatform(
  platform: Platform
): Array<Exclude<StoreCompany, ''>> {
  const matches = ALL_COMPANIES.filter((c) =>
    COMPANY_PLATFORMS[c].includes(platform)
  )
  return matches.length > 0 ? matches : ALL_COMPANIES
}

export type LogisticsCategory =
  | ''
  | 'erro_separacao'
  | 'erro_quantidade'
  | 'erro_cor_modelo'
  | 'falha_embalagem'
  | 'nao_logistica'

export interface TeamMember {
  id: string
  nome: string
  setor: TeamRole
  pin: string
}

export interface ReturnRecord {
  id: string
  plataforma: Platform
  loja?: StoreCompany
  idPedido: string
  nomeCliente: string
  nomeItem: string
  sku: string
  quantidade: number
  estado: string
  motivo: string
  codigoRastreio: string
  valor: string
  dataPedido?: string
  dataPrevista: string
  categoriaLogistica?: LogisticsCategory
  status: ReturnStatus
  condicaoChegada: InspectionCondition
  observacoes: string
  screenshotThumb?: string
  screenshotThumb2?: string
  cadastradoPor?: string
  conferidoPor?: string
  conferidoEm?: string
  criadoEm: string
  recebidoEm?: string
  isExample?: boolean
}

export interface ExtractedReturnData {
  plataforma: Platform
  idPedido: string
  nomeCliente: string
  nomeItem: string
  sku: string
  quantidade: number
  estado: string
  motivo: string
  codigoRastreio: string
  valor: string
  dataPrevista: string
  observacoes: string
  camposEncontrados: string[]
  textoOcrBruto?: string
}

export type AiProvider = 'local_ocr' | 'gemini' | 'openai'

export interface AiConfig {
  provider: AiProvider
  apiKey: string
  model: string
}

export const PLATFORMS: Platform[] = [
  'Mercado Livre',
  'Shopee',
  'TikTok Shop',
  'Amazon',
  'Magalu',
  'Shein',
  'Loja Própria',
  'Outro',
]

export const PLATFORM_STYLES: Record<
  Platform,
  { bg: string; text: string; border: string; dot: string }
> = {
  'Mercado Livre': {
    bg: 'bg-amber-50',
    text: 'text-amber-900',
    border: 'border-amber-200',
    dot: 'bg-amber-400',
  },
  Shopee: {
    bg: 'bg-orange-50',
    text: 'text-orange-800',
    border: 'border-orange-200',
    dot: 'bg-orange-500',
  },
  'TikTok Shop': {
    bg: 'bg-zinc-900',
    text: 'text-white',
    border: 'border-zinc-800',
    dot: 'bg-pink-500',
  },
  Amazon: {
    bg: 'bg-sky-50',
    text: 'text-sky-900',
    border: 'border-sky-200',
    dot: 'bg-sky-600',
  },
  Magalu: {
    bg: 'bg-blue-50',
    text: 'text-blue-800',
    border: 'border-blue-200',
    dot: 'bg-blue-600',
  },
  Shein: {
    bg: 'bg-neutral-100',
    text: 'text-neutral-900',
    border: 'border-neutral-300',
    dot: 'bg-neutral-800',
  },
  'Loja Própria': {
    bg: 'bg-purple-50',
    text: 'text-purple-800',
    border: 'border-purple-200',
    dot: 'bg-purple-600',
  },
  Outro: {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-200',
    dot: 'bg-slate-500',
  },
}

export const STATUS_META: Record<
  ReturnStatus,
  {
    label: string
    shortLabel: string
    bg: string
    text: string
    border: string
    dot: string
  }
> = {
  aguardando: {
    label: 'Aguardando chegada',
    shortLabel: 'Aguardando',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  recebido: {
    label: 'Recebido (a conferir)',
    shortLabel: 'Recebido',
    bg: 'bg-blue-50',
    text: 'text-blue-800',
    border: 'border-blue-200',
    dot: 'bg-blue-500',
  },
  conferido: {
    label: 'Conferido OK',
    shortLabel: 'Conferido',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
  },
  contestacao: {
    label: 'Contestação / Problema',
    shortLabel: 'Contestação',
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
  },
}

export const CONDITION_LABELS: Record<InspectionCondition, string> = {
  '': 'Não informado',
  intacto: 'Intacto / Revendável',
  embalagem_avariada: 'Embalagem avariada',
  produto_avariado: 'Produto com avaria / defeito',
  incompleto: 'Incompleto / Faltando item',
  divergente: 'Produto divergente do enviado',
}

export const BRAZIL_STATES = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI',
  'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
]

export const COMMON_REASONS = [
  'Arrependimento / Desistência',
  'Não serviu / Tamanho incorreto',
  'Produto com defeito',
  'Produto avariado no transporte',
  'Item errado / Divergente',
  'Diferente do anunciado',
  'Entrega recusada / Ausente',
  'Pacote incompleto',
]
