import React, { useState } from 'react'
import {
  Check,
  CheckCircle2,
  Copy,
  Image as ImageIcon,
  MapPin,
  PackageCheck,
  Trash2,
} from 'lucide-react'
import {
  COMPANY_LABELS,
  COMPANY_STYLES,
  PLATFORM_STYLES,
  ReturnRecord,
  ReturnStatus,
  STATUS_META,
} from '../types'

interface ReturnsTableProps {
  records: ReturnRecord[]
  onSelectRecord: (record: ReturnRecord) => void
  onChangeStatus: (id: string, status: ReturnStatus) => void
  onDeleteRecord: (id: string) => void
}

function formatDateBr(isoDate: string | undefined): string {
  if (!isoDate) return '—'
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [y, m, d] = isoDate.split('-')
    return `${d}/${m}/${y}`
  }
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return isoDate
  return date.toLocaleDateString('pt-BR')
}

export const ReturnsTable: React.FC<ReturnsTableProps> = ({
  records,
  onSelectRecord,
  onChangeStatus,
  onDeleteRecord,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const handleCopy = (e: React.MouseEvent, text: string, key: string) => {
    e.stopPropagation()
    void navigator.clipboard?.writeText(text)
    setCopiedId(key)
    setTimeout(() => setCopiedId(null), 1500)
  }

  if (records.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-xs">
        <PackageCheck className="mx-auto h-10 w-10 text-slate-300" />
        <h3 className="mt-3 text-sm font-semibold text-slate-800">
          Nenhuma devolução encontrada
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Cole um print acima com Ctrl+V ou ajuste os filtros de busca.
        </p>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      {/* Desktop Table */}
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <th className="px-4 py-3">Plataforma / Pedido</th>
              <th className="px-4 py-3">Item & SKU</th>
              <th className="px-4 py-3">Cliente / UF</th>
              <th className="px-4 py-3">Motivo</th>
              <th className="px-4 py-3">Solicitação</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((rec) => {
              const pStyle = PLATFORM_STYLES[rec.plataforma] ?? PLATFORM_STYLES.Outro
              const sMeta = STATUS_META[rec.status]
              return (
                <tr
                  key={rec.id}
                  onClick={() => onSelectRecord(rec)}
                  className="group cursor-pointer transition hover:bg-slate-50/90"
                >
                  <td className="px-4 py-3.5 align-top">
                    <div className="flex flex-col items-start gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rec.loja && (
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${COMPANY_STYLES[rec.loja].bg} ${COMPANY_STYLES[rec.loja].text} ${COMPANY_STYLES[rec.loja].border}`}
                          >
                            {COMPANY_LABELS[rec.loja]}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${pStyle.bg} ${pStyle.text} ${pStyle.border}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${pStyle.dot}`} />
                          {rec.plataforma}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-xs font-semibold text-slate-800">
                          {rec.idPedido}
                        </span>
                        <button
                          type="button"
                          title="Copiar ID do pedido"
                          onClick={(e) => handleCopy(e, rec.idPedido, rec.id)}
                          className="cursor-pointer rounded p-0.5 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-slate-200 hover:text-slate-700"
                        >
                          {copiedId === rec.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                      {rec.codigoRastreio && (
                        <span className="font-mono text-[11px] text-slate-400">
                          {rec.codigoRastreio}
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="max-w-[260px] px-4 py-3.5 align-top">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-2 font-medium text-slate-900">
                          {rec.nomeItem}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          {rec.sku && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                              {rec.sku}
                            </span>
                          )}
                          <span>Qtd: {rec.quantidade}</span>
                        </div>
                      </div>
                      {rec.screenshotThumb && (
                        <span
                          title="Possui print anexado"
                          className="mt-0.5 shrink-0 rounded bg-indigo-50 p-1 text-indigo-600"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-3.5 align-top">
                    <div className="text-sm text-slate-800">
                      {rec.nomeCliente || (
                        <span className="text-slate-400">Não informado</span>
                      )}
                    </div>
                    {rec.estado && (
                      <div className="mt-1 inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        <MapPin className="h-3 w-3 text-slate-400" />
                        {rec.estado}
                      </div>
                    )}
                  </td>

                  <td className="max-w-[210px] px-4 py-3.5 align-top">
                    <p className="line-clamp-2 text-xs text-slate-700">
                      {rec.motivo || (
                        <span className="text-slate-400">Sem motivo</span>
                      )}
                    </p>
                    {rec.isExample && (
                      <span className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                        Exemplo
                      </span>
                    )}
                  </td>

                  <td className="px-4 py-3.5 align-top whitespace-nowrap text-xs text-slate-600">
                    <div>{formatDateBr(rec.dataPrevista)}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      Reg. {formatDateBr(rec.criadoEm)}
                    </div>
                  </td>

                  <td
                    className="px-4 py-3.5 align-top"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={rec.status}
                      onChange={(e) =>
                        onChangeStatus(rec.id, e.target.value as ReturnStatus)
                      }
                      className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium focus:outline-none ${sMeta.bg} ${sMeta.text} ${sMeta.border}`}
                    >
                      <option value="aguardando">Aguardando chegada</option>
                      <option value="recebido">Recebido</option>
                      <option value="conferido">Conferido OK</option>
                      <option value="contestacao">Contestação</option>
                    </select>
                    {rec.conferidoPor && (
                      <div className="mt-1 text-[11px] font-medium text-emerald-700">
                        Conf.: {rec.conferidoPor}
                      </div>
                    )}
                    {rec.cadastradoPor && (
                      <div className="text-[11px] text-slate-400">
                        Cad.: {rec.cadastradoPor}
                      </div>
                    )}
                  </td>

                  <td
                    className="px-4 py-3.5 text-right align-top whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1.5">
                      {rec.status === 'aguardando' && (
                        <button
                          type="button"
                          onClick={() => onChangeStatus(rec.id, 'recebido')}
                          title="Marcar pacote como recebido"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 transition hover:bg-blue-100"
                        >
                          <PackageCheck className="h-3.5 w-3.5" />
                          Chegou
                        </button>
                      )}
                      {rec.status === 'recebido' && (
                        <button
                          type="button"
                          onClick={() => onChangeStatus(rec.id, 'conferido')}
                          title="Marcar conferência como OK"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Conferir
                        </button>
                      )}
                      <button
                        type="button"
                        title="Excluir registro"
                        onClick={() => {
                          if (
                            confirm(
                              `Excluir a devolução do pedido ${rec.idPedido}?`
                            )
                          ) {
                            onDeleteRecord(rec.id)
                          }
                        }}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="divide-y divide-slate-100 lg:hidden">
        {records.map((rec) => {
          const pStyle = PLATFORM_STYLES[rec.plataforma] ?? PLATFORM_STYLES.Outro
          const sMeta = STATUS_META[rec.status]
          return (
            <div
              key={rec.id}
              onClick={() => onSelectRecord(rec)}
              className="cursor-pointer p-4 transition active:bg-slate-50"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${pStyle.bg} ${pStyle.text} ${pStyle.border}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${pStyle.dot}`} />
                  {rec.plataforma}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${sMeta.bg} ${sMeta.text} ${sMeta.border}`}
                >
                  {sMeta.shortLabel}
                </span>
              </div>

              <div className="mt-2 font-medium text-slate-900">
                {rec.nomeItem}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-700">
                  #{rec.idPedido}
                </span>
                {rec.sku && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                    {rec.sku}
                  </span>
                )}
                {rec.estado && (
                  <span className="font-semibold text-slate-600">
                    {rec.estado}
                  </span>
                )}
              </div>

              {rec.motivo && (
                <p className="mt-1.5 text-xs text-slate-600">{rec.motivo}</p>
              )}

              <div
                className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-slate-500">
                  {rec.nomeCliente || 'Cliente não informado'}
                </span>
                {rec.status === 'aguardando' && (
                  <button
                    type="button"
                    onClick={() => onChangeStatus(rec.id, 'recebido')}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 font-medium text-blue-700"
                  >
                    <PackageCheck className="h-3.5 w-3.5" />
                    Marcar recebido
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
