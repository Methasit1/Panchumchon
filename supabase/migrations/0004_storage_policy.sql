-- =====================================================================
-- คืนสิทธิ์จัดการไฟล์ใน bucket project-docs (รวม DELETE)
-- สาเหตุ: ถ้าไม่มี policy นี้ storage.remove() จะคืน [] โดยไม่ error
--         ทำให้แถว project_attachment ถูกลบแต่ไฟล์ยังค้างใน bucket
-- วิธีใช้: รันไฟล์นี้ใน Supabase SQL Editor (ครั้งเดียว)
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('project-docs', 'project-docs', false)
on conflict (id) do nothing;

drop policy if exists admin_all_project_docs on storage.objects;
create policy admin_all_project_docs on storage.objects
  for all to authenticated
  using (bucket_id = 'project-docs' and public.is_admin())
  with check (bucket_id = 'project-docs' and public.is_admin());
