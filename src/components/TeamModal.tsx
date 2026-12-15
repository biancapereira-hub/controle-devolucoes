import React, { useEffect, useState } from 'react'
import {
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { TeamMember, TeamRole } from '../types'

interface TeamModalProps {
  open: boolean
  members: TeamMember[]
  onClose: () => void
  onSaveMembers: (members: TeamMember[]) => void
}

export const TeamModal: React.FC<TeamModalProps> = ({
  open,
  members,
  onClose,
  onSaveMembers,
}) => {
  const [authPin, setAuthPin] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [unlockedBy, setUnlockedBy] = useState<TeamMember | null>(null)

  const [nome, setNome] = useState('')
  const [setor, setSetor] = useState<TeamRole>('expedicao')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (open) {
      setAuthPin('')
      setAuthError(null)
      setUnlockedBy(null)
      setError(null)
      setRevealedIds(new Set())
    }
  }, [open])

  if (!open) return null

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault()
    setAuthError(null)
    const clean = authPin.replace(/\D/g, '')
    const found = members.find((m) => m.pin === clean)
    if (!found) {
      setAuthError('PIN não encontrado. Tente novamente.')
      return
    }
    if (found.setor !== 'admin') {
      setAuthError(
        `O PIN informado é de ${found.nome} (Expedição). Apenas membros do E-commerce podem gerenciar a equipe.`
      )
      return
    }
    setUnlockedBy(found)
  }

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const trimmedName = nome.trim()
    const cleanPin = pin.replace(/\D/g, '')

    if (trimmedName.length < 2) {
      setError('Informe o nome do colaborador.')
      return
    }
    if (cleanPin.length < 4 || cleanPin.length > 6) {
      setError('A senha numérica (PIN) deve ter entre 4 e 6 dígitos.')
      return
    }
    if (members.some((m) => m.pin === cleanPin)) {
      setError('Este PIN já está em uso por outro colaborador. Escolha outro.')
      return
    }

    const newMember: TeamMember = {
      id: `tm-${Date.now()}`,
      nome: trimmedName,
      setor,
      pin: cleanPin,
    }
    onSaveMembers([...members, newMember])
    setNome('')
    setPin('')
  }

  const handleRemove = (member: TeamMember) => {
    setError(null)
    if (member.setor === 'admin') {
      const adminCount = members.filter((m) => m.setor === 'admin').length
      if (adminCount <= 1) {
        setError(
          'Mantenha pelo menos 1 colaborador do setor E-commerce cadastrado para não perder o acesso.'
        )
        return
      }
    }
    onSaveMembers(members.filter((m) => m.id !== member.id))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2">
            {unlockedBy ? (
              <Users className="h-5 w-5 text-indigo-600" />
            ) : (
              <Lock className="h-5 w-5 text-indigo-600" />
            )}
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Acessos
              </h3>
              <p className="text-xs text-slate-500">
                {unlockedBy
                  ? `Acesso liberado para ${unlockedBy.nome} (E-commerce)`
                  : 'Acesso restrito ao setor E-commerce'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!unlockedBy ? (
          <form onSubmit={handleUnlock} className="space-y-4 p-6">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs text-indigo-900">
              Para visualizar PINs, adicionar ou remover colaboradores, informe o{' '}
              <strong>PIN numérico de um membro do setor E-commerce</strong>.
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                PIN do E-commerce
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={authPin}
                  onChange={(e) => {
                    setAuthPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                    setAuthError(null)
                  }}
                  placeholder="Digite o PIN"
                  className="w-full rounded-xl border border-slate-300 py-2.5 pr-4 pl-10 font-mono text-base tracking-[0.35em] focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 focus:outline-none"
                />
              </div>
              {authError && (
                <p className="mt-2 text-xs font-medium text-rose-600">
                  {authError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={authPin.length < 4}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                Desbloquear
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="space-y-5 overflow-y-auto p-6">
              {/* Add new member */}
              <form
                onSubmit={handleAdd}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  Adicionar colaborador
                </div>

                {error && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Nome
                    </label>
                    <input
                      type="text"
                      value={nome}
                      onChange={(e) => setNome(e.target.value)}
                      placeholder="Ex: João"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Setor
                    </label>
                    <select
                      value={setor}
                      onChange={(e) => setSetor(e.target.value as TeamRole)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="expedicao">Expedição</option>
                      <option value="admin">E-commerce</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      PIN (4-6 nº)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pin}
                      onChange={(e) =>
                        setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="1234"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tracking-widest focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Cadastrar PIN
                  </button>
                </div>
              </form>

              {/* List */}
              <div className="space-y-2">
                <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  Colaboradores cadastrados ({members.length})
                </div>

                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {members.map((m) => {
                    const isRevealed = revealedIds.has(m.id)
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-900">
                              {m.nome}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                m.setor === 'admin'
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              {m.setor === 'admin' ? 'E-commerce' : 'Expedição'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs text-slate-700">
                            <KeyRound className="h-3 w-3 text-slate-400" />
                            <span>{isRevealed ? m.pin : '••••'}</span>
                            <button
                              type="button"
                              onClick={() => toggleReveal(m.id)}
                              title={isRevealed ? 'Ocultar PIN' : 'Mostrar PIN'}
                              className="ml-0.5 cursor-pointer text-slate-400 hover:text-slate-700"
                            >
                              {isRevealed ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemove(m)}
                            title="Remover colaborador"
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2.5 text-xs text-indigo-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                <span>
                  Quando alguém da <strong>Expedição</strong> confirmar o recebimento ou conferência de uma devolução, o sistema pedirá o PIN numérico para gravar automaticamente o nome e o horário no histórico.
                </span>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 px-6 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Concluir
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
