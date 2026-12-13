-- =====================================================================
-- 0011 — ถอนสิทธิ์เขียนของ anon ทั้ง schema public (least privilege)
-- สาเหตุ: 0009 ให้ `grant all` กับ anon ซึ่งเกินความจำเป็น
--         แม้ RLS จะบล็อกไว้อยู่แล้ว แต่ควรถอนสิทธิ์ที่ไม่ได้ใช้ทิ้ง
--         เว็บฝั่งประชาชนอ่านข้อมูลอย่างเดียว (SELECT)
-- ผลลัพธ์: anon เหลือสิทธิ์ SELECT ตามที่ policy อนุญาตเท่านั้น
-- รันซ้ำได้ (idempotent) — รันใน Supabase SQL Editor
-- =====================================================================

begin;

do $$
declare
  r record;
begin
  -- 1) ตารางทั้งหมดใน public: ถอนสิทธิ์เขียนของ anon
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
  loop
    execute format(
      'revoke insert, update, delete, truncate, references, trigger on public.%I from anon',
      r.relname
    );
  end loop;

  -- 2) sequence ทั้งหมดใน public: anon ไม่ต้อง insert จึงไม่ต้องใช้ sequence
  for r in
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'S'
  loop
    execute format('revoke all on sequence public.%I from anon', r.relname);
  end loop;
end
$$;

-- 3) ตรวจผล: ต้องไม่มีแถวใดเป็นสิทธิ์อื่นนอกจาก SELECT
select table_schema, table_name, privilege_type
from information_schema.role_table_grants
where grantee = 'anon'
  and table_schema = 'public'
  and privilege_type <> 'SELECT'
order by table_name, privilege_type;

commit;
