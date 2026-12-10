-- =====================================================================
-- Supabase Migration — ผูกโครงการเก่ากับช่วงปีแผน (plan_period_id)
-- เป้าหมาย: ให้โครงการแต่ละตัวอยู่ช่วงปีแผน "ช่วงเดียว" ชัดเจน
--           ทำให้ตัวเลข "X โครงการ" ของช่วงปีที่ทับซ้อนกันไม่นับซ้ำ
-- วิธีใช้: รันไฟล์นี้ใน Supabase SQL Editor (ครั้งเดียว)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) เพิ่มคอลัมน์ plan_period_id และ FK ถ้ายังไม่มี
-- ---------------------------------------------------------------------
alter table public.project
  add column if not exists plan_period_id integer;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'project_plan_period_id_fkey'
      and conrelid = 'public.project'::regclass
  ) then
    alter table public.project
      add constraint project_plan_period_id_fkey
      foreign key (plan_period_id)
      references public.plan_period (plan_period_id);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1) สำรองค่าเดิมก่อนแก้ (ลบตารางนี้ได้ภายหลังเมื่อตรวจผลแล้ว)
-- ---------------------------------------------------------------------
create table if not exists public.project_plan_period_backup_20261210 as
select project_id, plan_period_id
from public.project;

-- ---------------------------------------------------------------------
-- 2) เติม plan_period_id เมื่อปีเริ่ม/สิ้นสุดของโครงการตรงกับช่วงปีแผนพอดี
--    เช่น โครงการ 2566–2570 → ช่วงปีแผน 2566–2570
-- ---------------------------------------------------------------------
update public.project p
set plan_period_id = pp.plan_period_id
from public.plan_period pp
where p.plan_period_id is null
  and p.plan_year = pp.plan_start_year
  and coalesce(p.plan_end_year, p.plan_year) = pp.plan_end_year;

-- ---------------------------------------------------------------------
-- 3) เติมให้โครงการที่ยังไม่ผูก แต่มีช่วงปีแผนครอบคลุมทั้งช่วงอยู่ "เพียงช่วงเดียว"
--    (ถ้าครอบคลุมหลายช่วง จะไม่เติม เพื่อไม่เดาผิด)
-- ---------------------------------------------------------------------
update public.project p
set plan_period_id = matched.plan_period_id
from (
  select p2.project_id, min(pp.plan_period_id) as plan_period_id
  from public.project p2
  join public.plan_period pp
    on pp.plan_start_year <= p2.plan_year
   and pp.plan_end_year >= coalesce(p2.plan_end_year, p2.plan_year)
  where p2.plan_period_id is null
    and p2.is_deleted = false
  group by p2.project_id
  having count(*) = 1
) matched
where p.project_id = matched.project_id;

-- ---------------------------------------------------------------------
-- 4) ตรวจผล: จำนวนโครงการต่อช่วงปีแผน
--    blocking_projects = โครงการที่ยังบล็อกการลบ (ร่าง/รอดำเนินการ/กำลังดำเนินการ)
-- ---------------------------------------------------------------------
select
  pp.plan_period_id,
  pp.plan_start_year,
  pp.plan_end_year,
  count(p.project_id) filter (
    where p.progress_status in ('DRAFT', 'PENDING_APPROVAL', 'IN_PROGRESS')
  ) as blocking_projects,
  count(p.project_id) as all_projects
from public.plan_period pp
left join public.project p
  on p.plan_period_id = pp.plan_period_id
 and p.is_deleted = false
group by pp.plan_period_id, pp.plan_start_year, pp.plan_end_year
order by pp.plan_start_year desc;

-- ---------------------------------------------------------------------
-- 5) ตรวจผล: โครงการที่ยังไม่ผูกช่วงปีแผน (ถ้ามี ให้ตรวจว่าเป็นของช่วงไหน)
-- ---------------------------------------------------------------------
select project_id, project_name, plan_year, plan_end_year, progress_status
from public.project
where plan_period_id is null
  and is_deleted = false
order by plan_year, project_id;
