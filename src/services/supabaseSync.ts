import { createClient, SupabaseClient } from '@supabase/supabase-js'
import {
  InspectionCondition,
  LogisticsCategory,
  Platform,
  ReturnRecord,
  ReturnStatus,
  StoreCompany,
  TeamMember,
  TeamRole,
} from '../types'

export interface SupabaseConfig {
  url: string
  anonKey: string
}

const SUPABASE_CONFIG_KEY = 'devolucoes_ecommerce_supabase_config_v1'

export const SUPABASE_SCHEMA_SQL = `-- Cole e execute 1 vez no SQL Editor do Supabase
create table if not exists public.returns (
  id text primary key,
  plataforma text not null default 'Outro',
  loja text not null default '',
  id_pedido text not null default '',
  nome_cliente text not null default '',
  nome_item text not null default '',
  sku text not null default '',
  quantidade integer not null default 1,
  estado text not null default '',
  motivo text not null default '',
  codigo_rastreio text not null default '',
  valor text not null default '',
  data_pedido text not null default '',
  data_prevista text not null default '',
  categoria_logistica text not null default '',
  status text not null default 'aguardando',
  condicao_chegada text not null default '',
  observacoes text not null default '',
  screenshot_thumb text,
  screenshot_thumb2 text,
  cadastrado_por text,
  conferido_por text,
  conferido_em text,
  criado_em timestamptz not null default now(),
  recebido_em text
);

create table if not exists public.team_members (
  id text primary key,
  nome text not null,
  setor text not null check (setor in ('admin', 'expedicao')),
  pin text not null
);

create table if not exists public.sku_memory (
  product_key text primary key,
  sku text not null,
  updated_at timestamptz not null default now()
);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.returns, public.team_members, public.sku_memory to anon, authenticated;

alter table public.returns enable row level security;
alter table public.team_members enable row level security;
alter table public.sku_memory enable row level security;

drop policy if exists "returns_all" on public.returns;
create policy "returns_all" on public.returns for all to anon, authenticated using (true) with check (true);
drop policy if exists "team_members_all" on public.team_members;
create policy "team_members_all" on public.team_members for all to anon, authenticated using (true) with check (true);
drop policy if exists "sku_memory_all" on public.sku_memory;
create policy "sku_memory_all" on public.sku_memory for all to anon, authenticated using (true) with check (true);

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'returns') then
    alter publication supabase_realtime add table public.returns;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_members') then
    alter publication supabase_realtime add table public.team_members;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sku_memory') then
    alter publication supabase_realtime add table public.sku_memory;
  end if;
end $$;`

export function loadSupabaseConfig(): SupabaseConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? ''
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? ''
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey }
  }
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SupabaseConfig>
      if (parsed.url && parsed.anonKey) {
        return { url: parsed.url.trim(), anonKey: parsed.anonKey.trim() }
      }
    }
  } catch {
    // ignore
  }
  return { url: '', anonKey: '' }
}

export function normalizeSupabaseUrl(raw: string): string {
  let u = raw.trim()
  if (!u) return ''
  // Accept bare Project ID like "xjohnfpxmxpoxldrovyh"
  if (/^[a-z0-9]{15,30}$/i.test(u)) {
    return `https://${u.toLowerCase()}.supabase.co`
  }
  // Accept dashboard URL like "https://supabase.com/dashboard/project/<id>"
  const dash = u.match(/supabase\.com\/dashboard\/project\/([a-z0-9]{15,30})/i)
  if (dash?.[1]) {
    return `https://${dash[1].toLowerCase()}.supabase.co`
  }
  if (!/^https?:\/\//i.test(u)) {
    u = `https://${u}`
  }
  u = u.replace(/\/rest\/v1.*$/i, '').replace(/\/+$/, '')
  return u
}

export function saveSupabaseConfig(cfg: SupabaseConfig): void {
  const clean = {
    url: normalizeSupabaseUrl(cfg.url),
    anonKey: cfg.anonKey.trim(),
  }
  if (!clean.url || !clean.anonKey) {
    localStorage.removeItem(SUPABASE_CONFIG_KEY)
    return
  }
  localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(clean))
}

export function isSupabaseConfigured(cfg: SupabaseConfig): boolean {
  return Boolean(normalizeSupabaseUrl(cfg.url) && cfg.anonKey.trim())
}

let cachedClient: SupabaseClient | null = null
let cachedKey = ''

export function getSupabaseClient(cfg: SupabaseConfig): SupabaseClient | null {
  const cleanUrl = normalizeSupabaseUrl(cfg.url)
  const cleanKey = cfg.anonKey.trim()
  if (!cleanUrl || !cleanKey) return null
  const sig = `${cleanUrl}|${cleanKey}`
  if (cachedClient && cachedKey === sig) return cachedClient
  cachedClient = createClient(cleanUrl, cleanKey)
  cachedKey = sig
  return cachedClient
}

interface ReturnRow {
  id: string
  plataforma: string
  loja?: string | null
  id_pedido: string
  nome_cliente: string
  nome_item: string
  sku: string
  quantidade: number
  estado: string
  motivo: string
  codigo_rastreio: string
  valor: string
  data_pedido?: string | null
  data_prevista: string
  categoria_logistica?: string | null
  status: string
  condicao_chegada: string
  observacoes: string
  screenshot_thumb: string | null
  screenshot_thumb2: string | null
  cadastrado_por: string | null
  conferido_por: string | null
  conferido_em: string | null
  criado_em: string
  recebido_em: string | null
}

function recordToRow(r: ReturnRecord, includeLogisticsCols = true): ReturnRow {
  const base: ReturnRow = {
    id: r.id,
    plataforma: r.plataforma,
    id_pedido: r.idPedido,
    nome_cliente: r.nomeCliente,
    nome_item: r.nomeItem,
    sku: r.sku,
    quantidade: r.quantidade,
    estado: r.estado,
    motivo: r.motivo,
    codigo_rastreio: r.codigoRastreio,
    valor: r.valor ?? '',
    data_prevista: r.dataPrevista,
    status: r.status,
    condicao_chegada: r.condicaoChegada,
    observacoes: r.observacoes,
    screenshot_thumb: r.screenshotThumb ?? null,
    screenshot_thumb2: r.screenshotThumb2 ?? null,
    cadastrado_por: r.cadastradoPor ?? null,
    conferido_por: r.conferidoPor ?? null,
    conferido_em: r.conferidoEm ?? null,
    criado_em: r.criadoEm,
    recebido_em: r.recebidoEm ?? null,
  }
  if (includeLogisticsCols) {
    base.loja = r.loja ?? ''
    base.data_pedido = r.dataPedido ?? ''
    base.categoria_logistica = r.categoriaLogistica ?? ''
  }
  return base
}

function rowToRecord(row: ReturnRow): ReturnRecord {
  return {
    id: row.id,
    plataforma: (row.plataforma || 'Outro') as Platform,
    loja: (row.loja || '') as StoreCompany,
    idPedido: row.id_pedido ?? '',
    nomeCliente: row.nome_cliente ?? '',
    nomeItem: row.nome_item ?? '',
    sku: row.sku ?? '',
    quantidade: Number(row.quantidade) || 1,
    estado: row.estado ?? '',
    motivo: row.motivo ?? '',
    codigoRastreio: row.codigo_rastreio ?? '',
    valor: row.valor ?? '',
    dataPedido: row.data_pedido ?? '',
    dataPrevista: row.data_prevista ?? '',
    categoriaLogistica: (row.categoria_logistica || '') as LogisticsCategory,
    status: (row.status || 'aguardando') as ReturnStatus,
    condicaoChegada: (row.condicao_chegada || '') as InspectionCondition,
    observacoes: row.observacoes ?? '',
    screenshotThumb: row.screenshot_thumb ?? undefined,
    screenshotThumb2: row.screenshot_thumb2 ?? undefined,
    cadastradoPor: row.cadastrado_por ?? undefined,
    conferidoPor: row.conferido_por ?? undefined,
    conferidoEm: row.conferido_em ?? undefined,
    criadoEm: row.criado_em,
    recebidoEm: row.recebido_em ?? undefined,
  }
}

export async function testSupabaseConnection(
  cfg: SupabaseConfig
): Promise<{ ok: boolean; message: string }> {
  const cleanUrl = normalizeSupabaseUrl(cfg.url)
  const cleanKey = cfg.anonKey.trim()
  if (!cleanUrl || !cleanKey) {
    return { ok: false, message: 'Informe a Project URL e a chave pública (anon).' }
  }
  try {
    const parsed = new URL(cleanUrl)
    if (!parsed.hostname.includes('.')) {
      return {
        ok: false,
        message: 'Project URL inválida. Exemplo: https://xxxxx.supabase.co',
      }
    }
  } catch {
    return {
      ok: false,
      message: 'Project URL inválida. Exemplo: https://xxxxx.supabase.co',
    }
  }

  try {
    const client = getSupabaseClient({ url: cleanUrl, anonKey: cleanKey })
    if (!client) {
      return { ok: false, message: 'Não foi possível inicializar o cliente Supabase.' }
    }
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              'Tempo esgotado (10s). Verifique se a Project URL está correta (ex: https://xxxx.supabase.co).'
            )
          ),
        10000
      )
    )
    const queryPromise = client.from('returns').select('id').limit(1)
    const { error, status } = await Promise.race([queryPromise, timeoutPromise])
    if (error) {
      const msg = error.message || error.details || error.hint || ''
      if (
        msg.includes('does not exist') ||
        msg.includes('schema cache') ||
        error.code === '42P01' ||
        error.code === 'PGRST205' ||
        status === 404
      ) {
        return {
          ok: false,
          message:
            'Conectou no Supabase, mas as tabelas ainda não existem. Execute o SQL no SQL Editor primeiro.',
        }
      }
      if (error.code === '42501' || /permission denied/i.test(msg)) {
        return {
          ok: false,
          message:
            'Conectou no Supabase, mas falta liberar permissão (GRANT) nas tabelas. Execute o comando GRANT no SQL Editor.',
        }
      }
      if (status === 401 || /invalid api key|jwt/i.test(msg)) {
        return {
          ok: false,
          message:
            'Chave pública inválida (401). Em Project Settings → API Keys, copie a chave "Publishable" (sb_publishable_...) ou a chave "anon public" (eyJ...) — não a secret/service_role.',
        }
      }
      return {
        ok: false,
        message: `Erro Supabase (${status || error.code || 'desconhecido'}): ${msg || 'verifique a chave e as políticas RLS.'}`,
      }
    }
    return { ok: true, message: 'Conectado ao Supabase com sucesso!' }
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erro ao conectar.',
    }
  }
}

export async function fetchAllFromSupabase(cfg: SupabaseConfig): Promise<{
  returns: ReturnRecord[]
  team: TeamMember[]
  skuMemory: Record<string, string>
}> {
  const client = getSupabaseClient(cfg)
  if (!client) throw new Error('Supabase não configurado.')

  const [retRes, teamRes, skuRes] = await Promise.all([
    client.from('returns').select('*').order('criado_em', { ascending: false }),
    client.from('team_members').select('*'),
    client.from('sku_memory').select('*'),
  ])

  if (retRes.error) throw new Error(retRes.error.message)
  if (teamRes.error) throw new Error(teamRes.error.message)
  if (skuRes.error) throw new Error(skuRes.error.message)

  const returns = ((retRes.data ?? []) as ReturnRow[]).map(rowToRecord)
  const team = ((teamRes.data ?? []) as Array<{
    id: string
    nome: string
    setor: string
    pin: string
  }>).map((m) => ({
    id: m.id,
    nome: m.nome,
    setor: (m.setor === 'admin' ? 'admin' : 'expedicao') as TeamRole,
    pin: m.pin,
  }))
  const skuMemory: Record<string, string> = {}
  for (const row of (skuRes.data ?? []) as Array<{
    product_key: string
    sku: string
  }>) {
    if (row.product_key && row.sku) {
      skuMemory[row.product_key] = row.sku
    }
  }

  return { returns, team, skuMemory }
}

export async function upsertReturnInSupabase(
  cfg: SupabaseConfig,
  record: ReturnRecord
): Promise<void> {
  const client = getSupabaseClient(cfg)
  if (!client || record.isExample) return
  const { error } = await client.from('returns').upsert(recordToRow(record, true))
  if (error) {
    // Graceful fallback if optional logistics columns haven't been added via ALTER TABLE yet
    if (error.code === 'PGRST204' || /column/i.test(error.message)) {
      const retry = await client
        .from('returns')
        .upsert(recordToRow(record, false))
      if (retry.error) {
        console.error('Supabase upsert return error:', retry.error.message)
      }
      return
    }
    console.error('Supabase upsert return error:', error.message)
  }
}

export async function deleteReturnInSupabase(
  cfg: SupabaseConfig,
  id: string
): Promise<void> {
  const client = getSupabaseClient(cfg)
  if (!client) return
  const { error } = await client.from('returns').delete().eq('id', id)
  if (error) console.error('Supabase delete return error:', error.message)
}

export async function syncTeamToSupabase(
  cfg: SupabaseConfig,
  members: TeamMember[]
): Promise<void> {
  const client = getSupabaseClient(cfg)
  if (!client) return
  const { error: delErr } = await client
    .from('team_members')
    .delete()
    .neq('id', '')
  if (delErr) {
    console.error('Supabase clear team error:', delErr.message)
    return
  }
  if (members.length > 0) {
    const { error } = await client.from('team_members').insert(members)
    if (error) console.error('Supabase insert team error:', error.message)
  }
}

export async function upsertSkuMemoryInSupabase(
  cfg: SupabaseConfig,
  productKey: string,
  sku: string
): Promise<void> {
  const client = getSupabaseClient(cfg)
  if (!client || !productKey || !sku) return
  const { error } = await client.from('sku_memory').upsert({
    product_key: productKey,
    sku,
    updated_at: new Date().toISOString(),
  })
  if (error) console.error('Supabase upsert sku_memory error:', error.message)
}

export async function pushLocalDataToSupabase(
  cfg: SupabaseConfig,
  records: ReturnRecord[],
  team: TeamMember[],
  skuMemory: Record<string, string>
): Promise<{ pushedReturns: number }> {
  const client = getSupabaseClient(cfg)
  if (!client) throw new Error('Supabase não configurado.')

  const realRecords = records.filter((r) => !r.isExample)
  if (realRecords.length > 0) {
    const { error } = await client
      .from('returns')
      .upsert(realRecords.map((r) => recordToRow(r, true)))
    if (error) {
      if (error.code === 'PGRST204' || /column/i.test(error.message)) {
        const retry = await client
          .from('returns')
          .upsert(realRecords.map((r) => recordToRow(r, false)))
        if (retry.error) throw new Error(retry.error.message)
      } else {
        throw new Error(error.message)
      }
    }
  }

  if (team.length > 0) {
    const { error } = await client.from('team_members').upsert(team)
    if (error) throw new Error(error.message)
  }

  const skuRows = Object.entries(skuMemory).map(([product_key, sku]) => ({
    product_key,
    sku,
    updated_at: new Date().toISOString(),
  }))
  if (skuRows.length > 0) {
    const { error } = await client.from('sku_memory').upsert(skuRows)
    if (error) throw new Error(error.message)
  }

  return { pushedReturns: realRecords.length }
}

export function subscribeToSupabaseChanges(
  cfg: SupabaseConfig,
  onAnyChange: () => void
): () => void {
  const client = getSupabaseClient(cfg)
  if (!client) return () => {}

  const channel = client
    .channel('devolucoes-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'returns' },
      () => onAnyChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'team_members' },
      () => onAnyChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'sku_memory' },
      () => onAnyChange()
    )
    .subscribe()

  return () => {
    void client.removeChannel(channel)
  }
}
