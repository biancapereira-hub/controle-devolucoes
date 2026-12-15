import React, { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react'
import {
  ALL_COMPANIES,
  AiConfig,
  BRAZIL_STATES,
  COMMON_REASONS,
  COMPANY_LABELS,
  COMPANY_PLATFORMS,
  COMPANY_STYLES,
  ExtractedReturnData,
  LogisticsCategory,
  PLATFORMS,
  Platform,
  ReturnRecord,
  ReturnStatus,
  StoreCompany,
  TeamMember,
  getCompaniesForPlatform,
} from '../types'
import {
  DEMO_PRESETS,
  DemoPreset,
  compressImageForStorage,
  extractFromScreenshot,
  fileToDataUrl,
} from '../services/aiExtractor'
import { findSkuInMemory, saveSkuMemoryEntry } from '../utils/storage'

interface ScannerPanelProps {
  aiConfig: AiConfig
  teamMembers: TeamMember[]
  existingOrderIds: Set<string>
  onSaveRecord: (record: Omit<ReturnRecord, 'id' | 'criadoEm'>) => void
  onOpenSettings: () => void
}

const EMPTY_FORM: ExtractedReturnData = {
  plataforma: 'Mercado Livre',
  idPedido: '',
  nomeCliente: '',
  nomeItem: '',
  sku: '',
  quantidade: 1,
  estado: '',
  motivo: '',
  codigoRastreio: '',
  valor: '',
  dataPrevista: '',
  observacoes: '',
  camposEncontrados: [],
}

export const ScannerPanel: React.FC<ScannerPanelProps> = ({
  aiConfig,
  teamMembers,
  existingOrderIds,
  onSaveRecord,
  onOpenSettings,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const addSecondInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [images, setImages] = useState<string[]>([])
  const [activeImgIdx, setActiveImgIdx] = useState(0)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [ocrProgress, setOcrProgress] = useState<{
    status: string
    pct: number
  } | null>(null)
  const [showRawText, setShowRawText] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [aiInfo, setAiInfo] = useState<string | null>(null)
  const [form, setForm] = useState<ExtractedReturnData>(EMPTY_FORM)
  const [status, setStatus] = useState<ReturnStatus>('aguardando')
  const [showManualForm, setShowManualForm] = useState(false)
  const [zoomedUrl, setZoomedUrl] = useState<string | null>(null)
  const [isDemoMode, setIsDemoMode] = useState(false)
  const [operatorName, setOperatorName] = useState('')
  const [skuFromMemory, setSkuFromMemory] = useState(false)
  const [loja, setLoja] = useState<StoreCompany>('')
  const [dataPedido, setDataPedido] = useState('')
  const [categoriaLogistica, setCategoriaLogistica] =
    useState<LogisticsCategory>('')

  const isLocalOcr = aiConfig.provider === 'local_ocr'
  const canAutoRead = isLocalOcr || aiConfig.apiKey.trim().length > 0
  const isDuplicate =
    form.idPedido.trim().length > 0 &&
    existingOrderIds.has(form.idPedido.trim().toLowerCase())

  const analyzeImages = async (nextImages: string[]) => {
    const capped = nextImages.slice(0, 2)
    setImages(capped)
    setActiveImgIdx(capped.length - 1)
    setShowManualForm(true)
    setAiError(null)
    setAiInfo(null)
    setShowRawText(false)
    setIsDemoMode(false)
    setSkuFromMemory(false)

    if (!canAutoRead) {
      setForm(EMPTY_FORM)
      setAiInfo(
        'Print carregado! Ative o OCR Local (grátis, sem chave) ou adicione sua chave do Gemini nas Configurações.'
      )
      return
    }

    setIsAnalyzing(true)
    setOcrProgress(
      isLocalOcr ? { status: 'Iniciando OCR local...', pct: 5 } : null
    )
    try {
      const extracted = await extractFromScreenshot(
        capped,
        aiConfig,
        (progress) => setOcrProgress(progress)
      )
      let matchedMemorySku = ''
      if (!extracted.sku.trim() && extracted.nomeItem.trim()) {
        matchedMemorySku = findSkuInMemory(extracted.nomeItem)
        if (matchedMemorySku) {
          extracted.sku = matchedMemorySku
          setSkuFromMemory(true)
        }
      }
      setForm(extracted)
      if (
        loja &&
        !getCompaniesForPlatform(extracted.plataforma).includes(loja)
      ) {
        setLoja('')
      }
      const label = isLocalOcr ? 'OCR local' : 'IA'
      const printLabel =
        capped.length > 1 ? 'nos 2 prints em sequência' : 'no print'
      const memoryNote = matchedMemorySku
        ? ` SKU preenchido automaticamente pela memória (${matchedMemorySku}).`
        : ''
      setAiInfo(
        `${label} identificou ${extracted.camposEncontrados.length} campos ${printLabel}.${memoryNote} Confira e clique em Salvar.`
      )
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Não foi possível ler o print.'
      )
    } finally {
      setIsAnalyzing(false)
      setOcrProgress(null)
    }
  }

  const handleFiles = async (fileList: FileList | File[], append = false) => {
    const imageFiles = Array.from(fileList)
      .filter((f) => f.type.startsWith('image/'))
      .slice(0, 2)

    if (imageFiles.length === 0) {
      setAiError('Envie arquivo(s) de imagem (PNG, JPG ou WEBP).')
      return
    }

    try {
      const urls = await Promise.all(imageFiles.map((f) => fileToDataUrl(f)))
      const combined = append
        ? [...images.slice(0, 1), urls[0]]
        : urls.slice(0, 2)
      await analyzeImages(combined)
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Erro ao abrir a imagem.'
      )
    }
  }

  const removeImageAt = (index: number) => {
    const next = images.filter((_, i) => i !== index)
    if (next.length === 0) {
      setImages([])
      setActiveImgIdx(0)
      return
    }
    setActiveImgIdx(0)
    void analyzeImages(next)
  }

  const runDemoPreset = (preset: DemoPreset) => {
    setImages([preset.imageDataUrl])
    setActiveImgIdx(0)
    setShowManualForm(true)
    setAiError(null)
    setAiInfo(null)
    setIsDemoMode(true)
    setIsAnalyzing(true)
    setTimeout(() => {
      setForm(preset.extracted)
      setIsAnalyzing(false)
      setAiInfo(
        `Modo demonstração (${preset.platform}): ${preset.extracted.camposEncontrados.length} campos preenchidos automaticamente. Você pode editar ou salvar na lista.`
      )
    }, 650)
  }

  // Global Ctrl+V paste listener:
  // - If no print loaded: starts with Print 1
  // - If 1 print loaded (and not demo): appends as Print 2 and reads both together!
  // - If 2 prints loaded: replaces Print 2
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        const hasImage = Array.from(e.clipboardData?.items ?? []).some((i) =>
          i.type.startsWith('image/')
        )
        if (!hasImage) return
      }

      const items = e.clipboardData?.items
      if (!items) return
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            const shouldAppend = showManualForm && images.length >= 1 && !isDemoMode
            void handleFiles([file], shouldAppend)
          }
          break
        }
      }
    }

    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [aiConfig, showManualForm, images, isDemoMode])

  const resetScanner = () => {
    setImages([])
    setActiveImgIdx(0)
    setShowManualForm(false)
    setForm(EMPTY_FORM)
    setStatus('aguardando')
    setAiError(null)
    setAiInfo(null)
    setIsDemoMode(false)
    setShowRawText(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!loja) {
      setAiError(
        'Selecione a empresa (RTB, RISC Tech ou SYS Solutions) antes de salvar.'
      )
      return
    }
    if (!form.idPedido.trim() && !form.nomeItem.trim()) {
      setAiError('Preencha pelo menos o ID do Pedido ou o Nome do Item.')
      return
    }

    const thumb1 = images[0]
      ? await compressImageForStorage(images[0])
      : undefined
    const thumb2 = images[1]
      ? await compressImageForStorage(images[1])
      : undefined

    if (form.nomeItem.trim() && form.sku.trim()) {
      saveSkuMemoryEntry(form.nomeItem, form.sku)
    }

    onSaveRecord({
      plataforma: form.plataforma,
      loja,
      idPedido: form.idPedido.trim() || 'Sem ID',
      nomeCliente: form.nomeCliente.trim(),
      nomeItem: form.nomeItem.trim() || 'Item não informado',
      sku: form.sku.trim(),
      quantidade: form.quantidade || 1,
      estado: form.estado.trim().toUpperCase(),
      motivo: form.motivo.trim(),
      codigoRastreio: form.codigoRastreio.trim(),
      valor: form.valor.trim(),
      dataPedido: dataPedido || undefined,
      dataPrevista: form.dataPrevista,
      categoriaLogistica: categoriaLogistica || undefined,
      status,
      condicaoChegada: '',
      observacoes: form.observacoes.trim(),
      screenshotThumb: thumb1,
      screenshotThumb2: thumb2,
      cadastradoPor: operatorName.trim() || undefined,
      recebidoEm: status === 'recebido' ? new Date().toISOString() : undefined,
    })

    setSkuFromMemory(false)
    setDataPedido('')
    setCategoriaLogistica('')
    resetScanner()
  }

  const isFieldFound = (field: string) => form.camposEncontrados.includes(field)

  const FieldBadge = ({ field }: { field: string }) =>
    isFieldFound(field) ? (
      <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
        <Sparkles className="h-2.5 w-2.5" />
        {isLocalOcr ? 'OCR' : 'IA'}
      </span>
    ) : null

  const currentImgUrl = images[activeImgIdx] ?? images[0] ?? null

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      {!showManualForm ? (
        <div className="p-5 sm:p-6">
          {/* Company selector bar before uploading */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-slate-700">
              Empresa da devolução:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {ALL_COMPANIES.map((c) => {
                const st = COMPANY_STYLES[c]
                const active = loja === c
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setLoja(c)}
                    title={COMPANY_PLATFORMS[c].join(', ')}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? `${st.activeBg} ${st.activeText} ${st.activeBorder} shadow-2xs`
                        : `${st.bg} ${st.text} ${st.border} hover:opacity-90`
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        active ? 'bg-white' : st.dot
                      }`}
                    />
                    {COMPANY_LABELS[c]}
                  </button>
                )
              })}
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDragging(false)
              if (e.dataTransfer.files?.length) {
                void handleFiles(e.dataTransfer.files)
              }
            }}
            className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-all ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-slate-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleFiles(e.target.files)
                }
                e.target.value = ''
              }}
            />

            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <ImagePlus className="h-6 w-6" />
            </div>

            <h2 className="text-base font-semibold text-slate-900 sm:text-lg">
              Envie ou cole até 2 prints da devolução
            </h2>
            <p className="mt-1 max-w-xl text-sm text-slate-600">
              Arraste 1 ou 2 imagens em sequência da mesma página, selecione os arquivos ou pressione{' '}
              <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-800 shadow-xs">
                Ctrl + V
              </kbd>{' '}
              (você pode colar o 1º print e logo depois colar o 2º para juntar os campos).
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700"
              >
                <Upload className="h-4 w-4" />
                Selecionar print(s)
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowManualForm(true)
                  setImages([])
                  setForm(EMPTY_FORM)
                }}
                className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Registrar sem print
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2 border-t border-slate-200/80 pt-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                Testar agora com exemplos:
              </span>
              {DEMO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => runDemoPreset(preset)}
                  className="cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {!canAutoRead && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
              <div className="flex items-center gap-2">
                <ClipboardPaste className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Leitura automática pausada:</strong> informe sua chave de API ou volte para o modo <strong>OCR Local no navegador</strong> (grátis).
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white transition hover:bg-amber-700"
              >
                <Settings className="h-3.5 w-3.5" />
                Configurar leitor
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">
                {images.length > 1
                  ? 'Conferir dados combinados dos 2 prints'
                  : images.length === 1
                    ? 'Conferir dados extraídos do print'
                    : 'Novo registro de devolução'}
              </h2>
              {isDemoMode && (
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                  Demonstração
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={resetScanner}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-4 w-4" />
              Cancelar
            </button>
          </div>

          {aiError && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="flex-1">{aiError}</div>
            </div>
          )}

          {aiInfo && !isAnalyzing && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-sm text-indigo-900">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-600" />
                <span>{aiInfo}</span>
              </div>
              {!canAutoRead && !isDemoMode && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="cursor-pointer rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Configurar leitor
                </button>
              )}
            </div>
          )}

          {isDuplicate && (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Atenção: já existe uma devolução cadastrada com o pedido{' '}
                <strong>{form.idPedido}</strong>. Verifique se não é duplicada.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left: Screenshot Preview (1 or 2 prints) */}
            <div className="lg:col-span-5">
              {currentImgUrl ? (
                <div className="space-y-2.5">
                  {/* Switcher tabs for Print 1 / Print 2 */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {images.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setActiveImgIdx(idx)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                            activeImgIdx === idx
                              ? 'bg-indigo-600 text-white shadow-2xs'
                              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          Print {idx + 1}
                        </button>
                      ))}
                      {images.length === 1 && !isDemoMode && (
                        <button
                          type="button"
                          disabled={isAnalyzing}
                          onClick={() => addSecondInputRef.current?.click()}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-dashed border-indigo-300 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          2º print (ou Ctrl+V)
                        </button>
                      )}
                    </div>

                    {images.length > 1 && !isAnalyzing && (
                      <button
                        type="button"
                        onClick={() => removeImageAt(activeImgIdx)}
                        title={`Remover Print ${activeImgIdx + 1}`}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remover
                      </button>
                    )}
                  </div>

                  <div className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                    <img
                      src={currentImgUrl}
                      alt={`Print ${activeImgIdx + 1} da devolução`}
                      className="max-h-[420px] w-full cursor-zoom-in object-contain"
                      onClick={() => setZoomedUrl(currentImgUrl)}
                    />
                    {isAnalyzing && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/65 px-6 text-center text-white backdrop-blur-[2px]">
                        <Loader2 className="h-8 w-8 animate-spin text-indigo-300" />
                        <p className="mt-2.5 text-sm font-medium">
                          {ocrProgress
                            ? ocrProgress.status
                            : images.length > 1
                              ? 'Lendo os 2 prints com IA...'
                              : 'Lendo print com IA...'}
                        </p>
                        {ocrProgress && (
                          <div className="mt-2.5 w-full max-w-[220px]">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                              <div
                                className="h-full rounded-full bg-indigo-400 transition-all duration-200"
                                style={{ width: `${ocrProgress.pct}%` }}
                              />
                            </div>
                            <span className="mt-1 block text-[11px] text-slate-200">
                              {ocrProgress.pct}% (100% local no navegador)
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setZoomedUrl(currentImgUrl)}
                      className="absolute right-2.5 bottom-2.5 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900/75 px-2.5 py-1.5 text-xs font-medium text-white opacity-90 transition hover:bg-slate-900"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                      Ampliar
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Trocar print(s)
                    </button>
                    {canAutoRead && !isAnalyzing && (
                      <button
                        type="button"
                        onClick={() => void analyzeImages(images)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        {isLocalOcr ? 'Reler com OCR' : 'Reanalisar com IA'}
                      </button>
                    )}
                    {form.textoOcrBruto && (
                      <button
                        type="button"
                        onClick={() => setShowRawText((s) => !s)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Texto lido
                        {showRawText ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {showRawText && form.textoOcrBruto && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="mb-1 text-[11px] font-semibold text-slate-500 uppercase">
                        Texto bruto extraído pelo OCR (selecione para copiar)
                      </div>
                      <pre className="max-h-40 overflow-y-auto font-mono text-[11px] whitespace-pre-wrap text-slate-700">
                        {form.textoOcrBruto}
                      </pre>
                    </div>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleFiles(e.target.files, false)
                      }
                      e.target.value = ''
                    }}
                  />
                  <input
                    ref={addSecondInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleFiles(e.target.files, true)
                      }
                      e.target.value = ''
                    }}
                  />
                </div>
              ) : (
                <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 p-6 text-center">
                  <ImagePlus className="h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-700">
                    Nenhum print anexado
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Você pode colar até 2 prints com Ctrl+V a qualquer momento ou anexar abaixo.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Anexar print(s)
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        void handleFiles(e.target.files, false)
                      }
                      e.target.value = ''
                    }}
                  />
                </div>
              )}
            </div>

            {/* Right: Form */}
            <form onSubmit={handleSubmit} className="space-y-4 lg:col-span-7">
              {/* Prominent Company Selector inside Form */}
              <div
                className={`rounded-xl border p-3 transition ${
                  !loja
                    ? 'border-amber-300 bg-amber-50/60'
                    : 'border-slate-200 bg-slate-50/70'
                }`}
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    Empresa / Loja *
                  </span>
                  {!loja && (
                    <span className="text-[11px] font-medium text-amber-700">
                      Selecione para diferenciar o pedido
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {ALL_COMPANIES.map((c) => {
                    const allowed = getCompaniesForPlatform(
                      form.plataforma
                    ).includes(c)
                    const st = COMPANY_STYLES[c]
                    const active = loja === c
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={!allowed}
                        onClick={() => {
                          setLoja(c)
                          setAiError(null)
                        }}
                        title={
                          allowed
                            ? COMPANY_PLATFORMS[c].join(', ')
                            : `${COMPANY_LABELS[c]} não opera em ${form.plataforma}`
                        }
                        className={`flex flex-col items-center justify-center rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                          !allowed
                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-55'
                            : active
                              ? `${st.activeBg} ${st.activeText} ${st.activeBorder} cursor-pointer shadow-xs`
                              : `${st.bg} ${st.text} ${st.border} cursor-pointer hover:opacity-90`
                        }`}
                      >
                        <span>{COMPANY_LABELS[c]}</span>
                        <span
                          className={`mt-0.5 text-[10px] font-normal ${
                            active ? 'text-white/85' : 'opacity-75'
                          }`}
                        >
                          {allowed ? 'Disponível' : `Sem ${form.plataforma}`}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Plataforma
                      <FieldBadge field="plataforma" />
                    </label>
                    <select
                      value={form.plataforma}
                      onChange={(e) => {
                        const nextPlat = e.target.value as Platform
                        setForm({
                          ...form,
                          plataforma: nextPlat,
                        })
                        if (
                          loja &&
                          !getCompaniesForPlatform(nextPlat).includes(loja)
                        ) {
                          setLoja('')
                        }
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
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
                      Empresa / Loja
                    </label>
                    <select
                      value={loja}
                      onChange={(e) => setLoja(e.target.value as StoreCompany)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                    >
                      <option value="">Selecionar...</option>
                      {getCompaniesForPlatform(form.plataforma).map((c) => (
                        <option key={c} value={c}>
                          {COMPANY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    ID do Pedido *
                    <FieldBadge field="idPedido" />
                  </label>
                  <input
                    type="text"
                    value={form.idPedido}
                    onChange={(e) =>
                      setForm({ ...form, idPedido: e.target.value })
                    }
                    placeholder="Ex: 2000010482917362"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Nome do Item / Produto *
                    <FieldBadge field="nomeItem" />
                  </label>
                  <input
                    type="text"
                    value={form.nomeItem}
                    onChange={(e) =>
                      setForm({ ...form, nomeItem: e.target.value })
                    }
                    placeholder="Ex: Kit 3 Potes Herméticos Vidro 1L"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    SKU / Variação
                    <FieldBadge field="sku" />
                    {skuFromMemory && (
                      <span className="ml-1.5 inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                        Memória
                      </span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) => {
                      setSkuFromMemory(false)
                      setForm({ ...form, sku: e.target.value })
                    }}
                    placeholder="Ex: AF-DIG-55L-127V"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Qtd
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={form.quantidade}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          quantidade: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Estado (UF)
                      <FieldBadge field="estado" />
                    </label>
                    <select
                      value={form.estado}
                      onChange={(e) =>
                        setForm({ ...form, estado: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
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
                    Nome do Cliente
                    <FieldBadge field="nomeCliente" />
                  </label>
                  <input
                    type="text"
                    value={form.nomeCliente}
                    onChange={(e) =>
                      setForm({ ...form, nomeCliente: e.target.value })
                    }
                    placeholder="Quando disponível no print"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Código de Rastreio
                    <FieldBadge field="codigoRastreio" />
                  </label>
                  <input
                    type="text"
                    value={form.codigoRastreio}
                    onChange={(e) =>
                      setForm({ ...form, codigoRastreio: e.target.value })
                    }
                    placeholder="Ex: BR269001827364S"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Motivo da Devolução
                    <FieldBadge field="motivo" />
                  </label>
                  <input
                    type="text"
                    list="common-reasons-list"
                    value={form.motivo}
                    onChange={(e) =>
                      setForm({ ...form, motivo: e.target.value })
                    }
                    placeholder="Ex: Arrependimento, Defeito, Não serviu..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                  <datalist id="common-reasons-list">
                    {COMMON_REASONS.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Pedido feito em
                    </label>
                    <input
                      type="date"
                      value={dataPedido}
                      onChange={(e) => setDataPedido(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Data da Solicitação
                      <FieldBadge field="dataPrevista" />
                    </label>
                    <input
                      type="date"
                      value={form.dataPrevista}
                      onChange={(e) =>
                        setForm({ ...form, dataPrevista: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Status Inicial
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ReturnStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  >
                    <option value="aguardando">Aguardando</option>
                    <option value="recebido">Já recebido</option>
                    <option value="conferido">Conferido OK</option>
                    <option value="contestacao">Contestação</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Observações
                    <FieldBadge field="observacoes" />
                  </label>
                  <textarea
                    rows={2}
                    value={form.observacoes}
                    onChange={(e) =>
                      setForm({ ...form, observacoes: e.target.value })
                    }
                    placeholder="Detalhes extras, prazo de contestação, variação..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    list="scanner-team-names"
                    value={operatorName}
                    onChange={(e) => setOperatorName(e.target.value)}
                    placeholder="Seu nome (opcional)"
                    className="w-44 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                  <datalist id="scanner-team-names">
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.nome} />
                    ))}
                  </datalist>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={resetScanner}
                    className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isAnalyzing}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Salvar devolução
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Zoom lightbox */}
      {zoomedUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setZoomedUrl(null)}
        >
          <div className="relative max-h-[90vh] max-w-5xl">
            <img
              src={zoomedUrl}
              alt="Print ampliado"
              className="max-h-[88vh] rounded-xl object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setZoomedUrl(null)}
              className="absolute -top-3 -right-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white text-slate-800 shadow-lg hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
