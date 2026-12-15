-- Script de configuração do Controle de Devoluções (E-commerce + Expedição)
-- Cole e execute este script 1 única vez no SQL Editor do seu projeto Supabase.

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

-- Permissões de acesso pela chave pública (anon) da equipe
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.returns, public.team_members, public.sku_memory to anon, authenticated;

alter table public.returns enable row level security;
alter table public.team_members enable row level security;
alter table public.sku_memory enable row level security;

drop policy if exists "returns_all" on public.returns;
create policy "returns_all" on public.returns
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "team_members_all" on public.team_members;
create policy "team_members_all" on public.team_members
  for all to anon, authenticated using (true) with check (true);

drop policy if exists "sku_memory_all" on public.sku_memory;
create policy "sku_memory_all" on public.sku_memory
  for all to anon, authenticated using (true) with check (true);

-- Ativa sincronização em tempo real (Realtime) entre E-commerce e Expedição
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'returns'
  ) then
    alter publication supabase_realtime add table public.returns;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'team_members'
  ) then
    alter publication supabase_realtime add table public.team_members;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sku_memory'
  ) then
    alter publication supabase_realtime add table public.sku_memory;
  end if;
end $$;
