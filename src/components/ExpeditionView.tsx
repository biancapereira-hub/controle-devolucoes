import React, { useMemo, useState } from 'react'
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  MapPin,
  PackageCheck,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react'
import {
  COMPANY_LABELS,
  COMPANY_STYLES,
  CONDITION_LABELS,
  InspectionCondition,
  PLATFORM_STYLES,
  ReturnRecord,
  ReturnStatus,
  STATUS_META,
  TeamMember,
} from '../types'

interface ExpeditionViewProps {
  records: ReturnRecord[]
  teamMembers: TeamMember[]
  onConfirmInspection: (
    id: string,
    payload: {
      status: ReturnStatus
      condicaoChegada: InspectionCondition
      observacoes: string
      conferidoPor: string
    }
  ) => void
}

type ExpTab = 'aguardando' | 'recebido' | 'finalizados' | 'todos'

export const ExpeditionView: React.FC<ExpeditionViewProps> = ({
  records,
  teamMembers,
  onConfirmInspection,
}) => {
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState<ExpTab>('aguardando')
  const [inspecting, setInspecting] = useState<ReturnRecord | null>(null)
  const [zoomedImg, setZoomedImg] = useState<string | null>(null)

  // Modal form state
  const [nextStatus, setNextStatus] = useState<ReturnStatus>('conferido')
  const [condition, setCondition] = useState<InspectionCondition>('intacto')
  const [notes, setNotes] = useState('')
  const [operatorName, setOperatorName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)

  const openInspection = (rec: ReturnRecord) => {
    setInspecting(rec)
    setNextStatus(rec.status === 'aguardando' ? 'conferido' : rec.status)
    setCondition(rec.condicaoChegada || 'intacto')
    setNotes(rec.observacoes || '')
    setNameError(null)
  }

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault()
    if (!inspecting) return
    const cleanName = operatorName.trim()
    if (!cleanName) {
      setNameError('Digite seu nome para confirmar a conferência.')
      return
    }
    onConfirmInspection(inspecting.id, {
      status: nextStatus,
      condicaoChegada: condition,
      observacoes: notes.trim(),
      conferidoPor: cleanName,
    })
    setInspecting(null)
  }

  const counts = useMemo(
    () => ({
      aguardando: records.filter((r) => r.status === 'aguardando').length,
      recebido: records.filter((r) => r.status === 'recebido').length,
      finalizados: records.filter(
        (r) => r.status === 'conferido' || r.status === 'contestacao'
      ).length,
      todos: records.length,
    }),
    [records]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (tab === 'aguardando' && r.status !== 'aguardando') return false
      if (tab === 'recebido' && r.status !== 'recebido') return false
      if (
        tab === 'finalizados' &&
        r.status !== 'conferido' &&
        r.status !== 'contestacao'
      ) {
        return false
      }
      if (!q) return true
      return [
        r.idPedido,
        r.codigoRastreio,
        r.sku,
        r.nomeItem,
        r.nomeCliente,
        r.plataforma,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, tab])

  return (
    <div className="space-y-5">
      {/* Expedition Banner + Fast Search */}
      <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <PackageCheck className="h-3.5 w-3.5" />
              Área da Expedição — Conferência de Chegada
            </div>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              Conferir devoluções que chegaram na bancada
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Localize pelo pedido, rastreio ou SKU, confira o produto, digite seu nome e aperte Enter.
            </p>
          </div>

          <div className="relative w-full lg:max-w-md">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-5 w-5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Bipe ou digite pedido, rastreio, SKU ou cliente..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pr-4 pl-11 text-sm font-medium text-slate-900 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 focus:outline-none"
            />
          </div>
        </div>

        {/* Status Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <TabPill
            active={tab === 'aguardando'}
            onClick={() => setTab('aguardando')}
            label="Aguardando chegada"
            count={counts.aguardando}
            icon={<Clock className="h-3.5 w-3.5" />}
          />
          <TabPill
            active={tab === 'recebido'}
            onClick={() => setTab('recebido')}
            label="Recebidos (a conferir)"
            count={counts.recebido}
            icon={<PackageCheck className="h-3.5 w-3.5" />}
          />
          <TabPill
            active={tab === 'finalizados'}
            onClick={() => setTab('finalizados')}
            label="Já conferidos"
            count={counts.finalizados}
            icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          />
          <TabPill
            active={tab === 'todos'}
            onClick={() => setTab('todos')}
            label="Todos"
            count={counts.todos}
          />
        </div>
      </section>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center">
          <PackageCheck className="mx-auto h-10 w-10 text-slate-300" />
          <h3 className="mt-3 text-sm font-semibold text-slate-800">
            Nenhuma devolução nesta fila
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Troque a aba acima ou limpe a busca para ver outros pedidos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filtered.map((rec) => {
            const pStyle =
              PLATFORM_STYLES[rec.plataforma] ?? PLATFORM_STYLES.Outro
            const sMeta = STATUS_META[rec.status]
            return (
              <div
                key={rec.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-slate-300 hover:shadow-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${pStyle.dot}`}
                        />
                        {rec.plataforma}
                      </span>
                      <span className="font-mono text-xs font-bold text-slate-800">
                        #{rec.idPedido}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${sMeta.bg} ${sMeta.text} ${sMeta.border}`}
                    >
                      {sMeta.shortLabel}
                    </span>
                  </div>

                  <h3 className="mt-2.5 text-sm font-semibold text-slate-900">
                    {rec.nomeItem}
                  </h3>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {rec.sku && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-800">
                        SKU: {rec.sku}
                      </span>
                    )}
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700">
                      Qtd: {rec.quantidade}
                    </span>
                    {rec.codigoRastreio && (
                      <span className="rounded-md border border-slate-200 px-2 py-0.5 font-mono text-slate-600">
                        Rastreio: {rec.codigoRastreio}
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>
                      <strong>Cliente:</strong>{' '}
                      {rec.nomeCliente || 'Não informado'}
                    </span>
                    {rec.estado && (
                      <span className="inline-flex items-center gap-0.5 font-semibold">
                        <MapPin className="h-3 w-3 text-slate-400" />
                        {rec.estado}
                      </span>
                    )}
                  </div>

                  {rec.motivo && (
                    <p className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                      <strong>Motivo:</strong> {rec.motivo}
                    </p>
                  )}

                  {rec.conferidoPor && (
                    <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                      <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        Conferido por <strong>{rec.conferidoPor}</strong>
                        {rec.conferidoEm
                          ? ` em ${new Date(rec.conferidoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
                          : ''}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    {(rec.screenshotThumb || rec.screenshotThumb2) && (
                      <span className="inline-flex items-center gap-1 text-indigo-600">
                        <ImageIcon className="h-3.5 w-3.5" />
                        {rec.screenshotThumb2 ? '2 prints' : '1 print'}
                      </span>
                    )}
                    {rec.condicaoChegada && (
                      <span>• {CONDITION_LABELS[rec.condicaoChegada]}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openInspection(rec)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition ${
                      rec.status === 'aguardando'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-slate-800 hover:bg-slate-900'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {rec.status === 'aguardando'
                      ? 'Confirmar chegada / Conferir'
                      : 'Atualizar conferência'}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Inspection + PIN Modal */}
      {inspecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Conferência da Expedição
                </h3>
                <p className="font-mono text-xs text-slate-500">
                  {inspecting.plataforma} • Pedido #{inspecting.idPedido}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspecting(null)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirm}
              className="space-y-4 overflow-y-auto p-6"
            >
              {/* Item summary */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="font-semibold text-slate-900">
                  {inspecting.nomeItem}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-slate-600">
                  {inspecting.sku && (
                    <span className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-slate-800 shadow-2xs">
                      SKU: {inspecting.sku}
                    </span>
                  )}
                  <span className="rounded bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-800">
                    Qtd esperada: {inspecting.quantidade}
                  </span>
                  {inspecting.codigoRastreio && (
                    <span className="font-mono">
                      Rastreio: {inspecting.codigoRastreio}
                    </span>
                  )}
                </div>
                {inspecting.motivo && (
                  <p className="mt-2 text-xs text-slate-600">
                    <strong>Motivo informado:</strong> {inspecting.motivo}
                  </p>
                )}

                {(inspecting.screenshotThumb || inspecting.screenshotThumb2) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {inspecting.screenshotThumb && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomedImg(inspecting.screenshotThumb ?? null)
                        }
                        className="group relative h-20 w-28 cursor-zoom-in overflow-hidden rounded-lg border border-slate-300 bg-white"
                      >
                        <img
                          src={inspecting.screenshotThumb}
                          alt="Print 1"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 py-0.5 text-[10px] text-white">
                          Ver Print 1
                        </span>
                      </button>
                    )}
                    {inspecting.screenshotThumb2 && (
                      <button
                        type="button"
                        onClick={() =>
                          setZoomedImg(inspecting.screenshotThumb2 ?? null)
                        }
                        className="group relative h-20 w-28 cursor-zoom-in overflow-hidden rounded-lg border border-slate-300 bg-white"
                      >
                        <img
                          src={inspecting.screenshotThumb2}
                          alt="Print 2"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 bg-slate-900/70 py-0.5 text-[10px] text-white">
                          Ver Print 2
                        </span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Result status */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Resultado da Conferência
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setNextStatus('recebido')}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                      nextStatus === 'recebido'
                        ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-900">
                      <PackageCheck className="h-4 w-4 text-blue-600" />
                      Recebido
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Chegou, conferir depois
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNextStatus('conferido')}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                      nextStatus === 'conferido'
                        ? 'border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Conferido OK
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Tudo certo na chegada
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNextStatus('contestacao')}
                    className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                      nextStatus === 'contestacao'
                        ? 'border-rose-600 bg-rose-50 ring-1 ring-rose-600'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-900">
                      <AlertOctagon className="h-4 w-4 text-rose-600" />
                      Problema
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500">
                      Abrir contestação
                    </div>
                  </button>
                </div>
              </div>

              {/* Condition */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Condição física do item na chegada
                </label>
                <select
                  value={condition}
                  onChange={(e) =>
                    setCondition(e.target.value as InspectionCondition)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                >
                  {Object.entries(CONDITION_LABELS).map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Observações da Expedição
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex: embalagem intacta, faltando cabo, item usado..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Required numeric PIN signature */}
              <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/50 p-4">
                <label className="flex items-center gap-1.5 text-xs font-bold text-indigo-950 uppercase">
                  <UserCheck className="h-4 w-4 text-indigo-600" />
                  Nome do Conferente *
                </label>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    list="expedition-team-names"
                    autoFocus
                    value={operatorName}
                    onChange={(e) => {
                      setOperatorName(e.target.value)
                      setNameError(null)
                    }}
                    placeholder="Digite seu nome e aperte Enter"
                    className="w-full rounded-lg border border-indigo-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-200 focus:outline-none sm:max-w-xs"
                  />
                  <datalist id="expedition-team-names">
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.nome} />
                    ))}
                  </datalist>

                  <div className="flex-1 text-xs text-slate-500">
                    {operatorName.trim() ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-100 px-3 py-1.5 font-semibold text-emerald-800">
                        <UserCheck className="h-4 w-4 text-emerald-600" />
                        Conferido por: {operatorName.trim()}
                      </span>
                    ) : (
                      <span>
                        Informe seu nome e pressione <strong>Enter</strong> para dar OK na devolução.
                      </span>
                    )}
                  </div>
                </div>
                {nameError && (
                  <p className="mt-1.5 text-xs font-medium text-rose-600">
                    {nameError}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setInspecting(null)}
                  className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!operatorName.trim()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Confirmar devolução
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Zoom Lightbox */}
      {zoomedImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
          onClick={() => setZoomedImg(null)}
        >
          <div className="relative max-h-[90vh] max-w-5xl">
            <img
              src={zoomedImg}
              alt="Print ampliado"
              className="max-h-[88vh] rounded-xl object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setZoomedImg(null)}
              className="absolute -top-3 -right-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-slate-800 shadow-lg hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const TabPill: React.FC<{
  active: boolean
  onClick: () => void
  label: string
  count: number
  icon?: React.ReactNode
}> = ({ active, onClick, label, count, icon }) => (
  <button
    type="button"
    onClick={onClick}
    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
      active
        ? 'bg-emerald-600 text-white shadow-2xs'
        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
    }`}
  >
    {icon}
    <span>{label}</span>
    <span
      className={`rounded-full px-1.5 py-0.5 text-[11px] ${
        active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'
      }`}
    >
      {count}
    </span>
  </button>
)
