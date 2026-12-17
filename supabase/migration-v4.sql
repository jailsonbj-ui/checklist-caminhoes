-- ============================================================
-- Atualização v6: alertas de divergência para o ADM.
-- Rode no SQL Editor do Supabase (pode rodar de novo sem erro).
-- Não apaga nada: só adiciona a coluna de leitura dos alertas.
-- Checklists que já existem nascem marcados como lidos, para o
-- contador começar do zero e só contar divergências novas.
-- ============================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'checklists'
      and column_name = 'admin_seen_at'
  ) then
    alter table public.checklists add column admin_seen_at timestamptz;
    update public.checklists set admin_seen_at = now() where admin_seen_at is null;
  end if;
end $$;

create index if not exists checklists_admin_unread_idx
  on public.checklists (created_at desc)
  where admin_seen_at is null;

-- Conferência rápida (aparece no resultado do Run):
select count(*) as alertas_nao_lidos
from public.checklists
where admin_seen_at is null
  and alert_level in ('critico', 'atencao');
