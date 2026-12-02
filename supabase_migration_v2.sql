-- =====================================================================
-- Supabase Migration v2 — ระบบแผนชุมชน
-- เพิ่ม: agency_type, agency_role, plan_end_year, strategy_id, strategy,
--        project_budget_year (แบบ B: ไม่สร้าง fiscal_year master)
-- รันหลัง supabase_tables.sql + supabase_policies.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) ตาราง strategy (เหมือน infra_type / agency / funding_source)
-- ---------------------------------------------------------------------
create table if not exists strategy (
  strategy_id   smallint generated always as identity primary key,
  strategy_name text not null unique,
  is_active     boolean not null default true
);

-- ---------------------------------------------------------------------
-- 2) agency + agency_type
-- ---------------------------------------------------------------------
alter table agency add column if not exists agency_type text not null default 'EXTERNAL'
  check (agency_type in ('OPTH','EXTERNAL'));

update agency set agency_type = 'OPTH'
where agency_name ilike '%อบต.%'
   or agency_name ilike '%องค์การบริหารส่วนตำบล%'
   or agency_name ilike '%เทศบาล%';

-- ---------------------------------------------------------------------
-- 3) project_agency + agency_role
-- ---------------------------------------------------------------------
alter table project_agency add column if not exists agency_role text not null default 'SECONDARY'
  check (agency_role in ('MAIN','SECONDARY'));

update project_agency pa
set agency_role = case
  when pa.agency_id = (select min(pa2.agency_id) from project_agency pa2 where pa2.project_id = pa.project_id)
  then 'MAIN' else 'SECONDARY' end;

create unique index if not exists project_agency_one_main
  on project_agency (project_id) where agency_role = 'MAIN';

-- ---------------------------------------------------------------------
-- 4) project + plan_end_year + strategy_id
-- ---------------------------------------------------------------------
alter table project add column if not exists plan_end_year int;
alter table project add column if not exists strategy_id smallint references strategy(strategy_id);

update project set plan_end_year = plan_year where plan_end_year is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'project_plan_end_year_check') then
    alter table project add constraint project_plan_end_year_check
      check (plan_end_year is null or plan_end_year >= plan_year);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 5) project_budget_year (ไม่มี amount? มี amount optional)
-- ---------------------------------------------------------------------
create table if not exists project_budget_year (
  project_id   bigint not null references project(project_id) on delete cascade,
  fiscal_year  int    not null,
  amount       numeric(14,2) check (amount >= 0),
  primary key (project_id, fiscal_year),
  check (fiscal_year between 2400 and 2700)
);
create index if not exists project_budget_year_fiscal_year_idx
  on project_budget_year (fiscal_year);

insert into project_budget_year (project_id, fiscal_year)
select project_id, fiscal_year
from project_location_budget
where fiscal_year is not null
on conflict (project_id, fiscal_year) do nothing;

-- ---------------------------------------------------------------------
-- 6) RLS + GRANT
-- ---------------------------------------------------------------------
alter table strategy enable row level security;
alter table project_budget_year enable row level security;

grant select, insert, update, delete on public.strategy, public.project_budget_year to authenticated;
grant select on public.strategy to anon;

drop policy if exists admin_all_strategy on public.strategy;
create policy admin_all_strategy on public.strategy for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists admin_all_budget_year on public.project_budget_year;
create policy admin_all_budget_year on public.project_budget_year for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists public_read on public.strategy;
create policy public_read on public.strategy for select to anon, authenticated using (is_active = true);

-- หมายเหตุ: เดิมมี revoke delete on strategy ที่ทำให้แอดมินลบไม่ได้
-- ถ้า DB เคยรัน migration นี้แล้ว ให้รัน supabase_migration_strategy_delete.sql เพิ่ม

-- ---------------------------------------------------------------------
-- 7) Seed master data
-- ---------------------------------------------------------------------
insert into strategy (strategy_name) values
  ('พัฒนาสาธารณสุขและการกีฬา'),
  ('พัฒนาเศรษฐกิจและการท่องเที่ยว'),
  ('พัฒนาโครงสร้างพื้นฐาน'),
  ('พัฒนาสังคม การศึกษา ศาสนาและวัฒนธรรม'),
  ('พัฒนาทรัพยากรธรรมชาติและสิ่งแวดล้อม'),
  ('พัฒนาการเมืองการบริหาร')
on conflict (strategy_name) do nothing;

insert into funding_source (source_name) values
  ('งบประมาณรายจ่ายประจำปี'),
  ('เงินสะสม')
on conflict (source_name) do nothing;

insert into agency (agency_name, agency_type) values
  ('กองช่าง','OPTH'),
  ('สำนักปลัด','OPTH'),
  ('งานการศึกษา สำนักปลัด','OPTH'),
  ('งานพัฒนาชุมชน','OPTH'),
  ('งานป้องกันและบรรเทาสาธารณภัย สำนักปลัด','OPTH'),
  ('กองสาธารณสุขและสิ่งแวดล้อม','OPTH'),
  ('งานวิเคราะห์นโยบายและแผน สำนักปลัด','OPTH'),
  ('สำนักงบประมาณ','EXTERNAL'),
  ('อบจ.พะเยา','EXTERNAL')
on conflict (agency_name) do nothing;

-- storage bucket
insert into storage.buckets (id, name, public)
values ('project-docs', 'project-docs', false)
on conflict (id) do nothing;