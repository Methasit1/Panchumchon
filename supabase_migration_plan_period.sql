-- =====================================================================
-- Supabase Migration v3 — ช่วงปีแผน (plan_period)
-- รันหลัง supabase_migration_v2.sql ใน Supabase SQL Editor
-- วัตถุประสงค์: ให้เจ้าหน้าที่เพิ่มรอบแผนใหม่ / ตั้งแผนปัจจุบันได้จากหน้าเว็บ
--              โดยไม่ hardcode ปีไว้ในโค้ด
-- =====================================================================

create table if not exists public.plan_period (
  plan_period_id  smallint generated always as identity primary key,
  plan_start_year int         not null,
  plan_end_year   int         not null,
  is_active       boolean     not null default false,
  created_at      timestamptz not null default now(),
  constraint plan_period_year_range
    check (
      plan_start_year between 2400 and 2700
      and plan_end_year between 2400 and 2700
      and plan_end_year >= plan_start_year
    )
);

-- มีแผนปัจจุบันได้เพียง 1 แผน
create unique index if not exists plan_period_one_active
  on public.plan_period ((is_active)) where is_active;

-- กันเพิ่มช่วงปีซ้ำ
create unique index if not exists plan_period_year_unique
  on public.plan_period (plan_start_year, plan_end_year);

alter table public.plan_period enable row level security;

grant select on public.plan_period to anon, authenticated;
grant insert, update, delete on public.plan_period to authenticated;

drop policy if exists admin_all_plan_period on public.plan_period;
create policy admin_all_plan_period on public.plan_period for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists public_read_plan_period on public.plan_period;
create policy public_read_plan_period on public.plan_period for select to anon, authenticated
  using (true);

-- Seed: สรุปช่วงปีแผนจากโครงการที่มีอยู่จริง (ไม่ฝังปี 2566–2570 ไว้ในโค้ด)
do $$
declare
  min_year int;
  max_year int;
begin
  select min(plan_year), max(plan_year)
    into min_year, max_year
    from public.project
   where plan_year is not null;

  if min_year is not null
     and not exists (select 1 from public.plan_period) then
    insert into public.plan_period (plan_start_year, plan_end_year, is_active)
    values (min_year, max_year, true);
  end if;
end $$;
