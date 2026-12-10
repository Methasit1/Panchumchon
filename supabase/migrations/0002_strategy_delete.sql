-- =====================================================================
-- คืนสิทธิ์ลบข้อมูลยุทธศาสตร์ (hard delete) ให้แอดมิน
-- สาเหตุ: supabase_migration_v2.sql มีคำสั่ง revoke delete ทำให้เกิด
--         "permission denied for table strategy" แม้ RLS policy อนุญาตอยู่แล้ว
-- วิธีใช้: รันไฟล์นี้ใน Supabase SQL Editor (ครั้งเดียว)
-- =====================================================================

grant delete on public.strategy to authenticated;
