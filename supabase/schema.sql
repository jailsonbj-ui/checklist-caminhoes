-- ============================================================
-- Checklist de Caminhões — Brambila (v6)
-- Rode este arquivo inteiro no SQL Editor do Supabase.
-- Cria tabelas, RLS, bucket de fotos e seed de itens padrão.
-- Já tem a v1 rodando? NÃO rode este arquivo: use
-- supabase/migration-v2.sql, que atualiza sem perder dados.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- Tabelas ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','driver')),
  name text not null,
  username text unique not null,
  driver_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.drivers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  username text unique not null,
  email text unique not null,
  phone text,
  active boolean not null default true,
  auth_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.profiles
  drop constraint if exists profiles_driver_id_fkey;
alter table public.profiles
  add constraint profiles_driver_id_fkey
  foreign key (driver_id) references public.drivers(id) on delete set null;

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  plate text unique not null,
  model text,
  vehicle_type text not null default 'cavalo+carreta',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.drivers(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists assignments_driver_active_idx on public.assignments(driver_id, active);
create index if not exists assignments_vehicle_active_idx on public.assignments(vehicle_id, active);

create table if not exists public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Geral',
  critical boolean not null default false,
  types text[] not null default array['entrada','rotina','saida'],
  -- v2: como o motorista responde a este item
  response_type text not null default 'confirmacao'
    check (response_type in ('confirmacao','numero','data','aptidao','foto')),
  expected_quantity numeric,               -- quantidade ideal (tipo numero)
  photo_mode text not null default 'opcional'
    check (photo_mode in ('sem_foto','opcional','obrigatoria','obrigatoria_problema')),
  expiry_alert_days int not null default 30, -- alerta de vencimento (tipo data)
  photo_required_on_problem boolean not null default false, -- legado v1, mantido em sincronia
  active boolean not null default true,
  sort_order int not null default 0,       -- ordem que o motorista segue
  created_at timestamptz not null default now()
);

create table if not exists public.checklists (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid references public.assignments(id) on delete set null,
  driver_id uuid not null references public.drivers(id) on delete cascade,
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  type text not null check (type in ('entrada','rotina','saida')),
  km numeric,
  fuel_level text,
  notes text,
  alert_level text check (alert_level in ('critico','atencao','ok')),
  analysis jsonb,
  compared_checklist_id uuid references public.checklists(id) on delete set null,
  admin_seen_at timestamptz, -- v6: quando o ADM leu o alerta de divergência
  created_at timestamptz not null default now()
);
create index if not exists checklists_vehicle_created_idx on public.checklists(vehicle_id, created_at desc);
create index if not exists checklists_driver_created_idx on public.checklists(driver_id, created_at desc);
create index if not exists checklists_admin_unread_idx on public.checklists(created_at desc) where admin_seen_at is null;

create table if not exists public.checklist_answers (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.checklists(id) on delete cascade,
  item_id uuid references public.checklist_items(id) on delete set null,
  item_name text not null,
  category text,
  critical boolean not null default false,
  -- status: ok/avaria/faltando/na (confirmação), apto/inapto
  -- (aptidão), registrado (quantidade, data e só-foto)
  status text not null check (status in ('ok','avaria','faltando','na','apto','inapto','registrado')),
  -- v2: configuração do item no momento do envio + valor respondido
  response_type text not null default 'confirmacao'
    check (response_type in ('confirmacao','numero','data','aptidao','foto')),
  expected_quantity numeric,
  expiry_alert_days int,
  photo_mode text,
  sort_order int not null default 0,
  value_number numeric,
  value_date date,
  value_text text,
  note text,
  photo_path text,
  created_at timestamptz not null default now()
);
create index if not exists answers_checklist_idx on public.checklist_answers(checklist_id);
create index if not exists answers_checklist_order_idx on public.checklist_answers(checklist_id, sort_order);

-- ---------- Helpers de perfil ----------
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.my_driver_id()
returns uuid language sql stable security definer set search_path = public as $$
  select driver_id from public.profiles where id = auth.uid();
$$;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.drivers enable row level security;
alter table public.vehicles enable row level security;
alter table public.assignments enable row level security;
alter table public.checklist_items enable row level security;
alter table public.checklists enable row level security;
alter table public.checklist_answers enable row level security;

-- profiles: cada um vê o próprio; ADM vê/gerencia todos
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_admin());
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_all on public.profiles for all
  using (public.is_admin()) with check (public.is_admin());

-- drivers: ADM tudo; motorista vê o próprio cadastro
drop policy if exists drivers_admin_all on public.drivers;
create policy drivers_admin_all on public.drivers for all
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists drivers_self_select on public.drivers;
create policy drivers_self_select on public.drivers for select
  using (id = public.my_driver_id());

-- vehicles: ADM tudo; motorista lê (para ver seu caminhão)
drop policy if exists vehicles_admin_all on public.vehicles;
create policy vehicles_admin_all on public.vehicles for all
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists vehicles_driver_select on public.vehicles;
create policy vehicles_driver_select on public.vehicles for select
  using (auth.uid() is not null);

-- assignments: ADM tudo; motorista lê os próprios
drop policy if exists assignments_admin_all on public.assignments;
create policy assignments_admin_all on public.assignments for all
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists assignments_self_select on public.assignments;
create policy assignments_self_select on public.assignments for select
  using (driver_id = public.my_driver_id());

-- checklist_items: ADM tudo; motorista lê itens ativos
drop policy if exists items_admin_all on public.checklist_items;
create policy items_admin_all on public.checklist_items for all
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists items_driver_select on public.checklist_items;
create policy items_driver_select on public.checklist_items for select
  using (auth.uid() is not null and active = true);

-- checklists: ADM tudo; motorista insere/lê os próprios e lê os da placa embarcada
-- (precisa do anterior da placa para a comparação)
drop policy if exists checklists_admin_all on public.checklists;
create policy checklists_admin_all on public.checklists for all
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists checklists_self_insert on public.checklists;
create policy checklists_self_insert on public.checklists for insert
  with check (driver_id = public.my_driver_id());
drop policy if exists checklists_self_update on public.checklists;
create policy checklists_self_update on public.checklists for update
  using (driver_id = public.my_driver_id())
  with check (driver_id = public.my_driver_id());
drop policy if exists checklists_select on public.checklists;
create policy checklists_select on public.checklists for select
  using (
    driver_id = public.my_driver_id()
    or vehicle_id in (
      select vehicle_id from public.assignments
      where driver_id = public.my_driver_id() and active = true
    )
  );

-- answers: ADM tudo; motorista insere/lê respostas dos checklists que pode ver
drop policy if exists answers_admin_all on public.checklist_answers;
create policy answers_admin_all on public.checklist_answers for all
  using (public.is_admin()) with check (public.is_admin());
drop policy if exists answers_self_insert on public.checklist_answers;
create policy answers_self_insert on public.checklist_answers for insert
  with check (exists (
    select 1 from public.checklists c
    where c.id = checklist_id and c.driver_id = public.my_driver_id()
  ));
drop policy if exists answers_select on public.checklist_answers;
create policy answers_select on public.checklist_answers for select
  using (exists (
    select 1 from public.checklists c where c.id = checklist_id
  ));
-- v3: sem esta policy, o UPDATE do photo_path afetava 0 linhas em
-- silêncio (RLS) e o relatório mostrava "Sem foto".
drop policy if exists answers_self_update on public.checklist_answers;
create policy answers_self_update on public.checklist_answers for update
  using (exists (
    select 1 from public.checklists c
    where c.id = checklist_id and c.driver_id = public.my_driver_id()
  ))
  with check (exists (
    select 1 from public.checklists c
    where c.id = checklist_id and c.driver_id = public.my_driver_id()
  ));

-- ---------- Storage: fotos ----------
insert into storage.buckets (id, name, public)
values ('checklist-photos', 'checklist-photos', false)
on conflict (id) do nothing;

drop policy if exists photos_insert on storage.objects;
create policy photos_insert on storage.objects for insert
  with check (bucket_id = 'checklist-photos' and auth.uid() is not null);
drop policy if exists photos_select on storage.objects;
create policy photos_select on storage.objects for select
  using (bucket_id = 'checklist-photos' and auth.uid() is not null);
drop policy if exists photos_update on storage.objects;
create policy photos_update on storage.objects for update
  using (bucket_id = 'checklist-photos' and auth.uid() is not null)
  with check (bucket_id = 'checklist-photos' and auth.uid() is not null);
drop policy if exists photos_delete on storage.objects;
create policy photos_delete on storage.objects for delete
  using (bucket_id = 'checklist-photos' and public.is_admin());

-- ---------- GRANTs ----------
-- Sem estes grants, projetos novos do Supabase não expõem as
-- tabelas para a API e o app não consegue ler nem o perfil do
-- usuário logado. Quem protege os dados são as políticas RLS.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete
  on all tables in schema public to authenticated, service_role;
grant usage, select
  on all sequences in schema public to authenticated, service_role;
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;

-- ---------- Seed: 31 itens padrão cavalo+carreta ----------
-- Todos nascem como "confirmação"; o ADM muda o tipo de cada um
-- na tela de Itens (quantidade, data, aptidão ou só foto).
insert into public.checklist_items (name, category, critical, types, photo_required_on_problem, sort_order)
select * from (values
  ('Documento do veículo (CRLV)','Documentos',true,array['entrada','saida'],false,1),
  ('Documento da carreta','Documentos',true,array['entrada','saida'],false,2),
  ('Cartão / tacógrafo e disco ou fita','Documentos',true,array['entrada','rotina','saida'],false,3),
  ('Extintor de incêndio (validade e lacre)','Segurança',true,array['entrada','rotina','saida'],true,4),
  ('Triângulo de sinalização','Segurança',true,array['entrada','saida'],false,5),
  ('Macaco e chave de roda','Ferramentas',true,array['entrada','saida'],false,6),
  ('Estepe cavalo (calibragem e estado)','Pneus',true,array['entrada','rotina','saida'],true,7),
  ('Estepe carreta (calibragem e estado)','Pneus',true,array['entrada','rotina','saida'],true,8),
  ('Pneus dianteiros (sulco e avarias)','Pneus',true,array['entrada','rotina','saida'],true,9),
  ('Pneus tração (sulco e avarias)','Pneus',true,array['entrada','rotina','saida'],true,10),
  ('Pneus carreta (sulco e avarias)','Pneus',true,array['entrada','rotina','saida'],true,11),
  ('Faróis, lanternas e setas','Elétrica',true,array['entrada','rotina','saida'],false,12),
  ('Luzes da carreta e chicote elétrico','Elétrica',true,array['entrada','rotina','saida'],false,13),
  ('Freios e mangueiras de ar','Mecânica',true,array['entrada','rotina','saida'],true,14),
  ('Quinta roda e pino rei (trava e graxa)','Mecânica',true,array['entrada','rotina','saida'],true,15),
  ('Pés de apoio da carreta (manivela)','Mecânica',false,array['entrada','saida'],false,16),
  ('Para-lamas e para-choques','Carroceria',false,array['entrada','saida'],true,17),
  ('Lataria e pintura (amassados/riscos)','Carroceria',false,array['entrada','saida'],true,18),
  ('Para-brisa e vidros','Cabine',false,array['entrada','saida'],true,19),
  ('Retrovisores','Cabine',true,array['entrada','rotina','saida'],false,20),
  ('Cinto de segurança','Segurança',true,array['entrada','rotina','saida'],false,21),
  ('Buzina','Elétrica',false,array['entrada','rotina','saida'],false,22),
  ('Limpador de para-brisa e água','Cabine',false,array['entrada','rotina','saida'],false,23),
  ('Nível de óleo do motor','Mecânica',true,array['entrada','rotina','saida'],false,24),
  ('Nível de água / arrefecimento','Mecânica',true,array['entrada','rotina','saida'],false,25),
  ('Vazamentos (óleo, ar, combustível)','Mecânica',true,array['entrada','rotina','saida'],true,26),
  ('Cintas, catracas e lonas','Acessórios',false,array['entrada','saida'],false,27),
  ('Caixa de ferramentas e itens avulsos','Ferramentas',false,array['entrada','saida'],false,28),
  ('Placas legíveis e lacres','Documentos',true,array['entrada','saida'],true,29),
  ('Limpeza interna da cabine','Cabine',false,array['entrada','saida'],true,30),
  ('Chave reserva','Acessórios',false,array['entrada','saida'],false,31)
) as v(name, category, critical, types, photo_required_on_problem, sort_order)
where not exists (select 1 from public.checklist_items);

-- Itens do seed marcados com foto obrigatória em problema:
update public.checklist_items
set photo_mode = 'obrigatoria_problema'
where photo_required_on_problem = true
  and photo_mode = 'opcional';
