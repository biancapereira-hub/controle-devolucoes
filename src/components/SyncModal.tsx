import React, { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Copy,
  Database,
  ExternalLink,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react'
import {
  SUPABASE_SCHEMA_SQL,
  SupabaseConfig,
  isSupabaseConfigured,
  testSupabaseConnection,
} from '../services/supabaseSync'

interface SyncModalProps {
  open: boolean
  config: SupabaseConfig
  connected: boolean
  localRealCount: number
  onClose: () => void
  onSaveConfig: (cfg: SupabaseConfig) => void
  onPushLocal: () => Promise<void>
}

export const SyncModal: React.FC<SyncModalProps> = ({
  open,
  config,
  connected,
  localRealCount,
  onClose,
  onSaveConfig,
  onPushLocal,
}) => {
  const [url, setUrl] = useState(config.url)
  const [anonKey, setAnonKey] = useState(config.anonKey)
  const [testing, setTesting] = useState(false)
  const [pushing, setPushing] = useState(false)
  const [copiedSql, setCopiedSql] = useState(false)
  const [feedback, setFeedback] = useState<{
    ok: boolean
    text: string
  } | null>(null)

  useEffect(() => {
    if (open) {
      setUrl(config.url)
      setAnonKey(config.anonKey)
      setFeedback(null)
    }
  }, [open, config])

  if (!open) return null

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL)
      setCopiedSql(true)
      setTimeout(() => setCopiedSql(false), 2500)
    } catch {
      setFeedback({
        ok: false,
        text: 'Não foi possível copiar automaticamente. Selecione o SQL abaixo.',
      })
    }
  }

  const handleConnect = async () => {
    const next = { url: url.trim(), anonKey: anonKey.trim() }
    setTesting(true)
    setFeedback(null)
    try {
      const res = await testSupabaseConnection(next)
      setFeedback({ ok: res.ok, text: res.message })
      if (res.ok) {
        onSaveConfig(next)
      }
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Erro ao testar conexão.',
      })
    } finally {
      setTesting(false)
    }
  }

  const handleDisconnect = () => {
    onSaveConfig({ url: '', anonKey: '' })
    setUrl('')
    setAnonKey('')
    setFeedback({
      ok: true,
      text: 'Desconectado. O app voltou para o armazenamento local deste navegador.',
    })
  }

  const handlePush = async () => {
    setPushing(true)
    setFeedback(null)
    try {
      await onPushLocal()
      setFeedback({
        ok: true,
        text: 'Dados locais enviados para o Supabase com sucesso!',
      })
    } catch (err) {
      setFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : 'Erro ao enviar dados para a nuvem.',
      })
    } finally {
      setPushing(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                connected
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-indigo-100 text-indigo-700'
              }`}
            >
              {connected ? (
                <Cloud className="h-5 w-5" />
              ) : (
                <Database className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Sincronização em Nuvem (Supabase)
              </h2>
              <p className="text-xs text-slate-500">
                Compartilhe a fila de devoluções em tempo real entre E-commerce e Expedição
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5 text-sm">
          {/* Step-by-step instructions */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                Passo a passo (1 única vez, grátis)
              </p>
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
              >
                Abrir Supabase
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <ol className="mt-2.5 list-inside list-decimal space-y-1.5 text-xs text-slate-600">
              <li>
                Crie um projeto gratuito no <strong>Supabase</strong> (região{' '}
                <em>South America - São Paulo</em>).
              </li>
              <li>
                No menu esquerdo, abra <strong>SQL Editor</strong>, clique no
                botão abaixo para copiar o script, cole e clique em{' '}
                <strong>Run</strong>.
              </li>
              <li>
                Em <strong>Project Settings → Data API / API Keys</strong>,
                copie a <strong>Project URL</strong> e a chave pública{' '}
                <strong>anon / publishable</strong> e cole abaixo.
              </li>
            </ol>
            <div className="mt-3">
              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                {copiedSql ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    SQL copiado! Cole no SQL Editor
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar SQL das tabelas
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Credentials form */}
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Project URL
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://seu-projeto.supabase.co"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Chave Pública (anon / publishable key)
              </label>
              <input
                type="password"
                value={anonKey}
                onChange={(e) => setAnonKey(e.target.value)}
                placeholder="eyJhbGciOi... ou sb_publishable_..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
              />
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                feedback.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {connected && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div>
                <p className="text-xs font-semibold text-emerald-900">
                  Banco online conectado em tempo real
                </p>
                <p className="text-[11px] text-emerald-700">
                  Cadastros do E-commerce aparecem instantaneamente na Expedição.
                </p>
              </div>
              {localRealCount > 0 && (
                <button
                  type="button"
                  disabled={pushing}
                  onClick={() => void handlePush()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {pushing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <UploadCloud className="h-3.5 w-3.5" />
                  )}
                  Enviar dados locais ({localRealCount})
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          {isSupabaseConfigured(config) ? (
            <button
              type="button"
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
            >
              <CloudOff className="h-3.5 w-3.5" />
              Desconectar
            </button>
          ) : (
            <span className="text-xs text-slate-400">
              Modo atual: local neste navegador
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={testing || !url.trim() || !anonKey.trim()}
              onClick={() => void handleConnect()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {testing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Conectando...
                </>
              ) : (
                <>
                  <Cloud className="h-3.5 w-3.5" />
                  Testar e Conectar
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
