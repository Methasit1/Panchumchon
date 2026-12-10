-- =====================================================================
-- เพิ่มระบบลำดับความสำคัญ (Ranking) ของการ์ดโครงการ
-- รันซ้ำได้ (idempotent) — ปลอดภัยเมื่อรันหลายครั้งบน Supabase
-- รันใน Supabase Dashboard > SQL Editor
-- =====================================================================
-- กติกา: แต่ละหมู่บ้านมีลำดับของตัวเอง (หมู่ 1 → 1,2,3… / หมู่ 2 → 1,2,3…)
--        ใช้ (หมู่บ้าน + ปีที่เริ่มแผน) เป็นขอบเขตการกันเลขซ้ำ
--        โครงการที่ยังไม่ระบุลำดับ = null → แสดง "-" และไปท้ายลิสต์
-- =====================================================================

begin;

-- 1) คอลัมน์ ranking
alter table public.project
  add column if not exists ranking int;

-- 2) ทำความสะอาดค่าที่อยู่นอกช่วง (เผื่อข้อมูลจากเวอร์ชันก่อน)
update public.project
set ranking = null
where ranking is not null
  and (ranking < 1 or ranking > 99);

-- 3) แก้เลขซ้ำเดิม (ถ้ามี) ก่อนสร้าง unique index
--    เก็บลำดับให้โครงการที่สร้างก่อน ที่เหลือตั้งเป็น null เพื่อไม่ให้ script ล้ม
with duplicates as (
  select
    project_id,
    row_number() over (
      partition by village_id, plan_year, ranking
      order by created_at nulls last, project_id
    ) as rn
  from public.project
  where ranking is not null
    and is_deleted = false
)
update public.project p
set ranking = null
from duplicates d
where p.project_id = d.project_id
  and d.rn > 1;

-- 4) ตรวจช่วงค่า 1–99 (เพิ่ม constraint เฉพาะเมื่อยังไม่มี)
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'project_ranking_range_check'
      and conrelid = 'public.project'::regclass
  ) then
    alter table public.project
      add constraint project_ranking_range_check
      check (ranking is null or (ranking >= 1 and ranking <= 99));
  end if;
end $$;

-- 5) ห้ามลำดับซ้ำภายในหมู่บ้าน + ปีที่เริ่มแผนเดียวกัน
--    ใช้ plan_year ซึ่งมีค่าเสมอ และข้ามโครงการที่ถูกลบแล้ว
create unique index if not exists project_ranking_village_unique
  on public.project (village_id, plan_year, ranking)
  where ranking is not null and is_deleted = false;

-- 6) index ช่วยเรียง/กรองตามลำดับในหมู่บ้าน
create index if not exists project_ranking_lookup_idx
  on public.project (village_id, ranking);

commit;

-- =====================================================================
-- ตรวจผลหลังรัน
-- =====================================================================
select
  column_name,
  data_type,
  is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'project'
  and column_name = 'ranking';

select
  village_id,
  plan_year,
  ranking,
  count(*) as duplicate_count
from public.project
where ranking is not null
  and is_deleted = false
group by village_id, plan_year, ranking
having count(*) > 1;
