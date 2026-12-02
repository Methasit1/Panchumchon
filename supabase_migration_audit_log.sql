-- =====================================================================
-- Audit Log — บันทึกประวัติการเปลี่ยนแปลงของโครงการอัตโนมัติ (Trigger)
-- รันใน Supabase SQL Editor หลัง supabase_tables.sql
-- (ไม่ลบข้อมูลเดิม, รันซ้ำได้)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Index ให้ query timeline เร็วขึ้น
-- ---------------------------------------------------------------------
create index if not exists audit_log_project_idx
  on public.audit_log (project_id, changed_at desc);

create index if not exists audit_log_record_idx
  on public.audit_log (table_name, record_id);

create index if not exists audit_log_time_idx
  on public.audit_log (changed_at desc);

-- ---------------------------------------------------------------------
-- 2) ฟังก์ชันกลาง: เทียบ OLD/NEW แล้วบันทึกทีละฟิลด์ที่เปลี่ยน
--    - UPDATE → 1 แถวต่อ 1 ฟิลด์
--    - INSERT / DELETE → 1 แถว (field_name = '*')
-- ---------------------------------------------------------------------
create or replace function public.log_audit_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old     jsonb;
  v_new     jsonb;
  v_project bigint;
  v_record  text;
  v_key     text;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
  elsif tg_op = 'DELETE' then
    v_old := to_jsonb(old);
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
  end if;

  -- หา project_id ของแถวที่เปลี่ยน
  if tg_table_name = 'project' then
    v_project := coalesce((v_new ->> 'project_id')::bigint, (v_old ->> 'project_id')::bigint);
  elsif v_new ? 'project_id' then
    v_project := (v_new ->> 'project_id')::bigint;
  elsif v_old ? 'project_id' then
    v_project := (v_old ->> 'project_id')::bigint;
  end if;

  -- ถ้าลบตัวโครงการเอง ให้ project_id เป็น null (กัน FK error)
  if tg_op = 'DELETE' and tg_table_name = 'project' then
    v_project := null;
  end if;

  -- record_id ของแต่ละตาราง
  v_record := case tg_table_name
    when 'project' then coalesce(v_new ->> 'project_id', v_old ->> 'project_id')
    when 'project_location_budget' then coalesce(v_new ->> 'project_id', v_old ->> 'project_id')
    when 'project_plan' then coalesce(v_new ->> 'project_id', v_old ->> 'project_id')
    when 'project_budget_year' then
      coalesce(v_new ->> 'project_id', v_old ->> 'project_id') || ':' ||
      coalesce(v_new ->> 'fiscal_year', v_old ->> 'fiscal_year')
    when 'project_agency' then
      coalesce(v_new ->> 'project_id', v_old ->> 'project_id') || ':' ||
      coalesce(v_new ->> 'agency_id', v_old ->> 'agency_id')
    when 'project_attachment' then coalesce(v_new ->> 'attachment_id', v_old ->> 'attachment_id')
    when 'project_note' then coalesce(v_new ->> 'note_id', v_old ->> 'note_id')
    else null
  end;

  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      -- ข้ามฟิลด์เวลาที่ระบบอัปเดตเอง เพื่อลด noise
      continue when v_key in ('updated_at');

      if (v_old -> v_key) is distinct from (v_new -> v_key) then
        insert into public.audit_log
          (project_id, table_name, record_id, field_name, old_value, new_value, changed_by)
        values
          (v_project, tg_table_name, v_record, v_key,
           v_old ->> v_key, v_new ->> v_key, auth.uid());
      end if;
    end loop;
  else
    insert into public.audit_log
      (project_id, table_name, record_id, field_name, old_value, new_value, changed_by)
    values
      (v_project, tg_table_name, v_record, '*',
       v_old::text, v_new::text, auth.uid());
  end if;

  return null;
end;
$$;

-- ---------------------------------------------------------------------
-- 3) ผูก trigger กับตารางที่ต้องการเก็บประวัติ
-- ---------------------------------------------------------------------
drop trigger if exists audit_project on public.project;
create trigger audit_project
  after insert or update or delete on public.project
  for each row execute function public.log_audit_change();

drop trigger if exists audit_project_location_budget on public.project_location_budget;
create trigger audit_project_location_budget
  after insert or update or delete on public.project_location_budget
  for each row execute function public.log_audit_change();

drop trigger if exists audit_project_plan on public.project_plan;
create trigger audit_project_plan
  after insert or update or delete on public.project_plan
  for each row execute function public.log_audit_change();

drop trigger if exists audit_project_budget_year on public.project_budget_year;
create trigger audit_project_budget_year
  after insert or update or delete on public.project_budget_year
  for each row execute function public.log_audit_change();

drop trigger if exists audit_project_agency on public.project_agency;
create trigger audit_project_agency
  after insert or update or delete on public.project_agency
  for each row execute function public.log_audit_change();

drop trigger if exists audit_project_attachment on public.project_attachment;
create trigger audit_project_attachment
  after insert or update or delete on public.project_attachment
  for each row execute function public.log_audit_change();

drop trigger if exists audit_project_note on public.project_note;
create trigger audit_project_note
  after insert or update or delete on public.project_note
  for each row execute function public.log_audit_change();
