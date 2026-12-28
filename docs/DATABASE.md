# เอกสารอธิบายฐานข้อมูล — ระบบแผนชุมชน

> เอกสารนี้อธิบายโครงสร้างฐานข้อมูล (PostgreSQL / Supabase) ของระบบแผนชุมชน
> ว่าแต่ละตารางเก็บอะไร มีความสัมพันธ์กันอย่างไร ถูกใช้โดยส่วนไหนของเว็บ
> และมีกฎ/ข้อควรระวังอะไรบ้าง
>
> **อ้างอิงจาก:** ไฟล์ backup `panchumchun_full_backup.pgsql` **ฉบับ v2**
> (ฐานเดิม 3 ธันวาคม 2569 + อัปเดตโครงสร้าง/ข้อมูลถึง **11 ธันวาคม 2569**, PostgreSQL 17.12)
> ฐานข้อมูลจริงบน Supabase อาจมีข้อมูลมากกว่าที่อยู่ใน backup
> แต่ **โครงสร้างตาราง (schema) ตรงกัน 21 ตาราง** ณ 11 ธ.ค. 2569
>
> **อัปเดตเพิ่มเติม:** 28 ธันวาคม 2569 — migration `0012`–`0015` รันบน Supabase แล้ว
> (`proposed_year`, `BUDGET_APPROVED`, `village.subdistrict`, `project.purpose`)
> และโครงสร้างในเอกสารส่วนที่เกี่ยวข้องอัปเดตตามแล้ว

---

## สารบัญ

1. [ภาพรวม](#1-ภาพรวม)
2. [แผนภาพความสัมพันธ์ (ERD)](#2-แผนภาพความสัมพันธ์-erd)
3. [กฎและธรรมเนียมที่ใช้ทั้งฐานข้อมูล](#3-กฎและธรรมเนียมที่ใช้ทั้งฐานข้อมูล)
4. [ตารางข้อมูลหลัก (แกนของระบบ)](#4-ตารางข้อมูลหลัก-แกนของระบบ)
5. [ตารางข้อมูลพื้นฐาน (ตัวเลือกในฟอร์ม)](#5-ตารางข้อมูลพื้นฐาน-ตัวเลือกในฟอร์ม)
6. [ตารางผู้ใช้และสิทธิ์](#6-ตารางผู้ใช้และสิทธิ์)
7. [ตารางเสริม / ตารางที่ยังไม่ใช้งาน](#7-ตารางเสริม--ตารางที่ยังไม่ใช้งาน)
8. [ฟังก์ชันและ Trigger](#8-ฟังก์ชันและ-trigger)
9. [Row Level Security (RLS)](#9-row-level-security-rls)
10. [Storage (ไฟล์แนบ)](#10-storage-ไฟล์แนบ)
11. [สรุป: ตารางไหนถูกใช้ที่หน้าไหน](#11-สรุป-ตารางไหนถูกใช้ที่หน้าไหน)
12. [ตัวอย่าง Query ที่ใช้บ่อย](#12-ตัวอย่าง-query-ที่ใช้บ่อย)
13. [ข้อควรระวังและสิ่งที่ควรปรับปรุง](#13-ข้อควรระวังและสิ่งที่ควรปรับปรุง)
14. [ภาคผนวก: ข้อมูลตั้งต้นใน backup](#14-ภาคผนวก-ข้อมูลตั้งต้นใน-backup)

---

## 1. ภาพรวม

ฐานข้อมูลใช้ **PostgreSQL บน Supabase** แบ่งข้อมูลเป็น 3 กลุ่มใหญ่

| กลุ่ม | ตัวอย่างตาราง | ใครใช้ |
|---|---|---|
| **ข้อมูลโครงการ** | `project`, `project_location_budget`, `project_plan`, `project_budget_year`, `project_agency`, `project_funding_source`, `project_external_funding_source`, `project_external_agency`, `project_attachment`, `project_note` | ทั้งฝั่งเจ้าหน้าที่และฝั่งประชาชน |
| **ข้อมูลพื้นฐาน / ตัวเลือก** | `village`, `infra_type`, `agency`, `funding_source`, `strategy`, `doc_type`, `plan_period` | ใช้เติม dropdown ในฟอร์ม และหน้าจัดการข้อมูลพื้นฐาน |
| **ผู้ใช้และระบบ** | `role`, `user_account`, `audit_log`, `project_code_counter` | ใช้ตรวจสิทธิ์, เก็บ log ระดับฐานข้อมูล, และบางส่วนยังไม่ถูกใช้งาน |

**หลักการสำคัญ**

- ทุกตารางอยู่ใน schema `public`
- ใช้ Primary Key เป็นตัวเลข (`smallint` / `bigint` แบบ identity) ยกเว้นผู้ใช้ที่อ้าง `auth.users.id` (uuid)
- ตารางลูกที่ขึ้นกับโครงการใช้ `project_id` เป็น FK
- การ "ลบ" โครงการและหมู่บ้านบางกรณีเป็น **soft delete** (`is_deleted`) หรือ **ปิดใช้งาน** (`is_active`) ไม่ได้ลบแถวจริง
- ไฟล์แนบจริงเก็บใน **Supabase Storage** (bucket `project-docs`) ส่วนฐานข้อมูลเก็บแค่ metadata + path

---

## 2. แผนภาพความสัมพันธ์ (ERD)

```mermaid
erDiagram
    role ||--o{ user_account : "กำหนดสิทธิ์"

    village ||--o{ project : "มีโครงการ"
    infra_type ||--o{ project : "ประเภทงาน"
    strategy ||--o{ project : "ยุทธศาสตร์"
    user_account ||--o{ project : "สร้าง"

    project ||--o{ project_agency : "มีหน่วยงาน"
    agency ||--o{ project_agency : "รับผิดชอบ"

    project ||--|| project_location_budget : "ที่ตั้ง/งบประมาณ"

    project ||--o{ project_funding_source : "แหล่งเงิน"
    funding_source ||--o{ project_funding_source : "ถูกใช้"

    project ||--o{ project_external_agency : "หน่วยงานภายนอก"
    project ||--o{ project_external_funding_source : "แหล่งเงินอื่น"

    plan_period ||--o{ project : "ช่วงปีแผน"

    project ||--o{ project_budget_year : "งบรายปี"
    project ||--|| project_plan : "แผน/เวลาจริง"

    project ||--o{ project_attachment : "ไฟล์แนบ"
    doc_type ||--o{ project_attachment : "ชนิดเอกสาร"
    user_account ||--o{ project_attachment : "อัปโหลด"

    project ||--o{ project_note : "หมายเหตุ"
    user_account ||--o{ project_note : "เขียน"

    plan_period {
        smallint plan_period_id PK
        int plan_start_year
        int plan_end_year
        bool is_active
    }

    project_code_counter {
        int plan_year PK
        int last_no
    }

    audit_log {
        bigint audit_id PK
        text table_name
        text record_id
        text action
        uuid actor_id
        jsonb old_data
        jsonb new_data
    }
```

> หมายเหตุ: `project_code_counter` และ `audit_log` ไม่ได้เชื่อม FK กับตารางอื่น
> (เป็นตารางเดี่ยว/ตาราง log) ส่วน `plan_period` เชื่อมกับ `project.plan_period_id` แล้ว (migration 0006)

---

## 3. กฎและธรรมเนียมที่ใช้ทั้งฐานข้อมูล

### 3.1 การตั้งชื่อ

| รูปแบบ | ความหมาย | ตัวอย่าง |
|---|---|---|
| `<ตาราง>_id` | Primary Key ของตารางนั้น | `project_id`, `village_id` |
| `<ตาราง>_<ชื่อ>_fkey` | Foreign Key | `project_village_id_fkey` |
| `_check` / `_key` | Check constraint / Unique constraint | `project_progress_status_check` |
| `<ตาราง>_one_<เงื่อนไข>` | Unique index แบบมีเงื่อนไข | `project_agency_one_main` |

### 3.2 ปี พ.ศ.

ทุกคอลัมน์ที่เป็นปี (`plan_year`, `plan_end_year`, `fiscal_year`, `plan_start_year`, `plan_end_year`)
เก็บเป็น **ปีพุทธศักราช (ค.ศ. + 543)** เช่น `2569`

- `plan_year`, `plan_end_year` อยู่ในช่วง `2400–2700`
- `fiscal_year` อยู่ในช่วง `2400–2700`
- `project.plan_year` มีค่าเริ่มต้นเป็นปีปัจจุบัน + 543

### 3.3 Soft delete vs ปิดใช้งาน

| คอลัมน์ | อยู่ที่ | ความหมาย |
|---|---|---|
| `project.is_deleted` | `project` | `true` = ถูกลบแบบ soft delete (ยังอยู่ใน DB แต่ไม่แสดงในเว็บ) |
| `village.is_active` | `village` | `false` = ปิดใช้งานหมู่บ้าน (ไม่แสดงให้ประชาชนเลือก) |
| `is_active` | ตารางข้อมูลพื้นฐาน, `role`, `user_account` | `false` = ปิดใช้งานตัวเลือก/บัญชี |

### 3.4 สถานะโครงการ (`project.progress_status`)

| ค่าใน DB | ความหมาย | สีที่ใช้ในเว็บ |
|---|---|---|
| `DRAFT` | ฉบับร่าง (ยังไม่เผยแพร่/ไม่นับสถิติ) | เทา |
| `PENDING_APPROVAL` | บรรจุแผนพัฒนาท้องถิ่น | เหลือง/ส้ม |
| `BUDGET_APPROVED` | อนุมัติงบประมาณ | ม่วง/คราม (`#8B5CF6`) |
| `IN_PROGRESS` | กำลังดำเนินการ | ฟ้า/น้ำเงิน |
| `COMPLETED` | ดำเนินการเสร็จสิ้น | เขียว |
| `CANCELLED` | ยกเลิก | แดง |

- โครงการใหม่เริ่มที่ `DRAFT` และแอดมินกด "ยืนยันโครงการ" เพื่อเปลี่ยนเป็น `PENDING_APPROVAL` (บรรจุแผนพัฒนาท้องถิ่น)
- ขั้นตอนสถานะ: `DRAFT` → `PENDING_APPROVAL` → `BUDGET_APPROVED` → `IN_PROGRESS` → `COMPLETED`
- ยกเลิก (`CANCELLED`) ได้จาก `PENDING_APPROVAL` / `BUDGET_APPROVED` / `IN_PROGRESS`
- ลบโครงการ (soft delete) ได้เฉพาะสถานะ `DRAFT`
- ฝั่งประชาชนและแดชบอร์ด/สถิติกรอง `DRAFT` ออก
- check constraint ของ `project.progress_status` ต้องมีค่าครบทั้ง 6 ค่า (migration 0008 เพิ่ม `DRAFT`, 0013 เพิ่ม `BUDGET_APPROVED`; รันใน Supabase SQL Editor)
- ช่วงปีแผน (`plan_period` / `plan_year` / `plan_end_year`) คงเดิม 5 ปี; "ปีที่เสนอแผน (พ.ศ.)" เก็บแยกที่ `project.proposed_year` (migration 0012)

### 3.5 สภาพสิ่งก่อสร้าง (`project.structure_status`)

`ใช้งานได้ปกติ` / `ชำรุด` / `อยู่ระหว่างซ่อม` / `เลิกใช้งาน` / `ก่อสร้างใหม่`

### 3.6 ประเภทหน่วยงาน (`agency.agency_type`)

`OPTH` = องค์กรปกครองส่วนท้องถิ่น (อปท.) / `EXTERNAL` = หน่วยงานภายนอก

### 3.7 บทบาทหน่วยงาน (`project_agency.agency_role`)

`MAIN` = หน่วยงานหลัก / `SECONDARY` = หน่วยงานรอง
**ฐานข้อมูลเก็บค่านี้ แต่หน้าจอไม่แสดงคำ MAIN/SECONDARY** (แสดงเป็นสองหัวข้อแทน)

---

## 4. ตารางข้อมูลหลัก (แกนของระบบ)

### 4.1 `village` — หมู่บ้าน

**หน้าที่:** เก็บรายชื่อหมู่บ้านที่ใช้เลือกตอนสร้างโครงการ และใช้แสดงฝั่งประชาชน

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `village_id` | `bigint` | PK, identity | รหัสหมู่บ้าน |
| `village_name` | `text` | NOT NULL | ชื่อหมู่บ้าน (ไม่รวมคำว่า "บ้าน" / "หมู่") |
| `moo_no` | `integer` | NOT NULL | หมู่ที่ |
| `subdistrict` | `text` | NOT NULL, default `เชียงม่วน` | ตำบล (`เชียงม่วน` / `บ้านมาง`) — เพิ่มด้วย 0014 |
| `is_active` | `boolean` | NOT NULL, default `true` | เปิด/ปิดใช้งาน |

**Constraint / Index**

- PK: `village_pkey (village_id)`
- UNIQUE: `village_subdistrict_moo_no_unique (subdistrict, moo_no)` — หมู่ที่ห้ามซ้ำภายในตำบลเดียวกัน แต่ซ้ำข้ามตำบลได้ (เช่น บ้านหลวง หมู่ 1 ต.เชียงม่วน กับบ้านมาง หมู่ 1 ต.บ้านมาง) — แทน `village_moo_no_unique` เดิมจาก 0005 และ `village_village_name_moo_no_key` เดิม (0014)
- ถูกอ้างโดย `project.village_id` (FK แบบไม่ cascade → ลบหมู่บ้านที่ยังมีโครงการไม่ได้)
- ข้อมูลตั้งต้น 13 หมู่บ้านในเขตเทศบาลตำบลเชียงม่วน: ต.เชียงม่วน 10 แห่ง (หมู่ 1–10) + ต.บ้านมาง 3 แห่ง (มาง 1, แพทย์ 2, หนองกลาง 7)

**ใช้โดย**

- `src/services/villages.js` — CRUD หมู่บ้าน + นับโครงการ
- `src/services/public.js` — รายชื่อหมู่บ้านฝั่งประชาชน (กรอง `is_active = true`)
- `src/services/lookups.js` — dropdown เลือกหมู่บ้าน
- `src/services/dashboard.js` — การ์ดสรุปรายหมู่บ้าน
- `src/services/masterData.js` — หน้าข้อมูลพื้นฐาน (แท็บหมู่บ้าน)

---

### 4.2 `project` — โครงการ (ตารางแกนกลาง)

**หน้าที่:** เก็บข้อมูลหัวใจของโครงการ 1 แถว = 1 โครงการ

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `project_id` | `bigint` | PK, identity | รหัสโครงการ |
| `project_name` | `text` | NOT NULL, ต้องไม่ว่าง | ชื่อโครงการ |
| `infra_type_id` | `smallint` | NOT NULL, FK → `infra_type` | ประเภทโครงสร้างพื้นฐาน |
| `village_id` | `bigint` | NOT NULL, FK → `village` | หมู่บ้านที่ตั้งโครงการ |
| `objective` | `text` | NOT NULL, ต้องไม่ว่าง | ปัญหา/ความต้องการ |
| `purpose` | `text` | NULL ได้ (ฟอร์มบังคับกรอก) — เพิ่มด้วย 0015 | วัตถุประสงค์ของโครงการ (แยกจากปัญหา/ความต้องการ) |
| `structure_status` | `text` | NOT NULL, default `ใช้งานได้ปกติ` | สภาพสิ่งก่อสร้าง |
| `progress_status` | `text` | NOT NULL, default `PENDING_APPROVAL` (แอปส่ง `DRAFT` เองเมื่อสร้างโครงการ) | สถานะโครงการ |
| `plan_year` | `integer` | NOT NULL, default ปีปัจจุบัน+543 | ปีเริ่มต้นของแผน |
| `plan_end_year` | `integer` | NULL ได้, ต้อง ≥ `plan_year` | ปีสิ้นสุดของแผน |
| `strategy_id` | `smallint` | NULL ได้, FK → `strategy` | ยุทธศาสตร์เทศบาล |
| `plan_period_id` | `integer` | NULL ได้, FK → `plan_period` | ช่วงปีแผนที่โครงการสังกัด |
| `ranking` | `integer` | NULL ได้, 1–10 | ลำดับโครงการภายในหมู่บ้าน (เลข 1 = ทำก่อน) |
| `proposed_year` | `integer` | NULL ได้, 2400–2700 | ปีที่เสนอแผน (พ.ศ.) — ไม่บังคับ, แยกจากช่วงปีแผน 5 ปี |
| `cancel_reason` | `text` | NULL ได้ | เหตุผลยกเลิก (บังคับเมื่อสถานะ `CANCELLED`) |
| `is_deleted` | `boolean` | NOT NULL, default `false` | ถูกลบแบบ soft delete |
| `created_by` | `uuid` | FK → `user_account.user_id` | ผู้สร้าง |
| `created_at` | `timestamptz` | default `now()` | เวลาสร้าง |
| `updated_at` | `timestamptz` | default `now()` | เวลาอัปเดตล่าสุด |

**กฎที่บังคับใน DB**

- `project_check`: ชื่อโครงการและปัญหา/ความต้องการ (`objective`) ต้องไม่เป็นค่าว่าง
- `purpose` ไม่มี check constraint ใน DB (migration 0015 เพิ่มเฉพาะคอลัมน์) — การบังคับกรอกทำที่ฟอร์มแอดมินทั้ง modal สร้างโครงการและหน้าแก้ไขโครงการ
- `project_progress_status_check`: สถานะต้องเป็น 1 ใน 6 ค่า
  (`DRAFT`, `PENDING_APPROVAL`, `BUDGET_APPROVED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`)
- `project_proposed_year_range_check`: `proposed_year` เป็น NULL หรืออยู่ระหว่าง 2400–2700 (เพิ่มด้วย 0012)
- `project_structure_status_check`: สภาพต้องเป็น 1 ใน 5 ค่า
- `project_check1` / `project_check2`: ถ้าไม่ใช่ `CANCELLED` ต้องไม่มี `cancel_reason`
  และถ้าเป็น `CANCELLED` ต้องมี `cancel_reason`
- `project_plan_end_year_check`: `plan_end_year` ต้องไม่น้อยกว่า `plan_year`
- `project_ranking_range_check`: `ranking` เป็น NULL หรืออยู่ระหว่าง 1–10
  (0007 ตั้งไว้ 1–99 แล้ว 0010 ปรับเป็น 1–10)

** Index**

- PK `project_pkey`
- FK index ตามคอลัมน์ `village_id`, `infra_type_id`, `strategy_id` (Postgres สร้างให้บางส่วนผ่าน constraint)
- `project_ranking_village_unique` — unique **partial** บน
  `(village_id, plan_year, ranking)` เฉพาะแถวที่ `ranking is not null and is_deleted = false`
  → กันลำดับซ้ำภายในหมู่บ้านและช่วงปีเดียวกัน โดยไม่บล็อกโครงการที่ยังไม่ระบุลำดับ
- `project_ranking_lookup_idx` — `(village_id, ranking)` ช่วยเรียง/กรองตามลำดับในหมู่บ้าน

**ใช้โดย** — เกือบทุกไฟล์

- `services/projects.js` (เจ้าหน้าที่): สร้าง/แก้ไข/เปลี่ยนสถานะ/soft delete
- `services/public.js` (ประชาชน): อ่านโครงการที่ไม่ถูกลบ
- `services/dashboard.js`: KPI + ตาราง
- `services/masterData.js`: นับการใช้งานของตัวเลือก
- `services/planPeriods.js`: ดึงช่วงปีแผนจาก `plan_year` / `plan_end_year`
- `services/villages.js`: นับจำนวนโครงการต่อหมู่บ้าน

> **หมายเหตุ:** ไม่มีคอลัมน์รหัสโครงการ (`project_code`) ในตารางนี้
> โค้ดส่วน `nextProjectCode()` ใน `services/projects.js` จึงยังไม่ถูกเรียกใช้จริง
> และ `project.code` ที่ฝั่งเว็บได้มาจะเป็นสตริงว่าง

---

### 4.3 `project_location_budget` — ที่ตั้ง + งบประมาณหลัก

**หน้าที่:** เก็บพิกัด/สถานที่ และวงเงินงบประมาณหลักของโครงการ (1 โครงการมีได้ 1 แถว)

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `project_id` | `bigint` | PK, FK → `project` | 1:1 กับโครงการ |
| `latitude` | `numeric(9,6)` | NULL ได้, ต้องอยู่ −90..90 | ละติจูด |
| `longitude` | `numeric(9,6)` | NULL ได้, ต้องอยู่ −180..180 | ลองจิจูด |
| `location_text` | `text` | NULL ได้ | ชื่อ/รายละเอียดสถานที่ |
| `budget_amount` | `numeric(14,2)` | NULL ได้, ถ้ามีต้อง > 0 | วงเงินงบประมาณ |
| `fiscal_year` | `integer` | NULL ได้, 2400–2700 | ปีงบประมาณที่อนุมัติ |
| `funding_source_id` | `smallint` | NULL ได้, FK → `funding_source` | **เลิกใช้แล้ว** (โค้ดใหม่ใช้ `project_funding_source`) |

**ใช้โดย**

- `services/projects.js` → `upsertProjectLocationBudget()`
- `services/public.js` → แสดงที่ตั้ง/งบฝั่งประชาชน

> **หมายเหตุ:** ตั้งแต่ 2026-12-09 โค้ดไม่อ่าน/เขียน `funding_source_id` ในตารางนี้อีก —
> แหล่งเงินย้ายไปตารางเชื่อม `project_funding_source` ทั้งหมด คอลัมน์เดิมยังอยู่เพื่อรอ drop
> หลัง deploy โค้ดใหม่ผ่านแล้ว

---

### 4.4 `project_plan` — แผนและเวลาดำเนินงาน

**หน้าที่:** เก็บวันที่planned/actual ของโครงการ (1:1 กับ `project`)

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `project_id` | `bigint` PK, FK → `project` | เจ้าของแผน |
| `planned_start` | `date` | วันที่คาดว่าจะเริ่ม |
| `planned_end` | `date` | วันที่คาดว่าจะสิ้นสุด (ต้อง ≥ planned_start) |
| `actual_start` | `date` | วันที่เริ่มจริง (บันทึกตอนกด "เริ่มดำเนินการ") |
| `actual_end` | `date` | วันที่เสร็จจริง (บันทึกตอนกด "เสร็จสิ้น") |
| `"isDelayed"` | `date` | คอลัมน์สำรองสำหรับคำนวณความล่าช้า (ยังไม่ถูกเขียนจากเว็บ) |

**ใช้โดย**

- `services/projects.js` → `upsertProjectPlan()`, `startProject()`, `completeProject()`
- `services/public.js` → แสดงกำหนดการและความคืบหน้า
- `services/dashboard.js` → คำนวณ `delayed` (ปัจจุบันคำนวณฝั่ง JS ไม่ได้อ่านคอลัมน์ `isDelayed`)

---

### 4.5 `project_budget_year` — งบประมาณรายปี

**หน้าที่:** เก็บวงเงินแยกตามปีงบประมาณ (1 โครงการมีหลายปีได้)

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `project_id` | `bigint` | PK (คอมโพสิต), FK → `project` ON DELETE CASCADE | โครงการ |
| `fiscal_year` | `integer` | PK (คอมโพสิต), 2400–2700 | ปีงบประมาณ |
| `amount` | `numeric(14,2)` | NULL ได้, ถ้ามีต้อง > 0 | วงเงินปีนั้น |

**Index:** `project_budget_year_fiscal_year_idx (fiscal_year)`

**ใช้โดย**

- `services/projects.js` → `upsertProjectBudgetYears()` (ลบของเดิมแล้ว insert ใหม่)
- `services/dashboard.js` / `public.js` → แสดงและกรองตามปีงบประมาณ

---

### 4.6 `project_agency` — หน่วยงานผู้รับผิดชอบ (many-to-many)

**หน้าที่:** เชื่อมโครงการกับหน่วยงาน รองรับหลายหน่วยงานต่อโครงการ

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `project_id` | `bigint` | PK (คอมโพสิต), FK → `project` | โครงการ |
| `agency_id` | `smallint` | PK (คอมโพสิต), FK → `agency` | หน่วยงาน |
| `agency_role` | `text` | default `SECONDARY` | `MAIN` / `SECONDARY` |

**Index พิเศษ:** `project_agency_one_main` — unique เฉพาะแถวที่ `agency_role = 'MAIN'`
ทำให้ 1 โครงการมีหน่วยงานหลักได้ไม่เกิน 1 ราย

**ใช้โดย**

- `services/projects.js` → `setProjectAgencies()` (ลบทั้งหมดแล้ว insert ใหม่)
- `services/public.js` → แสดงรายชื่อหน่วยงาน
- `services/masterData.js` → นับจำนวนโครงการที่ใช้หน่วยงานนั้น

---

### 4.6.1 `project_funding_source` — แหล่งเงินหลายรายการ (many-to-many)

**หน้าที่:** เชื่อมโครงการกับแหล่งเงิน รองรับหลายแหล่งต่อโครงการ (สร้างเพิ่มภายหลัง)

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `project_id` | `bigint` | PK (คอมโพสิต), FK → `project` ON DELETE CASCADE | โครงการ |
| `funding_source_id` | `smallint` | PK (คอมโพสิต), FK → `funding_source` | แหล่งเงิน |

**ใช้โดย**

- `services/projects.js` → `setProjectFundingSources()` (ลบทั้งหมดแล้ว insert ใหม่)
- `services/masterData.js` → นับจำนวนโครงการที่ใช้แหล่งเงินนั้น และตรวจก่อนลบ
- `services/dashboard.js` / `public.js` → แสดงชื่อแหล่งเงิน (คั่นด้วย ` / `)

> จำนวนเงินยังใช้ร่วมกันทั้งโครงการ (`budget_amount` + `project_budget_year`) ไม่แยกตามแหล่งเงิน

---

### 4.6.2 `project_external_agency` — หน่วยงานภายนอกที่พิมพ์เอง

**หน้าที่:** เก็บชื่อหน่วยงานภายนอกเป็นข้อความเฉพาะโครงการ (ไม่สร้างแถวใน `agency` master)

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `project_id` | `bigint` | PK (คอมโพสิต), FK → `project` ON DELETE CASCADE | โครงการ |
| `agency_name` | `text` | PK (คอมโพสิต), NOT NULL | ชื่อหน่วยงานภายนอก |

**ใช้โดย**

- `services/projects.js` → `setProjectExternalAgencies()` (ลบทั้งหมดแล้ว insert ใหม่)
- `services/public.js` / `ProjectDocumentView.vue` → แสดงรวมกับหน่วยงานผู้รับผิดชอบ

> กันชื่อซ้ำในโครงการเดียวกันด้วย PK `(project_id, agency_name)` และตัดช่องว่างหัวท้ายก่อนบันทึก

---

### 4.6.3 `project_external_funding_source` — แหล่งเงินอื่น ๆ ที่พิมพ์เอง

**หน้าที่:** เก็บชื่อแหล่งเงินนอกเหนือจากข้อมูลพื้นฐาน `funding_source` เป็นข้อความเฉพาะโครงการ

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `project_id` | `bigint` | PK (คอมโพสิต), FK → `project` ON DELETE CASCADE | โครงการ |
| `source_name` | `text` | PK (คอมโพสิต), NOT NULL | ชื่อแหล่งเงินที่พิมพ์เอง |

**ใช้โดย**

- `services/projects.js` → `setProjectExternalFundingSources()` (ลบทั้งหมดแล้ว insert ใหม่)
- `services/public.js` / `ProjectDocumentView.vue` → แสดงรวมกับแหล่งเงินจากข้อมูลพื้นฐาน

> กันชื่อซ้ำในโครงการเดียวกันด้วย PK `(project_id, source_name)` และตัดช่องว่างหัวท้ายก่อนบันทึก

---

### 4.7 `project_attachment` — ไฟล์แนบ

**หน้าที่:** เก็บ metadata ของไฟล์ที่อัปโหลด (ตัวไฟล์อยู่ใน Storage)

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `attachment_id` | `bigint` | PK, identity | รหัสไฟล์ |
| `project_id` | `bigint` | NOT NULL, FK → `project` | โครงการเจ้าของไฟล์ |
| `doc_type_id` | `smallint` | NOT NULL, FK → `doc_type` | ประเภทเอกสาร |
| `file_name` | `text` | NOT NULL | ชื่อไฟล์เดิม (ภาษาไทยได้) ใช้แสดง/ดาวน์โหลด |
| `file_path` | `text` | NOT NULL | path ใน bucket เช่น `14/9f2c....webp` |
| `uploaded_at` | `timestamptz` | default `now()` | เวลาอัปโหลด |
| `uploaded_by` | `uuid` | FK → `user_account.user_id` | ผู้อัปโหลด |

**หลักการสำคัญ**

- `file_path` เป็น **ASCII/UUID** เพราะ Supabase Storage ไม่รับ key ภาษาไทย
- ชื่อภาษาไทยเก็บใน `file_name`
- เวลาดาวน์โหลดจะขอ signed URL พร้อมส่ง `download = file_name`

**ใช้โดย**

- `services/projects.js` → `uploadProjectAttachment()`, `deleteProjectAttachment()`, `getAttachmentSignedUrl()`
- `services/public.js` → `getPublicAttachmentUrl()`

---

### 4.8 `project_note` — หมายเหตุ / ความคืบหน้า

**หน้าที่:** เก็บบันทึกเพิ่มเติมของโครงการ (append-only: เพิ่มได้อย่างเดียว)

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `note_id` | `bigint` | PK, identity | รหัสหมายเหตุ |
| `project_id` | `bigint` | NOT NULL, FK → `project` | โครงการ |
| `note_type` | `text` | NOT NULL | `UPDATE` / `PROBLEM` / `SOLUTION` |
| `content` | `text` | NOT NULL, ต้องไม่ว่าง | เนื้อหา |
| `created_at` | `timestamptz` | default `now()` | เวลาเขียน |
| `created_by` | `uuid` | FK → `user_account.user_id` | ผู้เขียน |

**ใช้โดย**

- `services/projects.js` → `addProjectNote()`
- `services/public.js` → แสดงหมายเหตุ/เหตุผลยกเลิก

---

## 5. ตารางข้อมูลพื้นฐาน (ตัวเลือกในฟอร์ม)

ตารางกลุ่มนี้มีโครงสร้างคล้ายกัน: `id`, `name`, `is_active`
และถูกจัดการผ่านหน้า **ข้อมูลพื้นฐาน (F10)** โดย `services/masterData.js`

### 5.1 `infra_type` — ประเภทโครงสร้างพื้นฐาน

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `infra_type_id` | `smallint` PK | รหัสประเภท |
| `type_name` | `text` NOT NULL UNIQUE | ชื่อประเภท เช่น ถนนและทางเดิน, ไฟฟ้า/แสงสว่าง |
| `is_active` | `boolean` default true | เปิด/ปิดใช้งาน |

### 5.2 `agency` — หน่วยงานผู้รับผิดชอบ

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `agency_id` | `smallint` PK | รหัสหน่วยงาน |
| `agency_name` | `text` NOT NULL UNIQUE | ชื่อหน่วยงาน |
| `agency_type` | `text` NOT NULL default `EXTERNAL` | `OPTH` (อปท.) / `EXTERNAL` (ภายนอก) |
| `is_active` | `boolean` default true | เปิด/ปิดใช้งาน |

### 5.3 `funding_source` — แหล่งเงิน

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `funding_source_id` | `smallint` PK | รหัสแหล่งเงิน |
| `source_name` | `text` NOT NULL UNIQUE | ชื่อแหล่งเงิน |
| `is_active` | `boolean` default true | เปิด/ปิดใช้งาน |

### 5.4 `strategy` — ยุทธศาสตร์เทศบาล

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `strategy_id` | `smallint` PK | รหัสยุทธศาสตร์ |
| `strategy_name` | `text` NOT NULL UNIQUE | ชื่อยุทธศาสตร์ |
| `is_active` | `boolean` default true | เปิด/ปิดใช้งาน |

### 5.5 `doc_type` — ประเภทเอกสารแนบ

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `doc_type_id` | `smallint` PK | รหัสประเภทเอกสาร |
| `doc_type_name` | `text` NOT NULL UNIQUE | ชื่อ เช่น ปร.4, ปร.5, ภาพถ่ายก่อนทำ |
| `is_active` | `boolean` default true | เปิด/ปิดใช้งาน |

> `doc_type` ไม่มีหน้าจัดการในเมนู (!) แต่ถูกใช้ใน dropdown ตอนอัปโหลดไฟล์
> ผ่าน `services/lookups.js → fetchDocTypeOptions()`

---

## 6. ตารางผู้ใช้และสิทธิ์

### 6.1 `role` — บทบาท

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `role_id` | `smallint` PK | รหัสบทบาท |
| `role_name` | `text` NOT NULL UNIQUE | ชื่อบทบาท (ปัจจุบันมี `ADMIN`) |
| `description` | `text` | คำอธิบาย |
| `is_active` | `boolean` default true | เปิด/ปิดบทบาท |

### 6.2 `user_account` — บัญชีเจ้าหน้าที่

| คอลัมน์ | ชนิด | ข้อกำหนด | ความหมาย |
|---|---|---|---|
| `user_id` | `uuid` | PK, FK → `auth.users(id)` ON DELETE RESTRICT | อ้างผู้ใช้ Supabase Auth |
| `username` | `text` | NOT NULL UNIQUE | ชื่อผู้ใช้ |
| `display_name` | `text` | NOT NULL | ชื่อที่แสดง |
| `role_id` | `smallint` | NOT NULL, FK → `role` | บทบาท |
| `is_active` | `boolean` | default true | เปิด/ปิดบัญชี |
| `must_change_password` | `boolean` | default true | บังคับเปลี่ยนรหัสผ่านครั้งแรก |
| `created_at` | `timestamptz` | default now() | เวลาสร้าง |

**ความสัมพันธ์:**

```
auth.users (Supabase) 1 ─── 1 user_account ─── N role
```

**ใช้โดย**

- `services/auth.js` → `fetchAdminProfile()` อ่านโปรไฟล์ + role
- `store/auth.js` → เก็บ session/profile และตัดสินสิทธิ์
- `router/index.js` → guard ตรวจ `isAdmin`

> การล็อกอินจริงทำที่ **Supabase Auth** (`auth.users`) ส่วน `user_account`
> เป็นตารางโปรไฟล์/สิทธิ์ที่ผูกกับ user id

---

## 7. ตารางเสริม / ตารางที่ใช้งานบางส่วน

### 7.1 `plan_period` — ช่วงปีแผน

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `plan_period_id` | `smallint` PK | รหัสช่วงแผน (แอปสร้างจาก max+1) |
| `plan_start_year` | `integer` | ปีเริ่ม (2400–2700) |
| `plan_end_year` | `integer` | ปีสิ้นสุด (≥ ปีเริ่ม) |
| `is_active` | `boolean` | ไม่ได้ใช้ตัดสินแผนปัจจุบันแล้ว (เก็บไว้ตาม schema เดิม) |
| `created_at` | `timestamptz` | เวลาสร้าง |

**Index พิเศษ**

- `plan_period_one_active` — มีแถวที่ `is_active = true` ได้เพียงแถวเดียว (แถวใหม่ตั้ง `false` เสมอ)
- `plan_period_year_unique (plan_start_year, plan_end_year)`

**สถานะการใช้งาน:** ✅ **ใช้งานจริง**
- หน้าข้อมูลพื้นฐาน `/admin/master-data/plan-periods` เพิ่ม/แก้/ลบช่วงปี
- ฟอร์มสร้าง/แก้ไขโครงการและตัวกรองอ่านช่วงปีจากตารางนี้
- ลบไม่ได้ถ้ามีโครงการ (`project.plan_year` อยู่ในช่วง) อ้างอิงอยู่
- โครงการที่บันทึกไว้ก่อนตั้งค่าช่วงปีจะแสดงตัวเลือก "(ค่าเดิม)" ในฟอร์มเพื่อไม่ให้ข้อมูลหาย

---

### 7.2 `project_code_counter` — ตัวนับรหัสโครงการ

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `plan_year` | `integer` PK | ปี พ.ศ. |
| `last_no` | `integer` default 0 | ลำดับล่าสุดของปีนั้น |

**สถานะการใช้งาน:** ⚠️ มีฟังก์ชัน `nextProjectCode()` ใน `services/projects.js`
ที่อ่าน/เขียนตารางนี้ แต่ **ไม่ถูกเรียกจากที่ใด** และตาราง `project` ไม่มีคอลัมน์เก็บรหัส
จึงยังไม่เกิดผลจริง — เป็นโค้ด/ตารางที่รอต่อยอด

---

### 7.3 `audit_log` — บันทึกการเปลี่ยนแปลงระดับฐานข้อมูล

| คอลัมน์ | ชนิด | ความหมาย |
|---|---|---|
| `audit_id` | `bigint` PK | รหัส log |
| `occurred_at` | `timestamptz` default now() | เวลาเกิดเหตุการณ์ |
| `table_name` | `text` NOT NULL | ตารางที่เปลี่ยน |
| `table_label` | `text` | ชื่อไทยของตาราง |
| `record_id` | `text` | id ของแถวที่เปลี่ยน |
| `action` | `text` NOT NULL | `CREATE` / `DELETE` / `SOFT_DELETE` / `RESTORE` |
| `actor_id` | `uuid` | ผู้ทำ (จาก `auth.uid()`) |
| `summary` | `text` | ข้อความสรุปภาษาไทย |
| `old_data` | `jsonb` | ข้อมูลก่อนเปลี่ยน |
| `new_data` | `jsonb` | ข้อมูลหลังเปลี่ยน |

**Index**

- `audit_log_occurred_at_idx (occurred_at DESC)`
- `audit_log_table_record_idx (table_name, record_id)`

**ความปลอดภัย**

- เปิด RLS
- `REVOKE ALL` จาก `anon` และ `authenticated`
- ไม่มี policy ใด ๆ → เว็บ/API อ่านไม่ได้ ต้องดูผ่าน Supabase Dashboard เท่านั้น

**สถานะการใช้งาน:** เขียนอัตโนมัติด้วย trigger (ดูข้อ 8) — **ไม่แสดงบนเว็บ**

> **สำคัญ:** ฟังก์ชัน `audit_log_row()` จะบันทึกเฉพาะ
> `INSERT`, `DELETE` และ `UPDATE` ที่เกี่ยวกับ `is_deleted` (soft delete / restore)
> การแก้ไขข้อมูลทั่วไป (UPDATE ปกติ) จะ **ไม่** ถูกบันทึก

---

## 8. ฟังก์ชันและ Trigger

### 8.1 `public.is_admin()`

```sql
CREATE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  select exists (
    select 1
    from public.user_account u
    join public.role r on r.role_id = u.role_id
    where u.user_id = auth.uid()
      and u.is_active = true
      and r.is_active = true
      and r.role_name = 'ADMIN'
  );
$$;
```

**หน้าที่:** ตรวจว่าผู้ใช้ที่ล็อกอินอยู่เป็นแอดมินที่ยังใช้งานหรือไม่
ใช้ใน policy `admin_all` ของทุกตาราง

- เป็น `SECURITY DEFINER` → อ่าน `user_account`/`role` ได้แม้ RLS ปิด
- ฝั่งเว็บมี logic ซ้ำใน `services/auth.js → hasAdminRole()` เพื่อซ่อน UI

### 8.2 `public.audit_log_row()`

**หน้าที่:** ฟังก์ชัน trigger กลางสำหรับเขียน `audit_log`
รับ argument 3 ตัวจาก trigger:

1. ชื่อคอลัมน์ PK
2. ชื่อคอลัมน์ที่ใช้เป็น label
3. ชื่อไทยของตาราง

**พฤติกรรม**

| เหตุการณ์ | action ที่บันทึก |
|---|---|
| INSERT | `CREATE` |
| DELETE | `DELETE` |
| UPDATE ที่เปลี่ยน `is_deleted` จาก false → true | `SOFT_DELETE` |
| UPDATE ที่เปลี่ยน `is_deleted` จาก true → false | `RESTORE` |
| UPDATE อื่น ๆ | ไม่บันทึก |

### 8.3 Trigger ทั้ง 6 ตัว

| Trigger | ตาราง | ฟังก์ชัน |
|---|---|---|
| `audit_project` | `project` | `audit_log_row('project_id','project_name','โครงการ')` |
| `audit_village` | `village` | `audit_log_row('village_id','village_name','หมู่บ้าน')` |
| `audit_agency` | `agency` | `audit_log_row('agency_id','agency_name','หน่วยงาน')` |
| `audit_funding_source` | `funding_source` | `audit_log_row('funding_source_id','source_name','แหล่งเงิน')` |
| `audit_infra_type` | `infra_type` | `audit_log_row('infra_type_id','type_name','ประเภทโครงสร้างพื้นฐาน')` |
| `audit_strategy` | `strategy` | `audit_log_row('strategy_id','strategy_name','ยุทธศาสตร์')` |

> ตารางลูกของโครงการ (`project_attachment`, `project_budget_year`, `project_note`,
> `project_plan`, `project_location_budget`, `project_agency`) **ไม่มี** audit trigger

---

## 9. Row Level Security (RLS)

**ทุกตารางใน schema `public` เปิด RLS**

### 9.1 Policy หลัก

| Policy | ตาราง | ใคร | เงื่อนไข |
|---|---|---|---|
| `admin_all` | ข้อมูลพื้นฐาน + โครงการ + ตารางลูก + `role` + `user_account` | `authenticated` | `is_admin()` |
| `admin_all_budget_year` | `project_budget_year` | `authenticated` | `is_admin()` |
| `admin_all_plan_period` | `plan_period` | `authenticated` | `is_admin()` |
| `admin_all_strategy` | `strategy` | `authenticated` | `is_admin()` |
| `admin_delete_*` | ข้อมูลพื้นฐานบางตาราง | `authenticated` | `is_admin()` (policy สำหรับ DELETE) |

### 9.2 Policy ฝั่งประชาชน (อ่านอย่างเดียว)

| ตาราง | Policy | เงื่อนไข |
|---|---|---|
| `village` | `public_read` | `is_active = true` |
| `project` | `public_read` | `is_deleted = false` |
| `project_agency` | `public_read` | โครงการไม่ถูกลบ และหมู่บ้านยัง active |
| `project_funding_source` | `public_read` | อยู่ในโครงการที่ไม่ถูกลบ |
| `project_external_agency` | `public_read` | อยู่ในโครงการที่ไม่ถูกลบ |
| `project_external_funding_source` | `public_read` | อยู่ในโครงการที่ไม่ถูกลบ |
| `project_location_budget` | `public_read` | โครงการไม่ถูกลบ และหมู่บ้านยัง active |
| `project_note` | `public_read` | อยู่ในโครงการที่ไม่ถูกลบ |
| `project_plan` | `public_read` | อยู่ในโครงการที่ไม่ถูกลบ |
| `agency`, `infra_type`, `strategy` | `public_read` | `is_active = true` |
| `plan_period` | `public_read_plan_period` | อ่านได้ทั้งหมด |

### 9.3 ⚠️ Policy ที่กว้างเกิน (ข้อควรระวัง)

backup มี policy ชุดหนึ่งที่ให้อ่านได้ **ทั้งหมด** (`USING (true)`) ซ้อนอยู่ด้วย:

- `"public read project"` → `USING (true)`
- `"public read attachment"` → `USING (true)`
- `"public read budget year"` → `USING (true)`
- `"public read location budget"` → `USING (true)`
- `"public read note"` → `USING (true)`
- `"public read plan"` → `USING (true)`
- `"public read project agency"` → `USING (true)`
- `"public read strategy"`/`"public read village"`/`"public read agency"`/`"public read infra type"`/`"public read doc type"` → `USING (true)`

**ผลลัพธ์:** PostgreSQL รวม policy แบบ **OR** ดังนั้น policy `USING (true)`
จะทำให้เงื่อนไขกรองของ `public_read` ไม่มีผล — ผู้ใช้ anon ที่ยิง API ตรง
สามารถอ่านโครงการที่ soft delete แล้ว หรือหมู่บ้านที่ปิดใช้งานได้

**ฝั่งเว็บยังกรองเอง** (`public.js` ใส่ `.eq('is_deleted', false)` / `.eq('is_active', true)`)
แต่ถ้าต้องการความปลอดภัยจริง ควรพิจารณาลบ policy ชุด `USING (true)` ที่ไม่จำเป็นออก
หรือแก้ให้ตรงกับเงื่อนไขที่ต้องการ

> เอกสารนี้ "บันทึกตามจริง" จาก backup — ยังไม่ได้แก้ policy ในฐานข้อมูล

### 9.4 `audit_log`

- เปิด RLS
- `REVOKE ALL ON public.audit_log FROM anon, authenticated`
- ไม่มี policy → เข้าถึงผ่าน API ไม่ได้เลย

---

## 10. Storage (ไฟล์แนบ)

### 10.1 Bucket

| ค่า | รายละเอียด |
|---|---|
| ชื่อ bucket | `project-docs` |
| Public | `false` (private) |
| โครงสร้าง path | `<project_id>/<uuid>.<ext>` |

### 10.2 Policy ของ `storage.objects`

| Policy | ใคร | สิทธิ์ | เงื่อนไข |
|---|---|---|---|
| `admin_all_project_docs` | `authenticated` | ALL | bucket = `project-docs` และ `is_admin()` |
| `admin_storage_all` | `authenticated` | ALL | เหมือนกัน (policy ซ้ำ) |
| `"public read project docs"` | `anon`, `authenticated` | SELECT | bucket = `project-docs` |

> policy อ่านสาธารณะอนุญาตให้อ่านไฟล์ทุกไฟล์ใน bucket
> แม้ไฟล์นั้นจะผูกกับโครงการที่ถูกลบแล้ว — ควรพิจารณาในอนาคต

### 10.3 การทำงานฝั่งเว็บ

1. อัปโหลด: สร้าง storage key เป็น UUID ล้วน + นามสกุล แล้วเก็บชื่อเดิมใน `file_name`
2. แสดง/ดาวน์โหลด: ขอ **signed URL** (มีอายุ) พร้อม `download` เป็นชื่อไฟล์เดิม
3. ลบ: ลบ object ใน Storage + ลบแถวใน `project_attachment`

---

## 11. สรุป: ตารางไหนถูกใช้ที่หน้าไหน

| ตาราง | หน้าจอ/บริการที่ใช้ |
|---|---|
| `village` | หน้าเลือกหมู่บ้าน (public), หน้าหมู่บ้าน, ข้อมูลพื้นฐาน, แดชบอร์ด, dropdown ฟอร์ม |
| `project` | แดชบอร์ด, จัดการโครงการ, ฟอร์มโครงการ, รายละเอียดโครงการ (public), ค้นหา |
| `project_location_budget` | ฟอร์มโครงการ (แท็บพื้นที่/งบ), รายละเอียดโครงการ, นับการใช้แหล่งเงิน |
| `project_plan` | ฟอร์มโครงการ (แท็บแผน), ปุ่มเริ่ม/เสร็จสิ้น, หน้ารายละเอียด |
| `project_budget_year` | ฟอร์มโครงการ, ตัวกรองปีงบประมาณ, แดชบอร์ด |
| `project_agency` | ฟอร์มโครงการ, หน้ารายละเอียด, นับการใช้หน่วยงาน |
| `project_attachment` | ฟอร์มโครงการ (แท็บเอกสาร), หน้ารายละเอียด, ดาวน์โหลด |
| `project_note` | ฟอร์มโครงการ (หมายเหตุ), หน้ารายละเอียด |
| `infra_type` | dropdown ฟอร์ม, ข้อมูลพื้นฐาน |
| `agency` | dropdown ฟอร์ม, ข้อมูลพื้นฐาน |
| `funding_source` | dropdown ฟอร์ม, ข้อมูลพื้นฐาน |
| `strategy` | dropdown ฟอร์ม, ข้อมูลพื้นฐาน, แดชบอร์ด (กรองยุทธศาสตร์) |
| `doc_type` | dropdown ตอนอัปโหลดไฟล์ |
| `role`, `user_account` | Login / ตรวจสิทธิ์ |
| `audit_log` | ไม่แสดงบนเว็บ (ดูผ่าน Supabase Dashboard) |
| `plan_period` | ใช้กำหนดตัวเลือก "ช่วงปีแผน" ในฟอร์ม/ตัวกรอง (หน้าข้อมูลพื้นฐาน) |
| `project_code_counter` | ยังไม่ถูกเรียกใช้จริง |

---

## 12. ตัวอย่าง Query ที่ใช้บ่อย

### 12.1 หมู่บ้านทั้งหมดพร้อมจำนวนโครงการ (ไม่นับที่ถูกลบ)

```sql
select v.village_id,
       v.village_name,
       v.moo_no,
       v.subdistrict,
       count(p.project_id) as project_count
from public.village v
left join public.project p
  on p.village_id = v.village_id
 and p.is_deleted = false
where v.is_active = true
group by v.village_id, v.village_name, v.moo_no, v.subdistrict
order by v.subdistrict, v.moo_no;
```

### 12.2 สรุปงบประมาณและจำนวนโครงการตามสถานะ

```sql
select p.progress_status,
       count(*)                       as project_count,
       coalesce(sum(b.budget_amount), 0) as total_budget
from public.project p
left join public.project_location_budget b on b.project_id = p.project_id
where p.is_deleted = false
group by p.progress_status;
```

### 12.3 งบประมาณรายปีของโครงการหนึ่ง

```sql
select fiscal_year, amount
from public.project_budget_year
where project_id = 14
order by fiscal_year;
```

### 12.4 โครงการที่ยังไม่มีงบประมาณ

```sql
select p.project_id, p.project_name
from public.project p
left join public.project_location_budget b on b.project_id = p.project_id
where p.is_deleted = false
  and (b.budget_amount is null or b.budget_amount <= 0);
```

### 12.5 ดู audit log ล่าสุด (รันใน Supabase SQL Editor)

```sql
select occurred_at, table_name, action, summary, actor_id
from public.audit_log
order by occurred_at desc
limit 50;
```

### 12.6 โครงการที่ถูกลบแบบ soft delete

```sql
select project_id, project_name, updated_at
from public.project
where is_deleted = true
order by updated_at desc;
```

---

## 13. ข้อควรระวังและสิ่งที่ควรปรับปรุง

| # | เรื่อง | รายละเอียด | ผลกระทบ |
|---|---|---|---|
| 1 | Policy `USING (true)` ซ้อน | หลายตารางมี policy อ่านทั้งหมด ทำให้ตัวกรอง `is_deleted`/`is_active` ไม่มีผลกับ API ตรง | ข้อมูลที่ลบ/ปิดใช้งานอาจรั่วผ่าน API |
| 2 | Storage อ่านสาธารณะ | `"public read project docs"` เปิดให้ anon อ่านทุกไฟล์ใน bucket | ไฟล์ของโครงการที่ลบยังเข้าถึงได้ |
| 3 | `plan_period` ใช้งานแล้ว | ใช้กำหนด dropdown/ตัวกรองช่วงปีแผน และบล็อกการลบถ้ามีโครงการใช้ | ต้องตั้งค่าช่วงปีแผนก่อนสร้างโครงการ |
| 4 | `project_code_counter` ค้าง | มีฟังก์ชันแต่ไม่ถูกเรียก และไม่มีคอลัมน์เก็บรหัส | ฟีเจอร์รหัสโครงการยังไม่สมบูรณ์ |
| 5 | ~~แหล่งเงินรายการเดียว~~ | แก้แล้วด้วย `project_funding_source` (2026-12-09) | คอลัมน์เดิม `project_location_budget.funding_source_id` รอ drop หลัง deploy |
| 6 | Audit เฉพาะบางเหตุการณ์ | UPDATE ปกติไม่ถูก log | ไม่เห็นประวัติการแก้ไขทั่วไป |
| 7 | `"isDelayed"` เป็น date | ชื่อคอลัมน์มีอักษรใหญ่และเป็นวันที่ ไม่ใช่ boolean | เข้าใจผิดง่าย / ยังไม่ถูกใช้ |
| 8 | `updated_at` ไม่มี trigger | ค่าจะเปลี่ยนเมื่อโค้ดส่งค่าเองเท่านั้น | เวลาอัปเดตอาจไม่ตรงจริง |
| 9 | ไม่มี FK cascade บางตาราง | `project_agency`, `project_attachment`, `project_note`, `project_plan`, `project_location_budget` | ลบโครงการจริงต้องลบลูกเอง (ปัจจุบันใช้ soft delete) |

> เอกสารนี้ไม่แก้ฐานข้อมูลใด ๆ — เป็นการอธิบายสถานะจริงเพื่อใช้ตัดสินใจก่อนปรับปรุง

---

## 14. ภาคผนวก: ข้อมูลตั้งต้นใน backup

ณ วันที่อัปเดต **11 ธันวาคม 2569 (backup v2)** มีข้อมูลดังนี้

| ตาราง | จำนวนแถว | หมายเหตุ |
|---|---|---|
| `village` | 7 | backup v2 วันที่ 11 ธ.ค. (ปัจจุบันมี 13 หมู่บ้านหลัง 0014) |
| `project` | 5 | รวมที่ soft delete 1 รายการ |
| `project_agency` | 7 | |
| `project_attachment` | 5 | |
| `project_budget_year` | 0 | อ่านด้วย anon key ไม่ได้ จึงไม่มีในไฟล์ v2 |
| `project_location_budget` | 5 | |
| `project_note` | 3 | |
| `project_plan` | 4 | |
| `project_funding_source` | 4 | ตารางใหม่ |
| `project_external_agency` | 1 | ตารางใหม่ |
| `project_external_funding_source` | 1 | ตารางใหม่ |
| `agency` | 9 | |
| `doc_type` | 5 | |
| `funding_source` | 2 | ใช้ข้อมูล 3 ธ.ค. (อ่านสดไม่ได้) |
| `infra_type` | 3 | |
| `strategy` | 6 | |
| `plan_period` | 2 | |
| `role` | 1 (`ADMIN`) | ใช้ข้อมูล 3 ธ.ค. |
| `user_account` | 1 | ใช้ข้อมูล 3 ธ.ค. |
| `audit_log` | 1 (ตัวอย่าง) | ใช้ข้อมูล 3 ธ.ค. |

**ข้อมูลพื้นฐานที่มีให้แล้ว**

- ประเภทโครงสร้างพื้นฐาน: ไฟฟ้า/แสงสว่าง, ถนนและทางเดิน, การประปา
- แหล่งเงิน: เงินสะสม, งบประมาณรายจ่ายประจำปี
- ยุทธศาสตร์ 6 ด้าน (สาธารณสุข, เศรษฐกิจ/ท่องเที่ยว, โครงสร้างพื้นฐาน, สังคม/การศึกษา, ทรัพยากรธรรมชาติ, การเมืองการบริหาร)
- ประเภทเอกสาร: ปร.4, ปร.5, เอกสารอื่นๆ, ภาพถ่ายก่อนทำ, ภาพถ่ายหลังทำ
- หน่วยงาน: สำนักปลัด, งานการศึกษา, งานพัฒนาชุมชน, งานป้องกันฯ, กองสาธารณสุข ฯลฯ

> ข้อมูลจริงบน Supabase อาจมีมากกว่านี้หากมีการเพิ่มหลังวันที่สำรอง
> — ให้ยึดฐานข้อมูลจริงเป็นหลัก และทำ `pg_dump` ใหม่ถ้าต้องการความครบถ้วน 100%
> (ดู `panchumchun_restore_README.md` ข้อ 7)
