-- ============================================================================
-- reset_projects.sql — ล้างข้อมูลโครงการทั้งหมด และให้ project_id เริ่มที่ 1
-- ----------------------------------------------------------------------------
-- ใช้เมื่อ : ต้องการเริ่มฐานใหม่ก่อนเปิดใช้งานจริง / ล้างข้อมูลทดสอบทั้งหมด
-- วิธีรัน  : Supabase Dashboard → SQL Editor → วางทั้งไฟล์ → Run
-- หมายเหตุ: ไฟล์นี้ "ไม่ใช่ migration" — ไม่ถูกรันอัตโนมัติ ต้องสั่งมือเท่านั้น
--           ผู้รันต้องมีสิทธิ์ระดับ owner (บทบาท postgres ใน SQL Editor)
--
-- ⚠️ คำเตือน
--   1) ลบถาวร กู้คืนได้จาก backup เท่านั้น → ทำ pg_dump ก่อนรัน
--   2) ทำช่วงที่ไม่มีเจ้าหน้าที่ใช้งาน (TRUNCATE ล็อกตารางชั่วคราว)
--   3) ไฟล์แนบใน Storage ต้องลบแยกผ่าน Dashboard (ดูข้อ 4)
--   4) ไม่แตะ village / ข้อมูลพื้นฐาน / user_account / role / plan_period
--   5) audit_log ของโครงการเดิมยังคงอยู่ (ไม่ได้ล้าง)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) ตรวจสถานะก่อนรัน
-- ----------------------------------------------------------------------------
select 'project'            as table_name, count(*) as rows from public.project
union all
select 'project_attachment' as table_name, count(*) as rows from public.project_attachment
union all
select 'project_note'       as table_name, count(*) as rows from public.project_note
union all
select 'project_plan'       as table_name, count(*) as rows from public.project_plan;

select count(*) as storage_files_in_bucket
from storage.objects
where bucket_id = 'project-docs';

-- ----------------------------------------------------------------------------
-- 2) ลบข้อมูล + รีเซ็ต identity ภายใน transaction เดียว
--    CASCADE จะล้างตารางลูกที่อ้าง project ให้อัตโนมัติ 9 ตาราง:
--      project_plan, project_location_budget, project_budget_year,
--      project_agency, project_funding_source, project_external_agency,
--      project_external_funding_source, project_attachment, project_note
--    RESTART IDENTITY จะรีเซ็ต sequence ของทุกตารางที่ถูกล้าง
--    (project_id, attachment_id, note_id จะเริ่มที่ 1 ใหม่)
-- ----------------------------------------------------------------------------
begin;

truncate table public.project restart identity cascade;

-- ตัวนับรหัสโครงการ INF-yyNNN ให้เริ่มใหม่ (โค้ดปัจจุบันยังไม่เรียกใช้ แต่ล้างให้สะอาด)
delete from public.project_code_counter;

commit;

-- ----------------------------------------------------------------------------
-- 3) ไฟล์แนบใน Storage — ลบผ่าน Dashboard เท่านั้น
--    Storage → bucket "project-docs" → เลือกไฟล์ทั้งหมด → Delete
--    (หลีกเลี่ยง delete from storage.objects เพราะไฟล์จริงใน S3 จะค้างเป็นขยะ)
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- 4) ตรวจผลหลังรัน
--    - ทุก count ต้องเป็น 0
--    - sequence ของ project_id ต้องมี last_value = 1 (แถวถัดไปจะได้ 1)
-- ----------------------------------------------------------------------------
select count(*) as projects    from public.project;
select count(*) as attachments from public.project_attachment;
select count(*) as notes       from public.project_note;

select count(*) as storage_files_in_bucket
from storage.objects
where bucket_id = 'project-docs';

select pg_get_serial_sequence('public.project', 'project_id') as project_id_sequence;

select sequencename, last_value
from pg_sequences
where schemaname = 'public'
  and sequencename like '%project%'
order by sequencename;

-- ----------------------------------------------------------------------------
-- 5) (ทางเลือก) ล้างประวัติ audit ของโครงการเดิม
--    เปิดใช้เฉพาะเมื่อต้องการเริ่ม log ใหม่ทั้งหมด
-- ----------------------------------------------------------------------------
-- delete from public.audit_log where table_name = 'project';
