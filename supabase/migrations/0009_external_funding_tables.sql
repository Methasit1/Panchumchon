-- =====================================================================
-- 0009 — ตารางแหล่งเงิน / หน่วยงานภายนอกที่พิมพ์เอง (many-to-many)
-- รันซ้ำได้ (idempotent) — ปลอดภัยเมื่อรันหลายครั้งบน Supabase
-- รันใน Supabase Dashboard > SQL Editor
-- =====================================================================
-- ใช้โดย
--   services/projects.js  -> setProjectFundingSources()
--                            setProjectExternalAgencies()
--                            setProjectExternalFundingSources()
--   services/public.js    -> แสดงแหล่งเงิน/หน่วยงานภายนอกในหน้าโครงการ
-- =====================================================================

begin;

-- 1) แหล่งเงินหลายรายการ (อ้างอิงข้อมูลพื้นฐาน funding_source) --------------
create table if not exists public.project_funding_source (
  project_id bigint not null
    references public.project (project_id) on delete cascade,
  funding_source_id smallint not null
    references public.funding_source (funding_source_id),
  constraint project_funding_source_pkey primary key (project_id, funding_source_id)
);

-- 2) หน่วยงานภายนอกที่พิมพ์ชื่อเอง -----------------------------------------
create table if not exists public.project_external_agency (
  project_id bigint not null
    references public.project (project_id) on delete cascade,
  agency_name text not null,
  constraint project_external_agency_pkey primary key (project_id, agency_name)
);

-- 3) แหล่งเงินอื่น ๆ ที่พิมพ์ชื่อเอง ---------------------------------------
create table if not exists public.project_external_funding_source (
  project_id bigint not null
    references public.project (project_id) on delete cascade,
  source_name text not null,
  constraint project_external_funding_source_pkey primary key (project_id, source_name)
);

-- 4) RLS + policy ----------------------------------------------------------
alter table public.project_funding_source enable row level security;
alter table public.project_external_agency enable row level security;
alter table public.project_external_funding_source enable row level security;

drop policy if exists public_read on public.project_funding_source;
create policy public_read on public.project_funding_source
  for select to authenticated, anon
  using (exists (
    select 1 from public.project p
    where p.project_id = project_funding_source.project_id
      and p.is_deleted = false
  ));

drop policy if exists admin_all on public.project_funding_source;
create policy admin_all on public.project_funding_source
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists public_read on public.project_external_agency;
create policy public_read on public.project_external_agency
  for select to authenticated, anon
  using (exists (
    select 1 from public.project p
    where p.project_id = project_external_agency.project_id
      and p.is_deleted = false
  ));

drop policy if exists admin_all on public.project_external_agency;
create policy admin_all on public.project_external_agency
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists public_read on public.project_external_funding_source;
create policy public_read on public.project_external_funding_source
  for select to authenticated, anon
  using (exists (
    select 1 from public.project p
    where p.project_id = project_external_funding_source.project_id
      and p.is_deleted = false
  ));

drop policy if exists admin_all on public.project_external_funding_source;
create policy admin_all on public.project_external_funding_source
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- 5) Grants ---------------------------------------------------------------
grant select on table public.project_funding_source to anon;
grant select on table public.project_external_agency to anon;
grant select on table public.project_external_funding_source to anon;

grant all on table public.project_funding_source
  to authenticated, service_role;
grant all on table public.project_external_agency
  to authenticated, service_role;
grant all on table public.project_external_funding_source
  to authenticated, service_role;

commit;

-- ตรวจผล: ต้องได้ 3 ตาราง และ 6 policy
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'project_funding_source',
    'project_external_agency',
    'project_external_funding_source'
  )
order by table_name;

select tablename, policyname
from pg_policies
where schemaname = 'public'
  and tablename in (
    'project_funding_source',
    'project_external_agency',
    'project_external_funding_source'
  )
order by tablename, policyname;
