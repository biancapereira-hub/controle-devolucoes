import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertOctagon,
  CheckCircle2,
  ClipboardList,
  Clock,
  Cloud,
  CloudOff,
  Download,
  FileBarChart2,
  Package,
  PackageCheck,
  Search,
  Settings,
  Sparkles,
  Store,
  Trash2,
  Users,
} from 'lucide-react'
import {
  ALL_COMPANIES,
  AiConfig,
  COMPANY_LABELS,
  InspectionCondition,
  PLATFORMS,
  Platform,
  ReturnRecord,
  ReturnStatus,
  StoreCompany,
  TeamMember,
} from './types'
import {
  exportRecordsToCsv,
  loadAiConfig,
  loadRecords,
  loadSkuMemory,
  loadTeamMembers,
  mergeSkuMemory,
  normalizeProductKey,
  saveAiConfig,
  saveRecords,
  saveSkuMemoryEntry,
  saveTeamMembers,
} from './utils/storage'
import {
  SupabaseConfig,
  deleteReturnInSupabase,
  fetchAllFromSupabase,
  isSupabaseConfigured,
  loadSupabaseConfig,
  pushLocalDataToSupabase,
  saveSupabaseConfig,
  subscribeToSupabaseChanges,
  syncTeamToSupabase,
  upsertReturnInSupabase,
  upsertSkuMemoryInSupabase,
} from './services/supabaseSync'
import { ScannerPanel } from './components/ScannerPanel'
import { ReturnsTable } from './components/ReturnsTable'
import { ReturnDetailModal } from './components/ReturnDetailModal'
import { SettingsModal } from './components/SettingsModal'
import { TeamModal } from './components/TeamModal'
import { SyncModal } from './components/SyncModal'
import { ExpeditionView } from './components/ExpeditionView'
import { LogisticsReportView } from './components/LogisticsReportView'

type WorkspaceMode = 'admin' | 'expedicao' | 'relatorio'

export function App() {
  const [mode, setMode] = useState<WorkspaceMode>('admin')
  const [records, setRecords] = useState<ReturnRecord[]>(() => loadRecords())
  const [aiConfig, setAiConfig] = useState<AiConfig>(() => loadAiConfig())
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() =>
    loadTeamMembers()
  )

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<ReturnStatus | 'todos'>(
    'todos'
  )
  const [platformFilter, setPlatformFilter] = useState<Platform | 'todas'>(
    'todas'
  )
  const [companyFilter, setCompanyFilter] = useState<
    Exclude<StoreCompany, ''> | 'todas'
  >('todas')
  const [stateFilter, setStateFilter] = useState<string>('todos')

  const [selectedRecord, setSelectedRecord] = useState<ReturnRecord | null>(
    null
  )
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const [syncOpen, setSyncOpen] = useState(false)
  const [supabaseConfig, setSupabaseConfig] = useState<SupabaseConfig>(() =>
    loadSupabaseConfig()
  )
  const [cloudConnected, setCloudConnected] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    saveRecords(records)
  }, [records])

  const refreshFromCloud = useCallback(async (cfg: SupabaseConfig) => {
    if (!isSupabaseConfigured(cfg)) {
      setCloudConnected(false)
      return
    }
    try {
      const data = await fetchAllFromSupabase(cfg)
      setRecords(data.returns)
      if (data.team.length > 0) {
        setTeamMembers(data.team)
        saveTeamMembers(data.team)
      }
      mergeSkuMemory(data.skuMemory)
      setCloudConnected(true)
    } catch (err) {
      console.error('Supabase sync error:', err)
      setCloudConnected(false)
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured(supabaseConfig)) {
      setCloudConnected(false)
      return
    }
    void refreshFromCloud(supabaseConfig)
    const unsubscribe = subscribeToSupabaseChanges(supabaseConfig, () => {
      void refreshFromCloud(supabaseConfig)
    })
    return unsubscribe
  }, [supabaseConfig, refreshFromCloud])

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr))
    }, 3200)
  }

  const handleSaveSupabaseConfig = (next: SupabaseConfig) => {
    saveSupabaseConfig(next)
    setSupabaseConfig(next)
    if (isSupabaseConfigured(next)) {
      showToast('Supabase conectado! Sincronizando em tempo real.')
    } else {
      setCloudConnected(false)
      showToast('Desconectado do Supabase (modo local).')
    }
  }

  const handlePushLocalToCloud = async () => {
    const res = await pushLocalDataToSupabase(
      supabaseConfig,
      records,
      teamMembers,
      loadSkuMemory()
    )
    await refreshFromCloud(supabaseConfig)
    showToast(`${res.pushedReturns} devoluções sincronizadas com a nuvem!`)
  }

  const handleSaveAiConfig = (next: AiConfig) => {
    setAiConfig(next)
    saveAiConfig(next)
    showToast('Configurações do leitor salvas!')
  }

  const handleSaveTeam = (next: TeamMember[]) => {
    setTeamMembers(next)
    saveTeamMembers(next)
    if (cloudConnected) {
      void syncTeamToSupabase(supabaseConfig, next)
    }
    showToast('Acessos atualizados!')
  }

  const handleAddRecord = (data: Omit<ReturnRecord, 'id' | 'criadoEm'>) => {
    if (data.nomeItem.trim() && data.sku.trim()) {
      saveSkuMemoryEntry(data.nomeItem, data.sku)
      if (cloudConnected) {
        void upsertSkuMemoryInSupabase(
          supabaseConfig,
          normalizeProductKey(data.nomeItem),
          data.sku.trim()
        )
      }
    }
    const newRecord: ReturnRecord = {
      ...data,
      id:
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `ret-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      criadoEm: new Date().toISOString(),
    }
    setRecords((prev) => [newRecord, ...prev])
    if (cloudConnected) {
      void upsertReturnInSupabase(supabaseConfig, newRecord)
    }
    showToast(`Devolução #${newRecord.idPedido} registrada!`)
  }

  const handleUpdateRecord = (updated: ReturnRecord) => {
    if (updated.nomeItem.trim() && updated.sku.trim()) {
      saveSkuMemoryEntry(updated.nomeItem, updated.sku)
      if (cloudConnected) {
        void upsertSkuMemoryInSupabase(
          supabaseConfig,
          normalizeProductKey(updated.nomeItem),
          updated.sku.trim()
        )
      }
    }
    setRecords((prev) =>
      prev.map((r) => (r.id === updated.id ? updated : r))
    )
    if (cloudConnected) {
      void upsertReturnInSupabase(supabaseConfig, updated)
    }
    showToast('Alterações salvas.')
  }

  const handleChangeStatus = (id: string, status: ReturnStatus) => {
    let changed: ReturnRecord | null = null
    setRecords((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r
        changed = {
          ...r,
          status,
          recebidoEm:
            status !== 'aguardando' && !r.recebidoEm
              ? new Date().toISOString()
              : r.recebidoEm,
        }
        return changed
      })
    )
    if (cloudConnected && changed) {
      void upsertReturnInSupabase(supabaseConfig, changed)
    }
    showToast('Status atualizado.')
  }

  const handleExpeditionConfirm = (
    id: string,
    payload: {
      status: ReturnStatus
      condicaoChegada: InspectionCondition
      observacoes: string
      conferidoPor: string
    }
  ) => {
    const now = new Date().toISOString()
    let changed: ReturnRecord | null = null
    setRecords((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r
        changed = {
          ...r,
          status: payload.status,
          condicaoChegada: payload.condicaoChegada,
          observacoes: payload.observacoes,
          conferidoPor: payload.conferidoPor,
          conferidoEm: now,
          recebidoEm: r.recebidoEm || now,
        }
        return changed
      })
    )
    if (cloudConnected && changed) {
      void upsertReturnInSupabase(supabaseConfig, changed)
    }
    showToast(`Conferência registrada por ${payload.conferidoPor}!`)
  }

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id))
    if (cloudConnected) {
      void deleteReturnInSupabase(supabaseConfig, id)
    }
    showToast('Registro excluído.')
  }

  const handleClearExamples = () => {
    setRecords((prev) => prev.filter((r) => !r.isExample))
    showToast('Registros de exemplo removidos.')
  }

  const stats = useMemo(() => {
    return {
      total: records.length,
      aguardando: records.filter((r) => r.status === 'aguardando').length,
      recebido: records.filter((r) => r.status === 'recebido').length,
      conferido: records.filter((r) => r.status === 'conferido').length,
      contestacao: records.filter((r) => r.status === 'contestacao').length,
    }
  }, [records])

  const availableStates = useMemo(() => {
    const set = new Set<string>()
    records.forEach((r) => {
      if (r.estado) set.add(r.estado)
    })
    return Array.from(set).sort()
  }, [records])

  const existingOrderIds = useMemo(() => {
    return new Set(records.map((r) => r.idPedido.trim().toLowerCase()))
  }, [records])

  const hasExamples = useMemo(
    () => records.some((r) => r.isExample),
    [records]
  )

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase()
    return records.filter((r) => {
      if (statusFilter !== 'todos' && r.status !== statusFilter) return false
      if (platformFilter !== 'todas' && r.plataforma !== platformFilter)
        return false
      if (companyFilter !== 'todas' && (r.loja ?? '') !== companyFilter)
        return false
      if (stateFilter !== 'todos' && r.estado !== stateFilter) return false
      if (!q) return true
      return [
        r.loja ? COMPANY_LABELS[r.loja] : '',
        r.idPedido,
        r.nomeCliente,
        r.nomeItem,
        r.sku,
        r.motivo,
        r.codigoRastreio,
        r.plataforma,
        r.estado,
        r.observacoes,
        r.conferidoPor ?? '',
        r.cadastradoPor ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [records, search, statusFilter, platformFilter, companyFilter, stateFilter])

  const aiConfigured =
    aiConfig.provider === 'local_ocr' || aiConfig.apiKey.trim().length > 0

  const readerLabel =
    aiConfig.provider === 'local_ocr'
      ? 'OCR Local Ativo'
      : aiConfigured
        ? `IA Ativa (${aiConfig.provider === 'gemini' ? 'Gemini' : 'OpenAI'})`
        : 'Configurar Leitor'

  return (
    <div className="min-h-screen bg-slate-50 pb-16 print:bg-white print:pb-0">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl text-white shadow-xs transition ${
                mode === 'expedicao'
                  ? 'bg-emerald-600'
                  : mode === 'relatorio'
                    ? 'bg-violet-600'
                    : 'bg-indigo-600'
              }`}
            >
              {mode === 'expedicao' ? (
                <ClipboardList className="h-5 w-5" />
              ) : mode === 'relatorio' ? (
                <FileBarChart2 className="h-5 w-5" />
              ) : (
                <Package className="h-5 w-5" />
              )}
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                Controle de Devoluções
              </h1>
              <p className="hidden text-xs text-slate-500 sm:block">
                {mode === 'expedicao'
                  ? 'Conferência física de chegada na bancada'
                  : mode === 'relatorio'
                    ? 'Relatório semanal automático de ocorrências logísticas (RTB, RISC Tech e SYS Solutions)'
                    : 'Cadastro por prints do e-commerce para a expedição conferir'}
              </p>
            </div>
          </div>

          {/* Area Switcher */}
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('admin')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'admin'
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Store className="h-3.5 w-3.5" />
              E-commerce
            </button>
            <button
              type="button"
              onClick={() => setMode('expedicao')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'expedicao'
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Expedição
              {stats.aguardando > 0 && (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                  {stats.aguardando}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setMode('relatorio')}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'relatorio'
                  ? 'bg-white text-violet-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileBarChart2 className="h-3.5 w-3.5" />
              Relatório Logístico
            </button>
          </div>

          <div className="flex items-center gap-2">
            {(mode === 'expedicao' || mode === 'relatorio') && cloudConnected && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700">
                <Cloud className="h-3.5 w-3.5" />
                Online
              </span>
            )}
            {mode === 'admin' && (
              <>
                <button
                  type="button"
                  onClick={() => setSyncOpen(true)}
                  title="Conectar banco online (Supabase)"
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    cloudConnected
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'
                  }`}
                >
                  {cloudConnected ? (
                    <Cloud className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <CloudOff className="h-4 w-4 text-sky-600" />
                  )}
                  <span>{cloudConnected ? 'Nuvem Ativa' : 'Nuvem'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTeamOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <Users className="h-4 w-4 text-slate-500" />
                  <span className="hidden sm:inline">Acessos</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportRecordsToCsv(filteredRecords)}
                  disabled={filteredRecords.length === 0}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                >
                  <Download className="h-4 w-4 text-slate-500" />
                  <span className="hidden md:inline">CSV</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    aiConfigured
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                  }`}
                >
                  {aiConfigured ? (
                    <Sparkles className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Settings className="h-4 w-4 text-indigo-600" />
                  )}
                  <span className="hidden sm:inline">{readerLabel}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6 print:max-w-none print:p-0">
        {mode === 'expedicao' ? (
          <ExpeditionView
            records={records}
            teamMembers={teamMembers}
            onConfirmInspection={handleExpeditionConfirm}
          />
        ) : mode === 'relatorio' ? (
          <LogisticsReportView
            records={records}
            onUpdateRecord={handleUpdateRecord}
          />
        ) : (
          <>
            {/* KPI Cards */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <KpiCard
                label="Total registradas"
                value={stats.total}
                active={statusFilter === 'todos'}
                onClick={() => setStatusFilter('todos')}
                icon={<Package className="h-4 w-4 text-slate-500" />}
                accent="slate"
              />
              <KpiCard
                label="Aguardando chegada"
                value={stats.aguardando}
                active={statusFilter === 'aguardando'}
                onClick={() => setStatusFilter('aguardando')}
                icon={<Clock className="h-4 w-4 text-amber-600" />}
                accent="amber"
              />
              <KpiCard
                label="Recebidas"
                value={stats.recebido}
                active={statusFilter === 'recebido'}
                onClick={() => setStatusFilter('recebido')}
                icon={<PackageCheck className="h-4 w-4 text-blue-600" />}
                accent="blue"
              />
              <KpiCard
                label="Conferidas OK"
                value={stats.conferido}
                active={statusFilter === 'conferido'}
                onClick={() => setStatusFilter('conferido')}
                icon={<CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                accent="emerald"
              />
              <KpiCard
                label="Contestação"
                value={stats.contestacao}
                active={statusFilter === 'contestacao'}
                onClick={() => setStatusFilter('contestacao')}
                icon={<AlertOctagon className="h-4 w-4 text-rose-600" />}
                accent="rose"
              />
            </section>

            {/* Screenshot Scanner / Dropzone */}
            <ScannerPanel
              aiConfig={aiConfig}
              teamMembers={teamMembers}
              existingOrderIds={existingOrderIds}
              onSaveRecord={handleAddRecord}
              onOpenSettings={() => setSettingsOpen(true)}
            />

            {/* Filters & Table */}
            <section className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-md">
                  <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por pedido, SKU, produto, cliente, conferente..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 shadow-2xs placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={companyFilter}
                    onChange={(e) =>
                      setCompanyFilter(
                        e.target.value as Exclude<StoreCompany, ''> | 'todas'
                      )
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="todas">Todas as empresas</option>
                    {ALL_COMPANIES.map((c) => (
                      <option key={c} value={c}>
                        {COMPANY_LABELS[c]}
                      </option>
                    ))}
                  </select>

                  <select
                    value={platformFilter}
                    onChange={(e) =>
                      setPlatformFilter(e.target.value as Platform | 'todas')
                    }
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="todas">Todas as plataformas</option>
                    {PLATFORMS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>

                  <select
                    value={stateFilter}
                    onChange={(e) => setStateFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="todos">Todos os estados</option>
                    {availableStates.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>

                  {hasExamples && (
                    <button
                      type="button"
                      onClick={handleClearExamples}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Limpar exemplos
                    </button>
                  )}
                </div>
              </div>

              <ReturnsTable
                records={filteredRecords}
                onSelectRecord={setSelectedRecord}
                onChangeStatus={handleChangeStatus}
                onDeleteRecord={handleDeleteRecord}
              />
            </section>
          </>
        )}
      </main>

      {/* Modals */}
      <ReturnDetailModal
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
        onUpdate={handleUpdateRecord}
        onDelete={handleDeleteRecord}
      />

      <SettingsModal
        open={settingsOpen}
        config={aiConfig}
        records={records}
        onClose={() => setSettingsOpen(false)}
        onSaveConfig={handleSaveAiConfig}
        onImportRecords={(imported) => {
          setRecords(imported)
          showToast(`${imported.length} registros restaurados.`)
        }}
      />

      <TeamModal
        open={teamOpen}
        members={teamMembers}
        onClose={() => setTeamOpen(false)}
        onSaveMembers={handleSaveTeam}
      />

      <SyncModal
        open={syncOpen}
        config={supabaseConfig}
        connected={cloudConnected}
        localRealCount={records.filter((r) => !r.isExample).length}
        onClose={() => setSyncOpen(false)}
        onSaveConfig={handleSaveSupabaseConfig}
        onPushLocal={handlePushLocalToCloud}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          {toast}
        </div>
      )}
    </div>
  )
}

interface KpiCardProps {
  label: string
  value: number
  active: boolean
  onClick: () => void
  icon: React.ReactNode
  accent: 'slate' | 'amber' | 'blue' | 'emerald' | 'rose'
}

const ACCENT_RING: Record<KpiCardProps['accent'], string> = {
  slate: 'ring-slate-400 border-slate-400',
  amber: 'ring-amber-400 border-amber-400',
  blue: 'ring-blue-400 border-blue-400',
  emerald: 'ring-emerald-400 border-emerald-400',
  rose: 'ring-rose-400 border-rose-400',
}

const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  active,
  onClick,
  icon,
  accent,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`cursor-pointer rounded-2xl border bg-white p-4 text-left shadow-2xs transition hover:shadow-xs ${
      active
        ? `ring-2 ${ACCENT_RING[accent]}`
        : 'border-slate-200 hover:border-slate-300'
    }`}
  >
    <div className="flex items-center justify-between">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      {icon}
    </div>
    <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
      {value}
    </div>
  </button>
)

export default App
