-- ============================================================
-- Checklist de Caminhões — Brambila
-- MIGRAÇÃO v1 -> v2 (ordem dos itens + tipos de resposta)
--
-- Como usar: abra o SQL Editor do Supabase, cole este arquivo
-- inteiro e clique em Run. É idempotente: pode rodar mais de
-- uma vez sem erro e NÃO apaga nenhum dado existente
-- (motoristas, placas, embarques e checklists ficam intactos).
--
-- O que muda:
--   checklist_items   + response_type (confirmacao/numero/data/
--                       aptidao/foto), expected_quantity,
--                       photo_mode, expiry_alert_days
--   checklist_answers + response_type, expected_quantity,
--                       expiry_alert_days, photo_mode, sort_order,
--                       value_number, value_date, value_text
--                       e status passa a aceitar apto/inapto/
--                       registrado
--   GRANTs que faltaram na v1 (sem eles o login não lia o
--   perfil em projetos novos do Supabase).
-- ============================================================

-- ---------- checklist_items: novos campos ----------
alter table public.checklist_items
  add column if not exists response_type text not null default 'confirmacao';
alter table public.checklist_items
  add column if not exists expected_quantity numeric;
alter table public.checklist_items
  add column if not exists photo_mode text not null default 'opcional';
alter table public.checklist_items
  add column if not exists expiry_alert_days int not null default 30;

-- Restrições de valores válidos (recriadas de forma idempotente)
alter table public.checklist_items
  drop constraint if exists checklist_items_response_type_check;
alter table public.checklist_items
  add constraint checklist_items_response_type_check
  check (response_type in ('confirmacao','numero','data','aptidao','foto'));

alter table public.checklist_items
  drop constraint if exists checklist_items_photo_mode_check;
alter table public.checklist_items
  add constraint checklist_items_photo_mode_check
  check (photo_mode in ('sem_foto','opcional','obrigatoria','obrigatoria_problema'));

-- Migra o comportamento antigo: quem tinha foto obrigatória em
-- problema continua igual; os demais ficam com foto opcional.
update public.checklist_items
set photo_mode = 'obrigatoria_problema'
where photo_required_on_problem = true
  and photo_mode = 'opcional';

-- ---------- checklist_answers: novos campos ----------
-- Guardamos também uma "foto" da configuração do item no momento
-- do envio (tipo, ideal, prazo de alerta, ordem), para o
-- histórico e a análise continuarem corretos mesmo se o ADM
-- editar o item depois.
alter table public.checklist_answers
  add column if not exists response_type text not null default 'confirmacao';
alter table public.checklist_answers
  add column if not exists expected_quantity numeric;
alter table public.checklist_answers
  add column if not exists expiry_alert_days int;
alter table public.checklist_answers
  add column if not exists photo_mode text;
alter table public.checklist_answers
  add column if not exists sort_order int not null default 0;
alter table public.checklist_answers
  add column if not exists value_number numeric;
alter table public.checklist_answers
  add column if not exists value_date date;
alter table public.checklist_answers
  add column if not exists value_text text;

alter table public.checklist_answers
  drop constraint if exists checklist_answers_response_type_check;
alter table public.checklist_answers
  add constraint checklist_answers_response_type_check
  check (response_type in ('confirmacao','numero','data','aptidao','foto'));

-- Status: além dos da v1, apto/inapto (aptidão) e registrado
-- (quantidade, data e só-foto).
alter table public.checklist_answers
  drop constraint if exists checklist_answers_status_check;
alter table public.checklist_answers
  add constraint checklist_answers_status_check
  check (status in ('ok','avaria','faltando','na','apto','inapto','registrado'));

create index if not exists answers_checklist_order_idx
  on public.checklist_answers(checklist_id, sort_order);

-- ---------- GRANTs (faltaram na v1) ----------
-- Sem estes grants, projetos novos do Supabase não expõem as
-- tabelas para a API e o app não consegue ler nem o perfil do
-- usuário logado. Quem protege os dados continuam sendo as
-- políticas RLS já criadas na v1.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete
  on all tables in schema public to authenticated, service_role;
grant usage, select
  on all sequences in schema public to authenticated, service_role;

-- E para tabelas criadas no futuro neste schema:
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated, service_role;
alter default privileges in schema public
  grant usage, select on sequences to authenticated, service_role;

-- Conferência rápida (aparece no resultado do Run):
select response_type, count(*) as itens
from public.checklist_items
where active = true
group by response_type
order by response_type;
