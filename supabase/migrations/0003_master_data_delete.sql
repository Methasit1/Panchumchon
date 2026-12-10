-- =====================================================================
-- คืนสิทธิ์ลบข้อมูลพื้นฐานทั้ง 5 ตาราง (hard delete) ให้แอดมิน
-- ตาราง: village, infra_type, agency, funding_source, strategy
-- สาเหตุ: บางตารางถูก revoke delete ไว้ ทำให้ขึ้น permission denied
-- วิธีใช้: รันไฟล์นี้ใน Supabase SQL Editor (ครั้งเดียว)
-- =====================================================================

grant select, insert, update, delete
  on public.village,
     public.infra_type,
     public.agency,
     public.funding_source,
     public.strategy
  to authenticated;

-- policy สำหรับลบ (permissive policies รวมกันแบบ OR กับ policy เดิม)
drop policy if exists admin_delete_village on public.village;
create policy admin_delete_village on public.village
  for delete to authenticated using (public.is_admin());

drop policy if exists admin_delete_infra_type on public.infra_type;
create policy admin_delete_infra_type on public.infra_type
  for delete to authenticated using (public.is_admin());

drop policy if exists admin_delete_agency on public.agency;
create policy admin_delete_agency on public.agency
  for delete to authenticated using (public.is_admin());

drop policy if exists admin_delete_funding_source on public.funding_source;
create policy admin_delete_funding_source on public.funding_source
  for delete to authenticated using (public.is_admin());

drop policy if exists admin_delete_strategy on public.strategy;
create policy admin_delete_strategy on public.strategy
  for delete to authenticated using (public.is_admin());
