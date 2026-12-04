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


-- ===== Atualização: segurança e pagamentos (passo 1) =====
-- HELFONE OS — PASSO 1 (rode ANTES de subir o código novo no GitHub)
-- Supabase > SQL Editor > New query > cole tudo > Run.
-- É seguro rodar mais de uma vez.

-- 1) Controle de tentativas de login (bloqueia quem fica chutando a senha)
create table if not exists login_tentativas (
  ip text primary key,
  tentativas int not null default 0,
  janela_inicio timestamptz not null default now()
);
alter table login_tentativas enable row level security;

-- 2) Pagamentos (sinal, pagamento parcial, estorno e o pagamento da retirada)
create table if not exists pagamentos (
  id uuid primary key default gen_random_uuid(),
  ordem_id uuid not null references ordens(id) on delete cascade,
  valor numeric(12,2) not null,
  forma text default '',
  pago_em timestamptz not null default now(),
  tipo text not null default 'pagamento' check (tipo in ('pagamento', 'sinal', 'estorno')),
  principal boolean not null default false,
  obs text default '',
  created_at timestamptz default now()
);
create unique index if not exists pagamentos_principal_unico on pagamentos (ordem_id) where principal;
create index if not exists pagamentos_pago_em_idx on pagamentos (pago_em);
alter table pagamentos enable row level security;

-- Converte "1.200,50", "150,00", "150" em número (texto estranho vira 0)
create or replace function helfone_parse_money(t text) returns numeric as $$
declare
  limpo text;
begin
  limpo := regexp_replace(coalesce(t, ''), '[^0-9,.-]', '', 'g');
  if limpo like '%,%' then
    limpo := replace(replace(limpo, '.', ''), ',', '.');
  end if;
  return coalesce(nullif(limpo, '')::numeric, 0);
exception when others then
  return 0;
end;
$$ language plpgsql immutable;

-- Traz para a nova tabela todas as OS que já foram pagas
insert into pagamentos (ordem_id, valor, forma, pago_em, tipo, principal)
select o.id, helfone_parse_money(o.valor_pago), coalesce(o.forma_pagamento, ''), o.data_pagamento, 'pagamento', true
from ordens o
where o.data_pagamento is not null
  and helfone_parse_money(o.valor_pago) > 0
  and not exists (select 1 from pagamentos p where p.ordem_id = o.id and p.principal);


-- ===== (passo 2: só depois do deploy) =====
-- HELFONE OS — PASSO 2 (rode SÓ DEPOIS que o código novo estiver no ar e você tiver testado)
-- Fecha o acesso direto ao banco e deixa as fotos privadas.
-- Depois disso, as fotos só abrem dentro do sistema, para quem está logado.

-- Ninguém de fora consegue ler/gravar ordens direto pelo Supabase
drop policy if exists "permite tudo por enquanto" on ordens;

-- Bucket de fotos privado
update storage.buckets set public = false where id = 'fotos';
drop policy if exists "leitura publica de fotos" on storage.objects;
drop policy if exists "upload de fotos" on storage.objects;

