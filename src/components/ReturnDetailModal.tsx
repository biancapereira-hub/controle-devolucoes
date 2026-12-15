import React, { useState } from 'react'
import { Save, Trash2, X } from 'lucide-react'
import {
  BRAZIL_STATES,
  COMPANY_LABELS,
  CONDITION_LABELS,
  InspectionCondition,
  LogisticsCategory,
  PLATFORMS,
  Platform,
  ReturnRecord,
  ReturnStatus,
  StoreCompany,
  getCompaniesForPlatform,
} from '../types'

interface ReturnDetailModalProps {
  record: ReturnRecord | null
  onClose: () => void
  onUpdate: (updated: ReturnRecord) => void
  onDelete: (id: string) => void
}

export const ReturnDetailModal: React.FC<ReturnDetailModalProps> = ({
  record,
  onClose,
  onUpdate,
  onDelete,
}) => {
  const [draft, setDraft] = useState<ReturnRecord | null>(record)

  React.useEffect(() => {
    setDraft(record)
  }, [record])

  if (!record || !draft) return null

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    onUpdate({
      ...draft,
      recebidoEm:
        draft.status !== 'aguardando' && !draft.recebidoEm
          ? new Date().toISOString()
          : draft.recebidoEm,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Detalhes da Devolução
            </h3>
            <p className="font-mono text-xs text-slate-500">
              {draft.plataforma} • Pedido #{draft.idPedido}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="overflow-y-auto p-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            {(draft.screenshotThumb || draft.screenshotThumb2) && (
              <div className="space-y-3 md:col-span-5">
                {draft.screenshotThumb && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600">
                      {draft.screenshotThumb2 ? 'Print 1 anexado' : 'Print anexado'}
                    </label>
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <img
                        src={draft.screenshotThumb}
                        alt="Print 1 salvo"
                        className="max-h-72 w-full object-contain"
                      />
                    </div>
                  </div>
                )}
                {draft.screenshotThumb2 && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600">
                      Print 2 anexado
                    </label>
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                      <img
                        src={draft.screenshotThumb2}
                        alt="Print 2 salvo"
                        className="max-h-72 w-full object-contain"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div
              className={`grid grid-cols-1 gap-3.5 sm:grid-cols-2 ${
                draft.screenshotThumb || draft.screenshotThumb2
                  ? 'md:col-span-7'
                  : 'md:col-span-12'
              }`}
            >
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Plataforma
                </label>
                <select
                  value={draft.plataforma}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      plataforma: e.target.value as Platform,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  ID do Pedido
                </label>
                <input
                  type="text"
                  value={draft.idPedido}
                  onChange={(e) =>
                    setDraft({ ...draft, idPedido: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nome do Item
                </label>
                <input
                  type="text"
                  value={draft.nomeItem}
                  onChange={(e) =>
                    setDraft({ ...draft, nomeItem: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  SKU
                </label>
                <input
                  type="text"
                  value={draft.sku}
                  onChange={(e) => setDraft({ ...draft, sku: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Qtd
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={draft.quantidade}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        quantidade: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    UF
                  </label>
                  <select
                    value={draft.estado}
                    onChange={(e) =>
                      setDraft({ ...draft, estado: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">--</option>
                    {BRAZIL_STATES.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Cliente
                </label>
                <input
                  type="text"
                  value={draft.nomeCliente}
                  onChange={(e) =>
                    setDraft({ ...draft, nomeCliente: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Código de Rastreio
                </label>
                <input
                  type="text"
                  value={draft.codigoRastreio}
                  onChange={(e) =>
                    setDraft({ ...draft, codigoRastreio: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Motivo da Devolução
                </label>
                <input
                  type="text"
                  value={draft.motivo}
                  onChange={(e) =>
                    setDraft({ ...draft, motivo: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Status
                </label>
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      status: e.target.value as ReturnStatus,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="aguardando">Aguardando chegada</option>
                  <option value="recebido">Recebido (a conferir)</option>
                  <option value="conferido">Conferido OK</option>
                  <option value="contestacao">Contestação / Problema</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Condição na Chegada
                </label>
                <select
                  value={draft.condicaoChegada}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      condicaoChegada: e.target.value as InspectionCondition,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  {Object.entries(CONDITION_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Empresa / Loja
                </label>
                <select
                  value={draft.loja ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      loja: e.target.value as StoreCompany,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Não informada</option>
                  {getCompaniesForPlatform(draft.plataforma).map((c) => (
                    <option key={c} value={c}>
                      {COMPANY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Classificação no Relatório Logístico
                </label>
                <select
                  value={draft.categoriaLogistica ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      categoriaLogistica: e.target.value as LogisticsCategory,
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Automática (pelo motivo)</option>
                  <option value="erro_separacao">Erro de separação</option>
                  <option value="erro_quantidade">Erro de quantidade</option>
                  <option value="erro_cor_modelo">Erro de cor/modelo</option>
                  <option value="falha_embalagem">
                    Possível falha de embalagem
                  </option>
                  <option value="nao_logistica">
                    Não logística (fora do relatório)
                  </option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Pedido feito em
                </label>
                <input
                  type="date"
                  value={draft.dataPedido ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, dataPedido: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Data da Solicitação
                </label>
                <input
                  type="date"
                  value={draft.dataPrevista}
                  onChange={(e) =>
                    setDraft({ ...draft, dataPrevista: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Observações / Anotações da Conferência
                </label>
                <textarea
                  rows={3}
                  value={draft.observacoes}
                  onChange={(e) =>
                    setDraft({ ...draft, observacoes: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => {
                if (
                  confirm(`Excluir a devolução do pedido ${draft.idPedido}?`)
                ) {
                  onDelete(draft.id)
                  onClose()
                }
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
              Excluir
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <Save className="h-4 w-4" />
                Salvar alterações
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
