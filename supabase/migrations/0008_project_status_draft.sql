-- =====================================================================
-- 0008 — เพิ่มสถานะ "ฉบับร่าง (DRAFT)" ใน project.progress_status
-- รันซ้ำได้ (idempotent) — ปลอดภัยเมื่อรันหลายครั้งบน Supabase
-- รันใน Supabase Dashboard > SQL Editor
-- =====================================================================
-- เหตุผล: โครงการใหม่เริ่มที่ DRAFT และถูกซ่อนจากฝั่งประชาชน/แดชบอร์ด
-- ถ้าไม่รันไฟล์นี้ การสร้าง/ยืนยันฉบับร่างจะติด check constraint
-- =====================================================================

begin;

alter table public.project
  drop constraint if exists project_progress_status_check;

alter table public.project
  add constraint project_progress_status_check
  check (progress_status = any (array[
    'DRAFT'::text,
    'PENDING_APPROVAL'::text,
    'IN_PROGRESS'::text,
    'COMPLETED'::text,
    'CANCELLED'::text
  ]));

commit;

-- ตรวจผล: ต้องเห็น DRAFT อยู่ในนิยาม constraint
select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.project'::regclass
  and conname = 'project_progress_status_check';
