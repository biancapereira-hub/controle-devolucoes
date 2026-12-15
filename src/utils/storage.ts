import { AiConfig, ReturnRecord, TeamMember } from '../types'

const RECORDS_KEY = 'devolucoes_ecommerce_records_v1'
const AI_CONFIG_KEY = 'devolucoes_ecommerce_ai_config_v1'
const TEAM_KEY = 'devolucoes_ecommerce_team_v1'
const SKU_MEMORY_KEY = 'devolucoes_ecommerce_sku_memory_v1'

export function normalizeProductKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function loadSkuMemory(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SKU_MEMORY_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, string>
    }
  } catch {
    // ignore
  }
  return {}
}

export function saveSkuMemoryEntry(nomeItem: string, sku: string): void {
  const key = normalizeProductKey(nomeItem)
  const cleanSku = sku.trim()
  if (!key || key.length < 4 || !cleanSku) return
  try {
    const mem = loadSkuMemory()
    mem[key] = cleanSku
    localStorage.setItem(SKU_MEMORY_KEY, JSON.stringify(mem))
  } catch {
    // ignore storage quota errors
  }
}

export function mergeSkuMemory(entries: Record<string, string>): void {
  try {
    const mem = loadSkuMemory()
    const merged = { ...mem, ...entries }
    localStorage.setItem(SKU_MEMORY_KEY, JSON.stringify(merged))
  } catch {
    // ignore
  }
}

export function findSkuInMemory(
  nomeItem: string,
  records: ReturnRecord[] = []
): string {
  const key = normalizeProductKey(nomeItem)
  if (!key || key.length < 4) return ''

  const combined: Record<string, string> = {}
  for (const r of records) {
    if (!r.isExample && r.sku?.trim() && r.nomeItem?.trim()) {
      const k = normalizeProductKey(r.nomeItem)
      if (k) combined[k] = r.sku.trim()
    }
  }
  Object.assign(combined, loadSkuMemory())

  // 1. Exact normalized match
  if (combined[key]) return combined[key]

  // 2. Fuzzy match for minor OCR typos or truncated item titles
  const targetTokens = new Set(key.split(' ').filter((w) => w.length >= 2))
  if (targetTokens.size < 2) return ''

  let bestSku = ''
  let bestScore = 0
  for (const [savedKey, savedSku] of Object.entries(combined)) {
    if (savedKey.includes(key) || key.includes(savedKey)) {
      const ratio =
        Math.min(savedKey.length, key.length) /
        Math.max(savedKey.length, key.length)
      if (ratio >= 0.7 && ratio > bestScore) {
        bestScore = ratio
        bestSku = savedSku
      }
      continue
    }

    const savedTokens = new Set(
      savedKey.split(' ').filter((w) => w.length >= 2)
    )
    if (savedTokens.size < 2) continue
    let common = 0
    for (const t of targetTokens) {
      if (savedTokens.has(t)) common++
    }
    const minLen = Math.min(targetTokens.size, savedTokens.size)
    const overlap = common / minLen
    if (common >= 3 && overlap >= 0.75 && overlap > bestScore) {
      bestScore = overlap
      bestSku = savedSku
    }
  }

  return bestSku
}

export const DEFAULT_TEAM_MEMBERS: TeamMember[] = [
  { id: 'tm-1', nome: 'Bianca', setor: 'admin', pin: '1234' },
  { id: 'tm-2', nome: 'Carlos', setor: 'expedicao', pin: '1111' },
  { id: 'tm-3', nome: 'Ana', setor: 'expedicao', pin: '2222' },
]

export const DEFAULT_AI_CONFIG: AiConfig = {
  provider: 'local_ocr',
  apiKey: '',
  model: 'tesseract-por',
}

export const SAMPLE_RECORDS: ReturnRecord[] = [
  {
    id: 'ex-1',
    plataforma: 'Mercado Livre',
    idPedido: '2000009845123764',
    nomeCliente: 'Mariana Costa Silva',
    nomeItem: 'Kit 3 Potes Herméticos Vidro Borossilicato 1L',
    sku: 'KIT-POTE-VID-3X1L',
    quantidade: 1,
    estado: 'SP',
    motivo: 'Arrependimento / Desistência',
    codigoRastreio: 'MEL294810293BR',
    valor: 'R$ 119,90',
    dataPrevista: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    status: 'aguardando',
    condicaoChegada: '',
    observacoes: 'Exemplo inicial — devolução expressa em trânsito',
    criadoEm: new Date(Date.now() - 1 * 86400000).toISOString(),
    isExample: true,
  },
  {
    id: 'ex-2',
    plataforma: 'Shopee',
    idPedido: '261210A9K4M2XP',
    nomeCliente: 'Lucas Andrade',
    nomeItem: 'Garrafa Térmica Inox 750ml Parede Dupla Preta',
    sku: 'GAR-INOX-750-PT',
    quantidade: 1,
    estado: 'MG',
    motivo: 'Produto avariado no transporte',
    codigoRastreio: 'BR268491029384A',
    valor: 'R$ 74,50',
    dataPrevista: new Date().toISOString().slice(0, 10),
    status: 'recebido',
    condicaoChegada: 'embalagem_avariada',
    observacoes: 'Exemplo inicial — caixa chegou amassada, conferir tampa',
    cadastradoPor: 'Bianca',
    conferidoPor: 'Carlos',
    conferidoEm: new Date().toISOString(),
    criadoEm: new Date(Date.now() - 3 * 86400000).toISOString(),
    recebidoEm: new Date().toISOString(),
    isExample: true,
  },
  {
    id: 'ex-3',
    plataforma: 'TikTok Shop',
    idPedido: '577849102938471234',
    nomeCliente: 'Camila Ferreira',
    nomeItem: 'Escova Secadora Alisadora 3 em 1 Bivolt Rosa',
    sku: 'ESC-SEC-3EM1-RS',
    quantidade: 1,
    estado: 'RJ',
    motivo: 'Não serviu / Tamanho incorreto',
    codigoRastreio: 'TTK991827364BR',
    valor: 'R$ 89,90',
    dataPrevista: new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10),
    status: 'aguardando',
    condicaoChegada: '',
    observacoes: 'Exemplo inicial — cliente postou nos Correios',
    criadoEm: new Date(Date.now() - 2 * 86400000).toISOString(),
    isExample: true,
  },
  {
    id: 'ex-4',
    plataforma: 'Amazon',
    idPedido: '702-4819203-1928374',
    nomeCliente: 'Rafael Oliveira',
    nomeItem: 'Organizador de Maquiagem Acrílico Giratório 360°',
    sku: 'ORG-MAQ-ACR-360',
    quantidade: 2,
    estado: 'PR',
    motivo: 'Item errado / Divergente',
    codigoRastreio: 'AMZ774829103BR',
    valor: 'R$ 158,00',
    dataPrevista: new Date(Date.now() - 1 * 86400000).toISOString().slice(0, 10),
    status: 'contestacao',
    condicaoChegada: 'divergente',
    observacoes: 'Exemplo inicial — cliente devolveu apenas 1 unidade de 2',
    cadastradoPor: 'Bianca',
    conferidoPor: 'Ana',
    conferidoEm: new Date(Date.now() - 1 * 86400000).toISOString(),
    criadoEm: new Date(Date.now() - 5 * 86400000).toISOString(),
    recebidoEm: new Date(Date.now() - 1 * 86400000).toISOString(),
    isExample: true,
  },
]

export function loadRecords(): ReturnRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_KEY)
    if (!raw) return SAMPLE_RECORDS
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : SAMPLE_RECORDS
  } catch {
    return SAMPLE_RECORDS
  }
}

export function saveRecords(records: ReturnRecord[]): void {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records))
  } catch (err) {
    // Fallback: if localStorage quota is exceeded due to screenshots, strip oldest thumbnails
    console.warn('Erro ao salvar no localStorage, tentando compactar:', err)
    const stripped = records.map((r, idx) =>
      idx > 20 ? { ...r, screenshotThumb: undefined } : r
    )
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(stripped))
    } catch {
      // ignore
    }
  }
}

export function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY)
    if (!raw) return DEFAULT_AI_CONFIG
    const parsed = JSON.parse(raw)
    const config: AiConfig = {
      ...DEFAULT_AI_CONFIG,
      ...parsed,
    }
    if (
      config.provider === 'gemini' &&
      (config.model === 'gemini-2.5-flash' || config.model === 'gemini-2.0-flash')
    ) {
      config.model = 'gemini-3.5-flash-lite'
    }
    return config
  } catch {
    return DEFAULT_AI_CONFIG
  }
}

export function saveAiConfig(config: AiConfig): void {
  localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(config))
}

export function loadTeamMembers(): TeamMember[] {
  try {
    const raw = localStorage.getItem(TEAM_KEY)
    if (!raw) return DEFAULT_TEAM_MEMBERS
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_TEAM_MEMBERS
  } catch {
    return DEFAULT_TEAM_MEMBERS
  }
}

export function saveTeamMembers(members: TeamMember[]): void {
  localStorage.setItem(TEAM_KEY, JSON.stringify(members))
}

function escapeCsvCell(value: string | number | undefined): string {
  const str = String(value ?? '').replace(/\r?\n/g, ' ')
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function exportRecordsToCsv(records: ReturnRecord[]): void {
  const headers = [
    'Empresa',
    'Plataforma',
    'ID do Pedido',
    'Status',
    'Nome do Cliente',
    'Item / Produto',
    'SKU',
    'Qtd',
    'Estado (UF)',
    'Motivo da Devolução',
    'Código de Rastreio',
    'Pedido feito em',
    'Data da Solicitação',
    'Condição na Chegada',
    'Observações',
    'Cadastrado por',
    'Conferido por',
    'Data da Conferência',
    'Registrado em',
  ]

  const rows = records.map((r) => [
    r.loja ?? '',
    r.plataforma,
    r.idPedido,
    r.status,
    r.nomeCliente,
    r.nomeItem,
    r.sku,
    r.quantidade,
    r.estado,
    r.motivo,
    r.codigoRastreio,
    r.dataPedido ?? '',
    r.dataPrevista,
    r.condicaoChegada,
    r.observacoes,
    r.cadastradoPor ?? '',
    r.conferidoPor ?? '',
    r.conferidoEm ? new Date(r.conferidoEm).toLocaleString('pt-BR') : '',
    new Date(r.criadoEm).toLocaleString('pt-BR'),
  ])

  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => escapeCsvCell(cell)).join(';'))
      .join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `devolucoes-ecommerce-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

export function exportRecordsToJson(records: ReturnRecord[]): void {
  const blob = new Blob([JSON.stringify(records, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `backup-devolucoes-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  URL.revokeObjectURL(url)
}
