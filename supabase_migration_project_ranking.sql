-- =====================================================================
-- Supabase Migration — เพิ่มลำดับความสำคัญ (Ranking) ให้โครงการ
-- เป้าหมาย: กรอกเลขลำดับ 1, 2, 3, … ของโครงการภายในแต่ละหมู่บ้าน
--           ใช้เรียงการ์ด/ตารางโครงการตามลำดับความสำคัญ
-- วิธีใช้: รันไฟล์นี้ใน Supabase SQL Editor (ครั้งเดียว)
-- =====================================================================

-- 1) เพิ่มคอลัมน์ ranking (ว่างได้ = ยังไม่ระบุลำดับ)
alter table public.project
  add column if not exists ranking integer;

comment on column public.project.ranking is
  'ลำดับความสำคัญของโครงการภายในหมู่บ้าน (1, 2, 3, …); null = ยังไม่ระบุ';

-- 2) ตรวจค่าที่อนุญาต: ว่างได้ หรือเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'project_ranking_check'
      and conrelid = 'public.project'::regclass
  ) then
    alter table public.project
      add constraint project_ranking_check
      check (ranking is null or ranking >= 1);
  end if;
end $$;

-- 3) index ช่วยเรียง/กรองตามหมู่บ้าน + ลำดับ
create index if not exists project_village_ranking_idx
  on public.project (village_id, ranking)
  where is_deleted = false;

-- 4) ตรวจผลหลังรัน
select project_id, project_name, village_id, ranking
from public.project
where is_deleted = false
order by village_id, ranking nulls last, project_id
limit 50;
