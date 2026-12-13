-- =====================================================================
-- จำกัดลำดับโครงการ (Ranking) ให้อยู่ระหว่าง 1–10
-- ต่อจาก 0007 (เดิมอนุญาต 1–99)
-- รันซ้ำได้ (idempotent) — ปลอดภัยเมื่อรันหลายครั้งบน Supabase
-- รันใน Supabase Dashboard > SQL Editor
-- =====================================================================
-- กติกา: แต่ละหมู่บ้านมีลำดับของตัวเอง (หมู่ 1 → 1,2,3… / หมู่ 2 → 1,2,3…)
--        ใช้ (หมู่บ้าน + ปีที่เริ่มแผน) เป็นขอบเขตการกันเลขซ้ำ
--        โครงการที่ยังไม่ระบุลำดับ = null → แสดง "-" และไปท้ายลิสต์
--        กรอกได้เฉพาะเลข 1–10 (ห้าม 0 และเลขติดลบ)
-- =====================================================================

begin;

-- 1) แถวที่อยู่นอกช่วงใหม่ (0, ติดลบ หรือ > 10) → ตั้งเป็น null
--    ตรวจก่อนรันได้ด้วย:
--    select project_id, village_id, plan_year, ranking
--    from public.project where ranking is not null and (ranking < 1 or ranking > 10);
update public.project
set ranking = null
where ranking is not null
  and (ranking < 1 or ranking > 10);

-- 2) เปลี่ยน constraint เดิม 1–99 → 1–10
alter table public.project
  drop constraint if exists project_ranking_range_check;

alter table public.project
  add constraint project_ranking_range_check
  check (ranking is null or (ranking >= 1 and ranking <= 10));

commit;

-- =====================================================================
-- ตรวจผลหลังรัน
-- =====================================================================
-- ต้องเห็น check ((ranking is null or ((ranking >= 1) and (ranking <= 10))))
select pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.project'::regclass
  and conname = 'project_ranking_range_check';

-- ต้องไม่มีแถวไหนหลุดช่วง
select project_id, ranking
from public.project
where ranking is not null and (ranking < 1 or ranking > 10);
