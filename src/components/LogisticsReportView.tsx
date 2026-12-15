import React, { useMemo, useState } from 'react'
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Printer,
  Store,
} from 'lucide-react'
import {
  COMPANY_LABELS,
  LogisticsCategory,
  ReturnRecord,
  StoreCompany,
  getCompaniesForPlatform,
} from '../types'
import {
  LOGISTICS_CATEGORY_LABELS,
  PLATFORM_SHORT_CODE,
  formatDateBR,
  getRecordReportDate,
  getWeekBounds,
  inferLogisticsCategory,
  inferOrderDate,
} from '../utils/logisticsReport'

interface LogisticsReportViewProps {
  records: ReturnRecord[]
  onUpdateRecord: (updated: ReturnRecord) => void
}

const STANDARD_OBSERVATION =
  'Este relatório contém apenas ocorrências relacionadas aos processos de separação, conferência, embalagem e expedição. Casos de desistência do cliente, atrasos de transporte, problemas de endereço ou outras situações externas não estão incluídos.'

function shiftIsoDate(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  dt.setDate(dt.getDate() + days)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`
}

function diffDaysInclusive(start: string, end: string): number {
  const [sy, sm, sd] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  const a = new Date(sy, sm - 1, sd).getTime()
  const b = new Date(ey, em - 1, ed).getTime()
  return Math.max(1, Math.round((b - a) / (24 * 60 * 60 * 1000)) + 1)
}

function formatProductLine(rec: ReturnRecord): string {
  const qtyPrefix = rec.quantidade > 1 ? `x${rec.quantidade} ` : ''
  const skuSuffix = rec.sku ? ` ${rec.sku}` : ''
  return `${qtyPrefix}${rec.nomeItem}${skuSuffix}`.trim()
}

function formatProblemLine(rec: ReturnRecord): string {
  const parts: string[] = []
  if (rec.motivo.trim()) parts.push(rec.motivo.trim())
  if (rec.observacoes.trim()) parts.push(rec.observacoes.trim())
  return parts.join(' - ') || 'Não informado'
}

type StoreFilter = 'todas' | 'RISC_SYS' | 'RTB' | 'RISC' | 'SYS'

function matchesStoreFilter(
  loja: StoreCompany | undefined,
  filter: StoreFilter
): boolean {
  if (filter === 'todas') return true
  if (filter === 'RISC_SYS') return loja === 'RISC' || loja === 'SYS'
  return (loja ?? '') === filter
}

export const LogisticsReportView: React.FC<LogisticsReportViewProps> = ({
  records,
  onUpdateRecord,
}) => {
  const thisWeek = useMemo(() => getWeekBounds(0), [])
  const [startDate, setStartDate] = useState(thisWeek.start)
  const [endDate, setEndDate] = useState(thisWeek.end)
  const [storeFilter, setStoreFilter] = useState<StoreFilter>('todas')
  const [customAttentionNote, setCustomAttentionNote] = useState('')
  const [showExcluded, setShowExcluded] = useState(false)
  const [copied, setCopied] = useState(false)

  const realRecords = useMemo(
    () => records.filter((r) => !r.isExample),
    [records]
  )

  const inRangeRecords = useMemo(() => {
    return realRecords
      .filter((r) => {
        const d = getRecordReportDate(r)
        if (startDate && d < startDate) return false
        if (endDate && d > endDate) return false
        if (!matchesStoreFilter(r.loja, storeFilter)) {
          return false
        }
        return true
      })
      .sort((a, b) =>
        getRecordReportDate(a).localeCompare(getRecordReportDate(b))
      )
  }, [realRecords, startDate, endDate, storeFilter])

  const { included, excluded } = useMemo(() => {
    const inc: Array<{
      rec: ReturnRecord
      cat: Exclude<LogisticsCategory, ''>
    }> = []
    const exc: ReturnRecord[] = []
    for (const rec of inRangeRecords) {
      const cat = inferLogisticsCategory(rec)
      if (cat === 'nao_logistica') {
        exc.push(rec)
      } else {
        inc.push({ rec, cat })
      }
    }
    return { included: inc, excluded: exc }
  }, [inRangeRecords])

  // Previous period comparison for "Pontos de Atenção"
  const prevPeriodCount = useMemo(() => {
    if (!startDate || !endDate) return 0
    const span = diffDaysInclusive(startDate, endDate)
    const prevEnd = shiftIsoDate(startDate, -1)
    const prevStart = shiftIsoDate(prevEnd, -(span - 1))
    return realRecords.filter((r) => {
      const d = getRecordReportDate(r)
      if (d < prevStart || d > prevEnd) return false
      if (!matchesStoreFilter(r.loja, storeFilter)) return false
      return inferLogisticsCategory(r) !== 'nao_logistica'
    }).length
  }, [realRecords, startDate, endDate, storeFilter])

  const summary = useMemo(() => {
    const groups = {
      erro_separacao: [] as ReturnRecord[],
      erro_quantidade: [] as ReturnRecord[],
      erro_cor_modelo: [] as ReturnRecord[],
      falha_embalagem: [] as ReturnRecord[],
    }
    for (const item of included) {
      if (item.cat in groups) {
        groups[item.cat as keyof typeof groups].push(item.rec)
      }
    }
    return groups
  }, [included])

  // Detect recurring products / SKUs in this period
  const recurringItems = useMemo(() => {
    const counts = new Map<
      string,
      { label: string; count: number; stores: Set<string> }
    >()
    for (const { rec } of included) {
      const key = (rec.sku || rec.nomeItem).trim().toLowerCase()
      if (!key) continue
      const existing = counts.get(key)
      const label = rec.sku ? `${rec.nomeItem} (${rec.sku})` : rec.nomeItem
      if (existing) {
        existing.count += 1
        if (rec.loja) existing.stores.add(rec.loja)
      } else {
        counts.set(key, {
          label,
          count: 1,
          stores: new Set(rec.loja ? [rec.loja] : []),
        })
      }
    }
    return Array.from(counts.values())
      .filter((x) => x.count >= 2)
      .sort((a, b) => b.count - a.count)
  }, [included])

  const reportTitle =
    storeFilter === 'RISC_SYS'
      ? 'RELATÓRIO DE OCORRÊNCIAS LOGÍSTICAS RISC E SYS'
      : storeFilter === 'todas'
        ? 'RELATÓRIO DE OCORRÊNCIAS LOGÍSTICAS RTB, RISC E SYS'
        : `RELATÓRIO DE OCORRÊNCIAS LOGÍSTICAS — ${COMPANY_LABELS[storeFilter].toUpperCase()}`

  const autoInsights = useMemo(() => {
    const pts: Array<{ title: string; body: string }> = []
    if (prevPeriodCount > 0 || included.length > 0) {
      if (prevPeriodCount > included.length) {
        pts.push({
          title: 'Queda no Volume Geral',
          body: `O total recuou de ${prevPeriodCount} para ${included.length} ocorrência(s) neste período em relação ao período anterior.`,
        })
      } else if (included.length > prevPeriodCount && prevPeriodCount > 0) {
        pts.push({
          title: 'Aumento no Volume Geral',
          body: `O total subiu de ${prevPeriodCount} para ${included.length} ocorrência(s) em relação ao período anterior. Vale reforçar a conferência na bancada.`,
        })
      } else if (included.length > 0 && prevPeriodCount === included.length) {
        pts.push({
          title: 'Volume Estável',
          body: `O total manteve-se em ${included.length} ocorrência(s), igual ao período anterior.`,
        })
      }
    }

    if (recurringItems.length > 0) {
      const names = recurringItems
        .slice(0, 3)
        .map(
          (i) =>
            `${i.label} (${i.count}x${
              i.stores.size > 0 ? ` — ${Array.from(i.stores).join('/')}` : ''
            })`
        )
        .join('; ')
      pts.push({
        title: 'Reincidência de Produtos / SKUs',
        body: `Itens com mais de uma ocorrência no período: ${names}. Vale revisar a separação e o preenchimento interno da embalagem desses SKUs.`,
      })
    }

    if (summary.falha_embalagem.length >= 2) {
      pts.push({
        title: 'Atenção à Embalagem',
        body: `Foram registradas ${summary.falha_embalagem.length} possíveis falhas de embalagem (quebra/amassamento) no período.`,
      })
    }

    if (summary.erro_separacao.length >= 2) {
      pts.push({
        title: 'Atenção à Separação',
        body: `Foram registrados ${summary.erro_separacao.length} erros de separação (produto trocado/incorreto). Reforçar conferência por SKU antes do despacho.`,
      })
    }

    return pts
  }, [prevPeriodCount, included.length, recurringItems, summary])

  const applyPreset = (preset: 'this_week' | 'last_week' | '7d' | '30d') => {
    if (preset === 'this_week') {
      const b = getWeekBounds(0)
      setStartDate(b.start)
      setEndDate(b.end)
    } else if (preset === 'last_week') {
      const b = getWeekBounds(-1)
      setStartDate(b.start)
      setEndDate(b.end)
    } else {
      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(now.getDate()).padStart(2, '0')}`
      setStartDate(shiftIsoDate(today, preset === '7d' ? -6 : -29))
      setEndDate(today)
    }
  }

  const buildPlainText = () => {
    const lines: string[] = [
      reportTitle,
      `Período: ${formatDateBR(startDate)} a ${formatDateBR(endDate)}`,
      `Total de ocorrências relacionadas à logística: ${included.length}`,
      '',
      'OCORRÊNCIAS',
      '',
    ]

    included.forEach(({ rec }, idx) => {
      const code = PLATFORM_SHORT_CODE[rec.plataforma] ?? 'OUT'
      const storeTag = rec.loja ? ` (${rec.loja})` : ''
      const orderDate = inferOrderDate(rec)
      lines.push(`${idx + 1}. Pedido: ${code} ${rec.idPedido}${storeTag}`)
      lines.push(
        `Feito em: ${formatDateBR(orderDate)}  Reclamação em: ${formatDateBR(
          getRecordReportDate(rec)
        )}`
      )
      lines.push(`Produto: ${formatProductLine(rec)}`)
      lines.push(`Problema: ${formatProblemLine(rec)}`)
      lines.push('')
    })

    const listDetails = (arr: ReturnRecord[]) =>
      arr.length > 0
        ? ` (${arr.map((r) => `${r.nomeItem}${r.sku ? ` ${r.sku}` : ''}`).join('; ')})`
        : ''

    lines.push('RESUMO DA SEMANA')
    lines.push(
      `Erros de separação: ${summary.erro_separacao.length}${listDetails(
        summary.erro_separacao
      )}`
    )
    lines.push(
      `Erros de quantidade: ${summary.erro_quantidade.length}${listDetails(
        summary.erro_quantidade
      )}`
    )
    lines.push(
      `Erros de cor/modelo: ${summary.erro_cor_modelo.length}${listDetails(
        summary.erro_cor_modelo
      )}`
    )
    lines.push(
      `Possíveis falhas de embalagem: ${summary.falha_embalagem.length}${listDetails(
        summary.falha_embalagem
      )}`
    )
    lines.push('')

    if (autoInsights.length > 0 || customAttentionNote.trim()) {
      lines.push('PONTOS DE ATENÇÃO PARA A PRÓXIMA SEMANA')
      for (const pt of autoInsights) {
        lines.push(`${pt.title}: ${pt.body}`)
      }
      if (customAttentionNote.trim()) {
        lines.push(customAttentionNote.trim())
      }
      lines.push('')
    }

    lines.push('OBSERVAÇÕES')
    lines.push(STANDARD_OBSERVATION)

    return lines.join('\n')
  }

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainText())
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // Fallback: open print or ignore
    }
  }

  const renderSummaryDetails = (arr: ReturnRecord[]) => {
    if (arr.length === 0) return null
    return (
      <span className="font-normal text-slate-600">
        {' '}
        (
        {arr
          .map((r) => `${r.nomeItem}${r.sku ? ` ${r.sku}` : ''}`)
          .join('; ')}
        )
      </span>
    )
  }

  return (
    <div className="space-y-5">
      {/* Controls Bar (hidden when printing) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Calendar className="h-4 w-4 text-indigo-600" />
              Período:
            </span>
            <button
              type="button"
              onClick={() => applyPreset('this_week')}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
            >
              Esta semana
            </button>
            <button
              type="button"
              onClick={() => applyPreset('last_week')}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
            >
              Semana passada
            </button>
            <button
              type="button"
              onClick={() => applyPreset('7d')}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
            >
              Últimos 7 dias
            </button>
            <button
              type="button"
              onClick={() => applyPreset('30d')}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
            >
              Últimos 30 dias
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {copied ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  Texto copiado!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-slate-500" />
                  Copiar texto
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Printer className="h-4 w-4" />
              Imprimir / Salvar PDF
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
          <div className="flex items-center gap-1.5">
            <label className="text-xs text-slate-500">De:</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <label className="text-xs text-slate-500">Até:</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <Store className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value as StoreFilter)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="todas">Todas (RTB, RISC Tech e SYS Solutions)</option>
              <option value="RISC_SYS">RISC Tech + SYS Solutions</option>
              <option value="RTB">Somente RTB</option>
              <option value="RISC">Somente RISC Tech</option>
              <option value="SYS">Somente SYS Solutions</option>
            </select>
          </div>
          <span className="ml-auto text-xs text-slate-500">
            {included.length} ocorrência(s) logística(s) • {excluded.length}{' '}
            fora do relatório
          </span>
        </div>
      </section>

      {/* Printable Report Sheet */}
      <article
        id="logistics-report-sheet"
        className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
      >
        {/* Report Header */}
        <header className="border-b border-slate-200 pb-5">
          <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            {reportTitle}
          </h2>
          <p className="mt-2 text-sm text-slate-700">
            <strong>Período:</strong> {formatDateBR(startDate)} a{' '}
            {formatDateBR(endDate)}
          </p>
          <p className="mt-1 text-sm text-slate-700">
            <strong>Total de ocorrências relacionadas à logística:</strong>{' '}
            <span className="font-bold text-slate-900">{included.length}</span>
          </p>
        </header>

        {/* OCORRÊNCIAS */}
        <section className="mt-6">
          <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            OCORRÊNCIAS
          </h3>

          {included.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-8 text-center text-sm text-slate-500">
              <FileText className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              Nenhuma ocorrência logística registrada entre{' '}
              <strong>{formatDateBR(startDate)}</strong> e{' '}
              <strong>{formatDateBR(endDate)}</strong>.
              {excluded.length > 0 && (
                <p className="mt-1 text-xs text-slate-400">
                  Há {excluded.length} devolução(ões) marcadas como "Não
                  logística" abaixo — você pode incluí-las se desejar.
                </p>
              )}
            </div>
          ) : (
            <ol className="mt-4 space-y-5">
              {included.map(({ rec, cat }, idx) => {
                const code = PLATFORM_SHORT_CODE[rec.plataforma] ?? 'OUT'
                const orderDate = inferOrderDate(rec)
                return (
                  <li
                    key={rec.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/50 p-4 print:break-inside-avoid print:rounded-none print:border-0 print:bg-transparent print:p-0 print:pb-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm text-slate-900">
                        <strong className="font-bold">
                          {idx + 1}. Pedido:
                        </strong>{' '}
                        <span className="font-mono">
                          {code} {rec.idPedido}
                        </span>
                        {rec.loja && (
                          <span className="ml-1 font-semibold">
                            ({rec.loja})
                          </span>
                        )}
                      </p>

                      {/* Quick inline controls (screen only) */}
                      <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                        <select
                          value={rec.loja ?? ''}
                          onChange={(e) =>
                            onUpdateRecord({
                              ...rec,
                              loja: e.target.value as StoreCompany,
                            })
                          }
                          title="Empresa / Loja"
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="">Empresa: —</option>
                          {getCompaniesForPlatform(rec.plataforma).map((c) => (
                            <option key={c} value={c}>
                              {COMPANY_LABELS[c]}
                            </option>
                          ))}
                        </select>
                        <select
                          value={cat}
                          onChange={(e) =>
                            onUpdateRecord({
                              ...rec,
                              categoriaLogistica: e.target
                                .value as LogisticsCategory,
                            })
                          }
                          title="Classificação no relatório"
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="erro_separacao">
                            Erro de separação
                          </option>
                          <option value="erro_quantidade">
                            Erro de quantidade
                          </option>
                          <option value="erro_cor_modelo">
                            Erro de cor/modelo
                          </option>
                          <option value="falha_embalagem">
                            Falha de embalagem
                          </option>
                          <option value="nao_logistica">
                            Remover (Não logística)
                          </option>
                        </select>
                      </div>
                    </div>

                    <p className="mt-1 text-sm text-slate-800">
                      <strong>Feito em:</strong> {formatDateBR(orderDate)}{' '}
                      <strong className="ml-3">Reclamação em:</strong>{' '}
                      {formatDateBR(getRecordReportDate(rec))}
                    </p>
                    <p className="mt-1 text-sm text-slate-800">
                      <strong>Produto:</strong> {formatProductLine(rec)}
                    </p>
                    <p className="mt-1 text-sm text-slate-800">
                      <strong>Problema:</strong> {formatProblemLine(rec)}
                    </p>
                  </li>
                )
              })}
            </ol>
          )}
        </section>

        {/* RESUMO DA SEMANA */}
        <section className="mt-8 border-t border-slate-200 pt-6 print:break-inside-avoid">
          <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            RESUMO DA SEMANA
          </h3>
          <div className="mt-3 space-y-2 text-sm text-slate-800">
            <p>
              <strong>Erros de separação:</strong>{' '}
              {summary.erro_separacao.length}
              {renderSummaryDetails(summary.erro_separacao)}
            </p>
            <p>
              <strong>Erros de quantidade:</strong>{' '}
              {summary.erro_quantidade.length}
              {renderSummaryDetails(summary.erro_quantidade)}
            </p>
            <p>
              <strong>Erros de cor/modelo:</strong>{' '}
              {summary.erro_cor_modelo.length}
              {renderSummaryDetails(summary.erro_cor_modelo)}
            </p>
            <p>
              <strong>Possíveis falhas de embalagem:</strong>{' '}
              {summary.falha_embalagem.length}
              {renderSummaryDetails(summary.falha_embalagem)}
            </p>
          </div>
        </section>

        {/* PONTOS DE ATENÇÃO */}
        <section className="mt-8 border-t border-slate-200 pt-6 print:break-inside-avoid">
          <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            PONTOS DE ATENÇÃO PARA A PRÓXIMA SEMANA
          </h3>
          <div className="mt-3 space-y-2.5 text-sm text-slate-800">
            {autoInsights.length === 0 && !customAttentionNote.trim() ? (
              <p className="text-slate-500">
                Sem alertas automáticos para o período selecionado.
              </p>
            ) : (
              autoInsights.map((pt, i) => (
                <p key={i}>
                  <strong>{pt.title}:</strong> {pt.body}
                </p>
              ))
            )}
            {customAttentionNote.trim() && (
              <p className="whitespace-pre-line">{customAttentionNote.trim()}</p>
            )}
          </div>
          <div className="mt-3 print:hidden">
            <textarea
              rows={2}
              value={customAttentionNote}
              onChange={(e) => setCustomAttentionNote(e.target.value)}
              placeholder="Adicionar observação extra ou ponto de atenção manual para sair no PDF (opcional)..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>
        </section>

        {/* OBSERVAÇÕES */}
        <footer className="mt-8 border-t border-slate-200 pt-5 print:break-inside-avoid">
          <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            OBSERVAÇÕES
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {STANDARD_OBSERVATION}
          </p>
        </footer>
      </article>

      {/* Excluded ("Não logística") items in period — screen only */}
      {excluded.length > 0 && (
        <section className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-2xs print:hidden">
          <button
            type="button"
            onClick={() => setShowExcluded((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between px-5 py-3.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <span>
              Devoluções fora do relatório neste período ({excluded.length}{' '}
              classificadas como Não logística)
            </span>
            {showExcluded ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>
          {showExcluded && (
            <div className="divide-y divide-slate-100 border-t border-slate-100 px-5 py-2">
              {excluded.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-700">
                      {PLATFORM_SHORT_CODE[rec.plataforma]} {rec.idPedido}
                    </span>{' '}
                    — <span className="text-slate-700">{rec.nomeItem}</span>
                    {rec.motivo && (
                      <p className="text-[11px] text-slate-500">
                        Motivo: {rec.motivo}
                      </p>
                    )}
                  </div>
                  <select
                    value="nao_logistica"
                    onChange={(e) =>
                      onUpdateRecord({
                        ...rec,
                        categoriaLogistica: e.target.value as LogisticsCategory,
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="nao_logistica">
                      {LOGISTICS_CATEGORY_LABELS.nao_logistica}
                    </option>
                    <option value="erro_separacao">
                      + Incluir como Erro de separação
                    </option>
                    <option value="erro_quantidade">
                      + Incluir como Erro de quantidade
                    </option>
                    <option value="erro_cor_modelo">
                      + Incluir como Erro de cor/modelo
                    </option>
                    <option value="falha_embalagem">
                      + Incluir como Falha de embalagem
                    </option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
