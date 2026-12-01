create table if not exists ordens (
  id uuid primary key default gen_random_uuid(),
  numero serial,
  created_at timestamptz default now(),
  cliente text not null,
  telefone text,
  aparelho text not null,
  imei text,
  defeito text,
  senha text,
  orcamento text,
  servico text,
  itens_servico jsonb default '[]',
  tecnico text,
  status text default 'avaliacao',
  obs text,
  checklist jsonb default '[]',
  entry_photos jsonb default '[]',
  exit_photos jsonb default '[]',
  status_history jsonb default '[]',
  forma_pagamento text,
  valor_pago text,
  garantia_dias text default '90',
  data_pagamento timestamptz
);

alter table ordens enable row level security;

create policy "permite tudo por enquanto"
  on ordens for all
  using (true)
  with check (true);

insert into storage.buckets (id, name, public)
values ('fotos', 'fotos', true)
on conflict (id) do nothing;

create policy "leitura publica de fotos"
  on storage.objects for select
  using (bucket_id = 'fotos');

create policy "upload de fotos"
  on storage.objects for insert
  with check (bucket_id = 'fotos');

create table if not exists settings (
  id text primary key default 'default',
  meta_faturamento text
);

alter table settings enable row level security;

insert into settings (id, meta_faturamento) values ('default', '')
on conflict (id) do nothing;

alter table ordens add column if not exists orcamento_aprovado boolean default false;

create table if not exists push_subscriptions (
  endpoint text primary key,
  subscription jsonb not null,
  created_at timestamptz default now()
);
alter table push_subscriptions enable row level security;

alter table ordens add column if not exists cpf text;
alter table ordens add column if not exists cnpj text;

-- Conferencia de IMEI/numero de serie na entrada do aparelho
alter table ordens add column if not exists numero_serie text;
alter table ordens add column if not exists imei_conferencia_data timestamptz;
alter table ordens add column if not exists imei_conferido_por text;
alter table ordens add column if not exists imei_resultado text;
alter table ordens add column if not exists imei_documento_apresentado boolean default false;
alter table ordens add column if not exists imei_obs text;
alter table ordens add column if not exists imei_consulta_resultado text;
alter table ordens add column if not exists imei_consulta_fotos jsonb default '[]';

-- Indice para acelerar a busca de IMEI repetido entre OS
create index if not exists ordens_imei_idx on ordens (imei) where imei is not null and imei <> '';

-- Coleta empresarial (B2B): varios aparelhos da mesma empresa cadastrados de uma vez,
-- cada um com sua propria OS, agrupados por lote_id para avaliacao individual depois.
alter table ordens add column if not exists canal text default 'balcao';
alter table ordens add column if not exists lote_id text;

create index if not exists ordens_lote_id_idx on ordens (lote_id) where lote_id is not null;

-- Aparelho com contato com agua/liquido: termo de limpeza na via de entrada
alter table ordens add column if not exists contato_liquido boolean default false;
alter table ordens add column if not exists limpeza_valor text;

-- Termo de entrega (saida) do aparelho
alter table ordens add column if not exists saida_tipo text;
alter table ordens add column if not exists saida_servicos text;
alter table ordens add column if not exists saida_valor_devido text;

-- Fotos dos documentos assinados (termos de entrada/saida)
alter table ordens add column if not exists docs_assinados jsonb default '[]';

-- Termo de formatacao (apaga tudo) com escolha de backup
alter table ordens add column if not exists formatacao boolean default false;
alter table ordens add column if not exists formatacao_backup text;
alter table ordens add column if not exists formatacao_backup_valor text;
alter table ordens add column if not exists formatacao_obs text;
