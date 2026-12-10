-- =====================================================================
-- Supabase Migration — เลขหมู่ (moo_no) ห้ามซ้ำกันทั้งตาราง village
-- รันใน Supabase SQL Editor
-- =====================================================================

-- 1) ตรวจก่อนเสมอ: ถ้ามีข้อมูลซ้ำอยู่แล้วให้แก้ให้เหลือเลขละ 1 แถวก่อน
--    (unique index จะสร้างไม่ได้ถ้ายังมีซ้ำ)
select moo_no, count(*) as duplicated_rows
from public.village
group by moo_no
having count(*) > 1
order by moo_no;

-- 2) หลังแก้ข้อมูลซ้ำเสร็จแล้ว ค่อยรันบรรทัดด้านล่าง
create unique index if not exists village_moo_no_unique
  on public.village (moo_no);
