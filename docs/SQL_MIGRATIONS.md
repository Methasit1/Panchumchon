# SQL Migrations — ระบบแผนชุมชน

เอกสารนี้เป็น **index ของไฟล์ SQL ทั้งหมด** ใน `supabase/migrations/`
อธิบายว่าแต่ละไฟล์ทำอะไร ต้องรันเมื่อไร และตรวจผลอย่างไร

> ไฟล์ทั้งหมดเป็น SQL สำหรับ **Supabase SQL Editor** (ต้องมี schema `auth`,
> `storage` และ role `anon` / `authenticated` อยู่แล้ว)

---

## 1. ลำดับการรัน

| ลำดับ | ไฟล์ | เนื้อหา | รันซ้ำได้ |
|---|---|---|---|
| 0001 | `0001_schema_v2.sql` | เพิ่มโครงสร้าง v2: `strategy`, `agency_type`, `agency_role`, `plan_end_year`, `strategy_id`, `project_budget_year` + RLS | บางส่วน (ใช้ `if not exists`) |
| 0002 | `0002_strategy_delete.sql` | คืนสิทธิ์ DELETE ของตาราง `strategy` ให้แอดมิน | ใช่ |
| 0003 | `0003_master_data_delete.sql` | hard delete ข้อมูลพื้นฐาน 5 ตาราง + policy | ใช่ |
| 0004 | `0004_storage_policy.sql` | policy ลบไฟล์ใน bucket `project-docs` | ใช่ |
| 0005 | `0005_village_moo_unique.sql` | unique index `village_moo_no_unique` | ใช่ |
| 0006 | `0006_plan_period_backfill.sql` | เพิ่ม `project.plan_period_id` + FK + เติมค่าจากปีของโครงการ | ใช่ |
| 0007 | `0007_project_ranking.sql` | `project.ranking` + CHECK 1–99 + unique partial index + lookup index (0010 ปรับช่วงเป็น 1–10) | ใช่ |
| 0008 | `0008_project_status_draft.sql` | เพิ่ม `DRAFT` ใน `project_progress_status_check` | ใช่ |
| 0009 | `0009_external_funding_tables.sql` | ตาราง `project_funding_source` / `project_external_agency` / `project_external_funding_source` + policy + grants (anon อ่านได้อย่างเดียว) | ใช่ |
| 0010 | `0010_project_ranking_max_10.sql` | จำกัด `project.ranking` จาก 1–99 เป็น **1–10** (drop + add CHECK ใหม่) | ใช่ |
| 0011 | `0011_harden_anon_privileges.sql` | ถอนสิทธิ์ INSERT/UPDATE/DELETE/TRUNCATE ของ `anon` ทุกตาราง + sequence ใน `public` (เหลือ SELECT ตาม RLS) | ใช่ |
| 0012 | `0012_add_proposed_year.sql` | เพิ่ม `project.proposed_year` (ปีที่เสนอแผน พ.ศ., NULL ได้) + CHECK 2400–2700 | ใช่ |
| 0013 | `0013_add_budget_approved_status.sql` | เพิ่ม `BUDGET_APPROVED` (อนุมัติงบประมาณ) ใน `project_progress_status_check` | ใช่ |
| 0014 | `0014_add_village_subdistrict.sql` | เพิ่ม `village.subdistrict` + เปลี่ยน unique เป็น `(subdistrict, moo_no)` + แก้/เพิ่มหมู่บ้าน ต.บ้านมาง (รวม 13 หมู่บ้าน) | ใช่ |
| 0015 | `0015_add_project_purpose.sql` | เพิ่ม `project.purpose` (วัตถุประสงค์ แยกจาก `objective` = ปัญหา/ความต้องการ) | ใช่ |

**สำคัญ:** 0001 **ไม่ใช่**สคริปต์สร้างฐานตั้งแต่ศูนย์
ต้องมีตารางฐานเดิม (`supabase_tables.sql` รุ่นแรก) อยู่ก่อน

- **project ใหม่ที่ยังว่าง** → ใช้ `panchumchun_full_backup.pgsql` (ฉบับ v2)
  บน Desktop ซึ่งมี schema + ข้อมูล + migration ทั้งหมดรวมอยู่แล้ว
- **ฐานเดิมที่มีข้อมูล** → รันเฉพาะไฟล์ที่ยังไม่เคยรัน ตามลำดับ 0002 → 0015

**สถานะการรันบนโปรเจกต์จริง:** รันครบถึง `0011` แล้วเมื่อ **15 ธ.ค. 2569**
หลังรันตรวจแล้ว `anon` เหลือเฉพาะ `SELECT`, `GET /rest/v1/village` ยังตอบ 200
(ใช้โดยหน้าเว็บประชาชนและ cron keep-alive) และการเขียนยังถูกบล็อกตามที่ออกแบบ
**ยังไม่ได้รัน `0012`–`0015`** — ต้องรันก่อน deploy รอบ "ปีที่เสนอแผน + สถานะอนุมัติงบประมาณ + ตำบลหมู่บ้าน + วัตถุประสงค์โครงการ"
(ถ้ายังไม่รัน หน้าแอดมิน/ประชาชนจะโหลดข้อมูลไม่ขึ้นเพราะ select คอลัมน์ `proposed_year` / `village.subdistrict` ไม่พบ
และสร้าง/แก้ไขโครงการจะไม่ผ่านเพราะไม่มีคอลัมน์ `project.purpose`)

---

## 2. สิ่งที่แต่ละไฟล์แตะ

| ไฟล์ | ตาราง/วัตถุ |
|---|---|
| 0001 | `strategy`, `agency`, `project_agency`, `project`, `project_budget_year` |
| 0002 | policy บน `strategy` |
| 0003 | policy/grant ของ `infra_type`, `agency`, `funding_source`, `strategy`, `village` |
| 0004 | `storage.objects` (bucket `project-docs`) |
| 0005 | index บน `village` |
| 0006 | `project.plan_period_id` + FK |
| 0007 | `project.ranking` + 2 index |
| 0008 | check constraint ของ `project.progress_status` |
| 0009 | 3 ตารางเชื่อม + 6 policy |
| 0010 | check constraint `project_ranking_range_check` |
| 0011 | grant ของ role `anon` (ถอนสิทธิ์เขียนทุกตาราง + sequence) |
| 0012 | `project.proposed_year` + check constraint `project_proposed_year_range_check` |
| 0013 | check constraint ของ `project.progress_status` |
| 0014 | `village.subdistrict` + index `village_subdistrict_moo_no_unique` + ข้อมูลหมู่บ้าน 13 แห่ง |
| 0015 | `project.purpose` (text, nullable) |

---

## 3. ตรวจผลหลังรัน

```sql
-- โครงสร้างที่ควรมี (21 ตาราง)
select table_name from information_schema.tables
where table_schema = 'public' order by table_name;

-- ลำดับโครงการ + index
select column_name, data_type, is_nullable from information_schema.columns
where table_schema = 'public' and table_name = 'project' and column_name = 'ranking';

select indexname from pg_indexes
where schemaname = 'public'
  and indexname in ('project_ranking_village_unique', 'project_ranking_lookup_idx');

-- ลำดับต้องอยู่ 1–10
select pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.project'::regclass
  and conname = 'project_ranking_range_check';

-- สถานะ DRAFT และ BUDGET_APPROVED ต้องอยู่ใน constraint (ครบ 6 ค่า)
select pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.project'::regclass
  and conname = 'project_progress_status_check';

-- คอลัมน์ proposed_year (integer, nullable) + ช่วง 2400–2700
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'project' and column_name = 'proposed_year';

select pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.project'::regclass
  and conname = 'project_proposed_year_range_check';

-- คอลัมน์ตำบล + จำนวนหมู่บ้าน 13 แถว (เชียงม่วน 10 + บ้านมาง 3)
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'village' and column_name = 'subdistrict';

select village_id, village_name, moo_no, subdistrict from public.village
order by subdistrict, moo_no;

select indexname, indexdef from pg_indexes
where schemaname = 'public' and tablename = 'village'
  and indexname = 'village_subdistrict_moo_no_unique';

-- คอลัมน์วัตถุประสงค์ (0015) — text, nullable
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public' and table_name = 'project' and column_name = 'purpose';

-- ตาราง + policy ของแหล่งเงิน/หน่วยงานภายนอก
select tablename, policyname from pg_policies
where schemaname = 'public'
  and tablename like 'project_%'
order by tablename, policyname;

-- anon ต้องเหลือเฉพาะ SELECT (ผลต้องว่าง)
select table_name, privilege_type
from information_schema.role_table_grants
where grantee = 'anon'
  and table_schema = 'public'
  and privilege_type <> 'SELECT'
order by table_name, privilege_type;
```

---

## 4. สิ่งที่ตรวจผ่าน anon key ไม่ได้

anon key ของแอปอ่านตารางเหล่านี้ไม่ได้ (permission denied) จึงต้องตรวจผ่าน
Dashboard / SQL Editor เท่านั้น:

- `audit_log`
- `funding_source`
- `project_budget_year`
- `project_code_counter`
- `role`
- `user_account`

รวมถึง **policy / grant / trigger** ทั้งหมด (pg_catalog ไม่เปิดผ่าน PostgREST)

---

## 5. ลบไฟล์ SQL ได้ไหม

**ลบได้** เมื่อครบทุกข้อต่อไปนี้:

1. รัน migration ทั้ง 15 ไฟล์บน Supabase ครบแล้ว และตรวจผลตามข้อ 3 ผ่าน
2. มี backup ที่กู้คืนได้จริง (เช่น `panchumchun_full_backup.pgsql` ฉบับ v2)
3. ไม่ได้ใช้ไฟล์เหล่านี้เป็นแหล่งอ้างอิงเดียวของประวัติ schema

**ยังไม่ควรลบ** ถ้า:

- ยังไม่มี backup ฉบับใหม่ที่ครบ 100% (`pg_dump` เท่านั้นที่ได้ครบ)
- ยังมีเครื่อง/dev environment ที่ต้องตั้งฐานใหม่จากไฟล์ชุดนี้

แนวทางที่แนะนำ: **เก็บไว้ใน `supabase/migrations/`** ตามที่ทำอยู่
เพราะไฟล์มีขนาดเล็ก ไม่กระทบ runtime และช่วยให้ตั้งฐานใหม่/ตรวจย้อนหลังได้
