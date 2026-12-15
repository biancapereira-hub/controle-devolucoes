import { LogisticsCategory, Platform, ReturnRecord } from '../types'

export const PLATFORM_SHORT_CODE: Record<Platform, string> = {
  Shopee: 'SHP',
  Amazon: 'AMZ',
  'Mercado Livre': 'MLB',
  'TikTok Shop': 'TTK',
  Magalu: 'MAG',
  Shein: 'SHN',
  'Loja Própria': 'LOJA',
  Outro: 'OUT',
}

export const LOGISTICS_CATEGORY_LABELS: Record<
  Exclude<LogisticsCategory, ''>,
  string
> = {
  erro_separacao: 'Erro de separação',
  erro_quantidade: 'Erro de quantidade',
  erro_cor_modelo: 'Erro de cor/modelo',
  falha_embalagem: 'Possível falha de embalagem',
  nao_logistica: 'Não logística (fora do relatório)',
}

export function inferLogisticsCategory(
  rec: Pick<ReturnRecord, 'categoriaLogistica' | 'motivo' | 'observacoes' | 'condicaoChegada'>
): Exclude<LogisticsCategory, ''> {
  if (rec.categoriaLogistica) return rec.categoriaLogistica

  const text = `${rec.motivo} ${rec.observacoes} ${rec.condicaoChegada}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  // Non-logistics (excluded from weekly logistics report)
  if (
    /arrependimento|desistencia|comprado por engano|mudou de ideia|nao serviu|nao e mais necessario|atraso|endereco|nao gostou|tamanho nao/.test(
      text
    )
  ) {
    return 'nao_logistica'
  }

  // Quantity errors
  if (
    /apenas uma unidade|faltando|incompleto|falta peca|quantidade errada|veio so 1|veio 1/.test(
      text
    ) ||
    rec.condicaoChegada === 'incompleto'
  ) {
    return 'erro_quantidade'
  }

  // Packaging / damage
  if (
    /amassad|quebrad|danificad|avariad|riscad|mal embalad|embalagem.*danific|rasgo|dano|defeito/.test(
      text
    ) ||
    rec.condicaoChegada === 'produto_avariado' ||
    rec.condicaoChegada === 'embalagem_avariada'
  ) {
    return 'falha_embalagem'
  }

  // Color / voltage / model
  if (
    /127v|220v|voltagem|cor diferente|cor errada|modelo diferente|nao esta de acordo com as caracteristicas|descricao imprecisa/.test(
      text
    )
  ) {
    return 'erro_cor_modelo'
  }

  // Picking / separation errors
  if (
    /incorreto|trocad|errado|foi enviad|enviada uma|enviado um|item errado|divergente/.test(
      text
    ) ||
    rec.condicaoChegada === 'divergente'
  ) {
    return 'erro_separacao'
  }

  return 'nao_logistica'
}

export function getRecordReportDate(rec: ReturnRecord): string {
  if (rec.dataPrevista && /^\d{4}-\d{2}-\d{2}$/.test(rec.dataPrevista)) {
    return rec.dataPrevista
  }
  return rec.criadoEm.slice(0, 10)
}

export function inferOrderDate(rec: ReturnRecord): string {
  if (rec.dataPedido && /^\d{4}-\d{2}-\d{2}$/.test(rec.dataPedido)) {
    return rec.dataPedido
  }
  // Shopee order IDs start with YYMMDD (e.g. 261130KPWPAJ8F -> 2026-11-30)
  if (rec.plataforma === 'Shopee') {
    const m = rec.idPedido.match(/^(\d{2})(\d{2})(\d{2})[A-Z0-9]{6,}$/i)
    if (m) {
      const y = `20${m[1]}`
      const mo = Number(m[2])
      const d = Number(m[3])
      if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        return `${y}-${m[2]}-${m[3]}`
      }
    }
  }
  return ''
}

export function formatDateBR(iso?: string): string {
  if (!iso) return '—'
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return iso
  return `${m[3]}/${m[2]}/${m[1]}`
}

export function getWeekBounds(offsetWeeks = 0): { start: string; end: string } {
  const now = new Date()
  const day = now.getDay() // 0=Sun, 1=Mon
  const diffToMonday = day === 0 ? -6 : 1 - day
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(now.getDate() + diffToMonday + offsetWeeks * 7)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  const toIso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`
  return { start: toIso(monday), end: toIso(sunday) }
}
