import React, { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { AiConfig, AiProvider, ReturnRecord } from '../types'
import { testAiConnection } from '../services/aiExtractor'
import { exportRecordsToJson } from '../utils/storage'

interface SettingsModalProps {
  open: boolean
  config: AiConfig
  records: ReturnRecord[]
  onClose: () => void
  onSaveConfig: (config: AiConfig) => void
  onImportRecords: (records: ReturnRecord[]) => void
}

const MODELS: Record<AiProvider, { value: string; label: string }[]> = {
  local_ocr: [
    {
      value: 'tesseract-por',
      label: 'Tesseract.js Português (100% local no navegador)',
    },
  ],
  gemini: [
    {
      value: 'gemini-3.5-flash-lite',
      label: 'Gemini 3.5 Flash-Lite (Recomendado — plano gratuito)',
    },
  ],
  openai: [
    { value: 'gpt-4o-mini', label: 'GPT-4o mini (Econômico e preciso)' },
    { value: 'gpt-4o', label: 'GPT-4o (Máxima precisão)' },
  ],
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  config,
  records,
  onClose,
  onSaveConfig,
  onImportRecords,
}) => {
  const [draft, setDraft] = useState<AiConfig>(config)
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    message: string
  } | null>(null)
  const importRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setDraft(config)
      setTestResult(null)
    }
  }, [open, config])

  if (!open) return null

  const handleProviderChange = (provider: AiProvider) => {
    setDraft({
      ...draft,
      provider,
      model: MODELS[provider][0].value,
    })
    setTestResult(null)
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    try {
      const msg = await testAiConnection(draft)
      setTestResult({ ok: true, message: msg })
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Erro ao testar conexão.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    onSaveConfig(draft)
    onClose()
  }

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result))
        if (!Array.isArray(parsed)) {
          alert('Arquivo JSON inválido: esperado uma lista de devoluções.')
          return
        }
        onImportRecords(parsed as ReturnRecord[])
        alert(`${parsed.length} registros importados com sucesso!`)
        onClose()
      } catch {
        alert('Não foi possível ler o arquivo JSON.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            <h3 className="text-base font-semibold text-slate-900">
              Configurações de IA & Backup
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-5 p-6">
          <div>
            <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Motor de Leitura dos Prints
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => handleProviderChange('local_ocr')}
                className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                  draft.provider === 'local_ocr'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  OCR Local
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  No navegador, sem chave e 100% grátis
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleProviderChange('gemini')}
                className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                  draft.provider === 'gemini'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  Google Gemini
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  IA online (plano gratuito)
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleProviderChange('openai')}
                className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                  draft.provider === 'openai'
                    ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">
                  OpenAI
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  IA online (GPT-4o)
                </div>
              </button>
            </div>
          </div>

          {draft.provider === 'local_ocr' ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
              <div className="font-semibold text-emerald-950">
                Modo 100% local ativo (Tesseract.js)
              </div>
              <p className="mt-1 leading-relaxed text-emerald-800">
                A leitura dos prints acontece diretamente no seu navegador, sem enviar imagens para serviços externos e sem precisar instalar programas nem criar chave de API. Na primeira leitura, o navegador baixa o pacote de português (~4 MB) e guarda em cache.
              </p>
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Modelo
                </label>
                <select
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
                >
                  {MODELS[draft.provider].map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">
                    Chave de API ({draft.provider === 'gemini' ? 'Google AI Studio' : 'OpenAI'})
                  </label>
                  <a
                    href={
                      draft.provider === 'gemini'
                        ? 'https://aistudio.google.com/apikey'
                        : 'https://platform.openai.com/api-keys'
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                  >
                    Obter chave
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={draft.apiKey}
                    onChange={(e) => {
                      setDraft({ ...draft, apiKey: e.target.value })
                      setTestResult(null)
                    }}
                    placeholder={
                      draft.provider === 'gemini' ? 'AIzaSy...' : 'sk-...'
                    }
                    className="w-full rounded-lg border border-slate-300 py-2 pr-10 pl-9 font-mono text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute top-2 right-2.5 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-600"
                  >
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Sua chave fica salva apenas no seu navegador (localStorage) e é enviada diretamente para a API escolhida.
                </p>
              </div>

              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={testing || !draft.apiKey.trim()}
                  onClick={handleTest}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {testing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  )}
                  Testar conexão
                </button>
                {testResult && (
                  <span
                    className={`text-xs font-medium ${
                      testResult.ok ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {testResult.message}
                  </span>
                )}
              </div>
            </>
          )}

          {/* Backup section */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
              Backup dos dados ({records.length} registros)
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Exporte um arquivo JSON para guardar cópia ou transferir seus registros para outro computador.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportRecordsToJson(records)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar Backup JSON
              </button>
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Restaurar JSON
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportJson}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Fechar
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Salvar configurações
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
