-- ============================================================
-- Checklist de Caminhões — Brambila
-- MIGRAÇÃO v2 -> v3 (correção das fotos no relatório)
--
-- Como usar: abra o SQL Editor do Supabase, cole este arquivo
-- inteiro e clique em Run. É idempotente: pode rodar mais de
-- uma vez sem erro e NÃO apaga nenhum dado existente.
--
-- O bug: o app salvava o checklist, subia a foto para o
-- Storage e depois fazia UPDATE em checklist_answers para
-- gravar o photo_path. Mas checklist_answers não tinha policy
-- de UPDATE para o motorista — o UPDATE afetava 0 linhas em
-- silêncio (RLS), photo_path ficava null e o relatório mostrava
-- "Sem foto", mesmo com a foto já no Storage.
--
-- O que esta migração faz:
--   1. Cria a policy answers_self_update (motorista atualiza
--      respostas dos próprios checklists).
--   2. Recupera as fotos já enviadas: religa ao item as fotos
--      que estão no Storage mas ficaram sem photo_path.
--   3. Reforça policies de Storage (insert/select) e GRANTs.
-- (O app v3 também passou a gravar o photo_path já no insert,
--  sem depender de UPDATE — esta policy é a rede de segurança.)
-- ============================================================

-- ---------- 1. Policy de UPDATE para o motorista ----------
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

-- ---------- 2. Recuperar fotos órfãs já no Storage ----------
-- Caminho gravado pelo app: <checklist_id>/<item_id>-<timestamp>.jpg
-- Religa a foto mais recente de cada item às respostas sem photo_path.
with fotos as (
  select distinct on (split_part(o.name, '/', 1),
                      regexp_replace(split_part(o.name, '/', 2), '-[0-9]+\.jpg$', ''))
    split_part(o.name, '/', 1) as checklist_txt,
    regexp_replace(split_part(o.name, '/', 2), '-[0-9]+\.jpg$', '') as item_txt,
    o.name as path
  from storage.objects o
  where o.bucket_id = 'checklist-photos'
    and o.name like '%/%'
  order by split_part(o.name, '/', 1),
           regexp_replace(split_part(o.name, '/', 2), '-[0-9]+\.jpg$', ''),
           o.created_at desc
)
update public.checklist_answers a
set photo_path = f.path
from fotos f
where a.photo_path is null
  and a.checklist_id::text = f.checklist_txt
  and a.item_id::text = f.item_txt;

-- ---------- 3. Storage + GRANTs (reforço idempotente) ----------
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

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public
  to authenticated, service_role;
grant usage, select on all sequences in schema public
  to authenticated, service_role;

-- Conferência rápida (aparece no resultado do Run):
select count(*) filter (where photo_path is not null) as respostas_com_foto,
       count(*) as respostas_total
from public.checklist_answers;
