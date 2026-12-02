-- =============================================================================
-- Audit log: บันทึกประวัติการสร้าง / ลบ (soft + hard) โดยไม่แสดงบนหน้าเว็บ
-- วิธีใช้: วางทั้งไฟล์ใน Supabase → SQL Editor → Run
--
-- หมายเหตุ: ตาราง audit_log เดิมยังไม่ถูกใช้งาน สคริปต์นี้จะ "drop และสร้างใหม่"
-- ให้โครงสร้างตรงกับที่โค้ดต้องการ ถ้ามีข้อมูลเดิมที่ต้องเก็บ ให้ export ก่อนรัน
-- (ถ้ามี view/ตารางอื่นอ้างอิง audit_log อยู่ การ drop จะ error เพื่อความปลอดภัย)
-- =============================================================================

drop table if exists public.audit_log;

create table public.audit_log (
  audit_id    bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  table_name  text not null,
  table_label text,
  record_id   text,
  action      text not null, -- CREATE / DELETE / SOFT_DELETE / RESTORE
  actor_id    uuid,          -- auth.uid() ของผู้ทำรายการ (null = service role)
  summary     text,          -- ข้อความภาษาไทยสำหรับอ่านใน Dashboard
  old_data    jsonb,
  new_data    jsonb
);

create index audit_log_occurred_at_idx on public.audit_log (occurred_at desc);
create index audit_log_table_record_idx on public.audit_log (table_name, record_id);

-- ล็อกตาราง: เปิด RLS และไม่ให้ anon/authenticated อ่านหรือเขียนผ่าน API
-- (trigger แบบ security definer ยังเขียนได้ / อ่านผ่าน Dashboard ได้)
alter table public.audit_log enable row level security;
revoke all on table public.audit_log from anon, authenticated;

-- -----------------------------------------------------------------------------
-- ฟังก์ชันกลาง: รับค่า (คอลัมน์ PK, คอลัมน์ชื่อ, ชื่อไทยของตาราง)
-- - INSERT            → CREATE
-- - DELETE            → DELETE
-- - UPDATE is_deleted false → true  → SOFT_DELETE
-- - UPDATE is_deleted true  → false → RESTORE
-- - UPDATE อื่นๆ      → ไม่บันทึก (ลดข้อมูลขยะ)
-- -----------------------------------------------------------------------------
create or replace function public.audit_log_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  pk_column    text := tg_argv[0];
  name_column  text := tg_argv[1];
  table_label  text := tg_argv[2];
  row_record   jsonb;
  row_old      jsonb;
  row_new      jsonb;
  action_value text;
  action_label text;
  suffix       text := '';
  label_value  text;
begin
  if tg_op = 'INSERT' then
    row_record := to_jsonb(new);
    row_new := row_record;
    action_value := 'CREATE';
    action_label := 'สร้าง';
  elsif tg_op = 'DELETE' then
    row_record := to_jsonb(old);
    row_old := row_record;
    action_value := 'DELETE';
    action_label := 'ลบ';
  elsif tg_op = 'UPDATE' then
    row_new := to_jsonb(new);
    row_old := to_jsonb(old);

    if coalesce((row_new ->> 'is_deleted')::boolean, false)
       and not coalesce((row_old ->> 'is_deleted')::boolean, false) then
      row_record := row_new;
      action_value := 'SOFT_DELETE';
      action_label := 'ลบ';
      suffix := ' (soft delete)';
    elsif not coalesce((row_new ->> 'is_deleted')::boolean, false)
       and coalesce((row_old ->> 'is_deleted')::boolean, false) then
      row_record := row_new;
      action_value := 'RESTORE';
      action_label := 'กู้คืน';
    else
      -- ไม่ใช่การลบ/กู้คืน → ไม่ต้องเก็บ log
      return new;
    end if;
  else
    return null;
  end if;

  label_value := nullif(row_record ->> name_column, '');

  insert into public.audit_log (
    table_name,
    table_label,
    record_id,
    action,
    actor_id,
    summary,
    old_data,
    new_data
  )
  values (
    tg_table_name,
    table_label,
    row_record ->> pk_column,
    action_value,
    auth.uid(),
    action_label
      || coalesce(table_label, tg_table_name)
      || coalesce(': ' || label_value, '')
      || suffix,
    row_old,
    row_new
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- ผูก trigger กับตารางที่ต้องการเก็บประวัติ
-- -----------------------------------------------------------------------------
drop trigger if exists audit_project on public.project;
create trigger audit_project
after insert or delete or update on public.project
for each row execute function public.audit_log_row('project_id', 'project_name', 'โครงการ');

drop trigger if exists audit_village on public.village;
create trigger audit_village
after insert or delete or update on public.village
for each row execute function public.audit_log_row('village_id', 'village_name', 'หมู่บ้าน');

drop trigger if exists audit_infra_type on public.infra_type;
create trigger audit_infra_type
after insert or delete or update on public.infra_type
for each row execute function public.audit_log_row('infra_type_id', 'type_name', 'ประเภทโครงสร้างพื้นฐาน');

drop trigger if exists audit_agency on public.agency;
create trigger audit_agency
after insert or delete or update on public.agency
for each row execute function public.audit_log_row('agency_id', 'agency_name', 'หน่วยงาน');

drop trigger if exists audit_funding_source on public.funding_source;
create trigger audit_funding_source
after insert or delete or update on public.funding_source
for each row execute function public.audit_log_row('funding_source_id', 'source_name', 'แหล่งเงิน');

drop trigger if exists audit_strategy on public.strategy;
create trigger audit_strategy
after insert or delete or update on public.strategy
for each row execute function public.audit_log_row('strategy_id', 'strategy_name', 'ยุทธศาสตร์');

-- ตรวจสอบผลลัพธ์
-- select * from public.audit_log order by occurred_at desc limit 20;
