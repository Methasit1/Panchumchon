# เอกสารอธิบายโครงสร้างโปรเจกต์ — ระบบแผนชุมชน

> เอกสารนี้พาทำความเข้าใจทั้งโปรเจกต์ตั้งแต่ "เว็บนี้คืออะไร ใครใช้" ไปจนถึง
> "ไฟล์แต่ละไฟล์ทำหน้าที่อะไร" และ "ข้อมูลไหลจากหน้าจอลงฐานข้อมูลอย่างไร"
> เหมาะสำหรับคนที่เพิ่งเข้ามาดูแลโค้ด หรือต้องส่งมอบงานต่อ
>
> **ปรับปรุงล่าสุด:** 28 ธันวาคม 2569 — `main` = `title` = `23d5072` (สรุปงานหน้า public + ฟิลด์ `purpose` + scrollBehavior)

---

## สารบัญ

1. [โปรเจกต์นี้คืออะไร](#1-โปรเจกต์นี้คืออะไร)
2. [ฟีเจอร์ที่มีในระบบ](#2-ฟีเจอร์ที่มีในระบบ)
3. [เทคโนโลยีที่ใช้](#3-เทคโนโลยีที่ใช้)
4. [วิธีติดตั้งและรัน](#4-วิธีติดตั้งและรัน)
5. [โครงสร้างโฟลเดอร์โดยรวม](#5-โครงสร้างโฟลเดอร์โดยรวม)
6. [อธิบายไฟล์ทั้งหมด](#6-อธิบายไฟล์ทั้งหมด)
7. [เส้นทาง (Routes) และสิทธิ์การเข้า](#7-เส้นทาง-routes-และสิทธิ์การเข้า)
8. [ลำดับการทำงานของข้อมูล (Data Flow)](#8-ลำดับการทำงานของข้อมูล-data-flow)
9. [ระบบธีม 3 โหมด](#9-ระบบธีม-3-โหมด)
10. [ระบบตรวจเวอร์ชัน / แบนเนอร์โหลดใหม่](#10-ระบบตรวจเวอร์ชัน--แบนเนอร์โหลดใหม่)
11. [ธรรมเนียมการเขียนโค้ด และวิธีเพิ่มฟีเจอร์](#11-ธรรมเนียมการเขียนโค้ด-และวิธีเพิ่มฟีเจอร์)
12. [ข้อจำกัดที่ยังมีอยู่](#12-ข้อจำกัดที่ยังมีอยู่)
13. [Checklist ก่อน deploy](#13-checklist-ก่อน-deploy)
14. [เอกสารที่เกี่ยวข้อง](#14-เอกสารที่เกี่ยวข้อง)

---

## 1. โปรเจกต์นี้คืออะไร

**ระบบแผนชุมชนเทศบาลตำบลเชียงม่วน** เป็นเว็บแอปพลิเคชัน 2 ฝั่งในโปรเจกต์เดียว

| ฝั่ง | ใครใช้ | ต้องล็อกอิน? | ทำอะไรได้ |
|---|---|---|---|
| **ประชาชน (Public)** | ประชาชนทั่วไป | ไม่ต้อง | ดูรายชื่อหมู่บ้าน, ดูโครงการทั้งหมด, ดูรายละเอียด/ความคืบหน้า/ไฟล์แนบ |
| **เจ้าหน้าที่ (Admin)** | เจ้าหน้าที่เทศบาล | ต้อง (role `ADMIN`) | จัดการหมู่บ้าน, โครงการ, งบประมาณ, ไฟล์แนบ, ข้อมูลพื้นฐาน |

**เป้าหมาย:** ทำให้ข้อมูลแผนงาน/โครงสร้างพื้นฐานรายหมู่บ้านโปร่งใส ประชาชนตรวจสอบได้
และเจ้าหน้าที่มีเครื่องมือบันทึก/ติดตามสถานะโครงการอย่างเป็นระบบ

---

## 2. ฟีเจอร์ที่มีในระบบ

### ฝั่งประชาชน
- หน้าแรก `/` แบบ landing page: แบนเนอร์ (ไม่มีกล่องตัวเลข), การ์ดหมู่บ้าน 13 แห่งจัดกลุ่มตามตำบล, เกี่ยวกับแผนชุมชน (`#about`), ผลงานในชุมชน (ไม่มี section แผนที่หมู่บ้านแล้ว)
- Header ฝั่งประชาชน: โลโก้/ชื่อระบบ + เมนู “ดูกราฟ” + ปุ่มเปลี่ยนธีม
- หน้าโครงการรายหมู่บ้าน (dropdown เลือกหมู่บ้าน, กรองค้นหา/ช่วงปีแผน/สถานะ, ตารางเรียงตามลำดับโครงการ, แผนที่ตำแหน่งโครงการ — ปักหมุดเฉพาะโครงการที่ผ่านตัวกรองและมีพิกัด เลื่อน/ซูมได้ แต่หมุดกดไม่ได้)
- หน้ารายละเอียดโครงการ: จัดแนวตั้ง `ข้อมูลโครงการ` → `งบประมาณและแผนการดำเนินงาน` → `ภาพก่อน–หลังปรับปรุง`
  - ข้อมูลโครงการเรียง: สถานะโครงการ, ปีที่เสนอแผน, หน่วยงานผู้รับผิดชอบ, ยุทธศาสตร์, แหล่งเงิน, ประเภทโครงสร้างพื้นฐาน, ปัญหา/ความต้องการ, วัตถุประสงค์, ที่ตั้ง/แผนที่ (OSM + Google Maps)
  - แสดงการ์ดสรุปงบประมาณ/ช่วงปีแผน/ปีงบประมาณที่อนุมัติ, งบประมาณรายปี, แผนการดำเนินงาน
- หน้าสถิติและภาพรวม `/public/statistics` (ตัวกรองแผน/ปี/หมู่บ้าน/สถานะ, KPI, กราฟ, สรุปรายหมู่บ้าน — ไม่มีปุ่มกลับหน้าแรก)
- เรียงโครงการตามหมู่บ้าน → **ลำดับโครงการ** และแสดงป้าย "ลำดับที่ N"
- ธีมสว่าง/มืด/ตามระบบ (ครอบคลุมทุกหน้า รวมกราฟ/แผนที่)
- Responsive รองรับมือถือ (หน้าแรกมีแท็บเลือกตำบล + การ์ด 3 คอลัมน์; พื้นหลังเต็มจอคอม เนื้อหากึ่งกลาง)

### ฝั่งเจ้าหน้าที่
- Login ด้วยอีเมล/รหัสผ่าน (Supabase Auth) + ตรวจ role `ADMIN`
- ตั้งรหัสผ่านใหม่จากลิงก์อีเมล (`/reset-password`)
- แดชบอร์ด: KPI, ตัวกรองแผน/ปี/หมู่บ้าน/สถานะ/ค้นหา, ตารางโครงการ (คอลัมน์ "ลำดับ" + "ปีที่เสนอแผน (พ.ศ.)" + ตัวเลือก "เรียงตาม"), การ์ดสรุปรายหมู่บ้าน (5 สถานะ + วงเงินแยกสถานะ)
- กดการ์ดหมู่บ้าน → เปิดหน้าจัดการโครงการพร้อมกรองหมู่บ้านนั้น
- จัดการโครงการ: การ์ด, สร้าง (เริ่มเป็นฉบับร่าง), แก้ไข, ยืนยันฉบับร่าง (บรรจุแผนพัฒนาท้องถิ่น), อนุมัติงบประมาณ, เริ่มดำเนินการ, ดำเนินการเสร็จสิ้น, ยกเลิก, soft delete เฉพาะฉบับร่าง
- กำหนด **ลำดับโครงการ** 1–10 ต่อหมู่บ้าน + ช่วงปีแผน (ไม่บังคับ, ห้ามซ้ำ)
- ฟอร์มโครงการ 4 ส่วน: ข้อมูลหลัก / พื้นที่+งบ / แผนดำเนินงาน / เอกสารแนบ + หมายเหตุ
- อัปโหลดไฟล์ชื่อภาษาไทย, ดูตัวอย่าง, ดาวน์โหลดด้วยชื่อเดิม
- จัดการหมู่บ้าน (เพิ่ม/แก้ไข/เปิด-ปิด/ลบเมื่อไม่มีโครงการ)
- ข้อมูลพื้นฐาน 6 ชนิด: ช่วงปีแผน, หมู่บ้าน, ประเภทโครงสร้างพื้นฐาน, หน่วยงาน, แหล่งเงิน, ยุทธศาสตร์
- ซ่อนฉบับร่างจากฝั่งประชาชน และไม่นับในแดชบอร์ด/สถิติ
- Sidebar พับได้ + จำสถานะ, ธีม 3 โหมด, แบนเนอร์แจ้งเมื่อมี deploy ใหม่

---

## 3. เทคโนโลยีที่ใช้

| ส่วน | เทคโนโลยี | เวอร์ชัน |
|---|---|---|
| Frontend framework | Vue 3 (Composition API, `<script setup>`) | ^3.5.46 |
| Router | Vue Router | ^5.5.1 |
| Build tool | Vite | ^8.3.8 |
| CSS | Tailwind CSS + `@tailwindcss/vite` | ^4.3.5 |
| Backend / DB / Auth / Storage | Supabase (`@supabase/supabase-js`) | ^2.119.2 |
| Runtime | Node.js | 22.x |
| Hosting | Vercel (static + rewrite) | — |
| ภาษา | JavaScript (ไม่มี TypeScript) | — |

**ไม่มี** ระบบ state management ภายนอก (ใช้ ref/computed + store อย่างง่าย)
**ไม่มี** ชุดทดสอบอัตโนมัติ (unit/e2e) ในโปรเจกต์

---

## 4. วิธีติดตั้งและรัน

### 4.1 สิ่งที่ต้องมี
- Node.js 22 (ดู `.nvmrc`)
- บัญชี Supabase + project ที่รัน schema แล้ว

### 4.2 ตั้งค่า environment

สร้าง `.env.local` ที่ root (ไฟล์นี้ไม่ถูก commit)

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

ตัวอย่างอยู่ใน `.env.example`

### 4.3 คำสั่ง

```bash
npm install
npm run dev       # dev server (Vite)
npm run build     # build ลง dist/
npm run preview   # เปิด preview ของ build
```

### 4.4 Deploy

- Vercel ตั้ง framework = Vite, build = `npm run build`, output = `dist`
- `vercel.json` rewrite ทุก path ไป `index.html` เพื่อให้ Vue Router (history mode) ทำงาน
- Vercel ตั้ง env 2 ตัวเดียวกับ `.env.local`
- **deploy จาก branch `main`**

### 4.5 ฐานข้อมูล

ดูรายละเอียดทั้งหมดที่ [`docs/DATABASE.md`](./DATABASE.md)
ไฟล์ SQL migration (`supabase/migrations/`) และสคริปต์บำรุงรักษา **ไม่ถูกเก็บใน repo**
(อยู่ในเครื่องผู้ดูแลเท่านั้น) — ลำดับการรันดูที่ [`docs/SQL_MIGRATIONS.md`](./SQL_MIGRATIONS.md)
ส่วนไฟล์ schema หลัก/ไฟล์รวมรุ่นแรก **ไม่เก็บใน repo** — project ใหม่ให้ใช้
`panchumchun_full_backup.pgsql` ฉบับ v2 บนเครื่องผู้ดูแล

---

## 5. โครงสร้างโฟลเดอร์โดยรวม

```
Panchumchon/
├─ docs/                      เอกสาร (ไฟล์นี้ + DATABASE.md + BRANCHES.md + SQL_MIGRATIONS.md)
├─ src/
│  ├─ main.js                 จุดเริ่มแอป
│  ├─ App.vue                 layout กลาง + header ฝั่งประชาชน
│  ├─ router/index.js         เส้นทางทั้งหมด + guard สิทธิ์
│  ├─ store/auth.js           สถานะ login (session/profile/isAdmin)
│  ├─ services/               คุยกับ Supabase (แยกตามโดเมน)
│  ├─ Admin/
│  │  ├─ layouts/             AdminLayout (header + sidebar)
│  │  ├─ views/               หน้าจอฝั่งเจ้าหน้าที่
│  │  └─ components/          คอมโพเนนต์เฉพาะ admin
│  ├─ Public/
│  │  ├─ views/               หน้าจอฝั่งประชาชน (หน้าแรก/รายหมู่บ้าน/รายละเอียด + หน้าที่ซ่อนไว้)
│  │  └─ components/          แผนที่ Leaflet (อ่านอย่างเดียว/เลื่อนซูมได้), ตารางโครงการ, ภาพวาดหมู่บ้าน, navbar
│  ├─ shared/                 ของที่ใช้ร่วมกัน
│  │  ├─ components/          แบนเนอร์อัปเดต, placeholder
│  │  ├─ composables/         useTheme, useAppUpdate
│  │  ├─ constants/           สถานะ/สี/ตัวเลือก/พิกัดหมู่บ้าน (villageLocations.js)
│  │  ├─ utils/               ฟังก์ชันช่วย (วันที่, เลข, GPS, ค้นหา)
│  │  └─ views/               NotFound, RoutePlaceholder
│  └─ assets/                 ฟอนต์, โลโก้, CSS หลัก
├─ index.html                 HTML entry + inline script ตั้งธีม
├─ vite.config.js             alias @, inject เวอร์ชัน, Tailwind
├─ vercel.json                rewrite สำหรับ SPA
├─ package.json               scripts + dependencies
└─ README.md                  สรุปสถานะ/วิธีรัน/ประวัติการเปลี่ยนแปลง
```

---

## 6. อธิบายไฟล์ทั้งหมด

### 6.1 ไฟล์ระดับ root

| ไฟล์ | หน้าที่ | จุดสำคัญ |
|---|---|---|
| `index.html` | HTML entry point | มี inline script ตั้งธีมก่อน paint (กันจอแวบขาว), มี `<div id="app">` และโหลด `/src/main.js` |
| `package.json` | metadata + scripts + dependencies | กำหนด Node 22, scripts `dev/build/preview` |
| `package-lock.json` | ล็อกเวอร์ชัน dependency | อย่าแก้มือ |
| `vite.config.js` | ตั้งค่า Vite | alias `@` → `src/`, ใช้ Vue + Tailwind, inject `<meta name="app-version">` จาก commit/timestamp |
| `vercel.json` | ตั้งค่า Vercel | rewrite ทุก path → `index.html` (จำเป็นสำหรับ Vue Router history mode) |
| `.env.example` | ตัวอย่าง env | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` |
| `.env.local` | env จริง (ไม่ commit) | ใช้ตอน dev |
| `.gitignore` | ไฟล์ที่ไม่ commit | `node_modules`, `dist`, `.env*` (ยกเว้น `.env.example`) |
| `.nvmrc` | ระบุ Node version | `22` |
| `README.md` | เอกสารหลักของโปรเจกต์ | สถานะ, วิธีรัน, ทดสอบ, changelog |
| `docs/DATABASE.md` | เอกสารฐานข้อมูล | ตาราง/ความสัมพันธ์/RLS/ตัวอย่าง query (อ้างอิง backup v2) |
| `docs/PROJECT_STRUCTURE.md` | เอกสารนี้ | อธิบายทุกไฟล์/เส้นทาง/data flow |
| `docs/BRANCHES.md` | สรุป branch ทั้งหมด | รายชื่อ branch/commit/สถานะ + วิธีสลับไปใช้ระบบเก่า `legacy/pre-landing` หรือทำงานต่อบน `title` |
| `docs/SQL_MIGRATIONS.md` | index ของ SQL migration | ลำดับการรัน + สิ่งที่ตรวจสอบได้ |
| `supabase/migrations/*.sql` | migration ทั้งหมด (0001–0015) | ใช้กับ DB ที่มีฐานเดิมอยู่แล้ว / project ใหม่ใช้ backup v2 |

> ไฟล์ schema หลัก (`supabase_tables.sql`, `supabase_policies.sql`) และไฟล์รวม
> **ไม่ได้อยู่ใน repo** — เก็บไว้ที่เครื่องผู้ดูแล

---

### 6.2 จุดเริ่มแอป

| ไฟล์ | หน้าที่ | จุดสำคัญ |
|---|---|---|
| `src/main.js` | สร้าง Vue app, ติด router, เริ่ม auth listener, prefetch หมู่บ้าน, init ธีม | รอ `router.isReady()` ก่อน mount เพื่อกันเห็น header ผิดแวบ |
| `src/App.vue` | Layout กลาง | ถ้าเป็นโซน admin หรือหน้า standalone จะไม่แสดง header ประชาชน; ฝั่งประชาชนมี header โลโก้ + “แผนชุมชน | เทศบาลตำบลเชียงม่วน” (ลิงก์ `/`) + เมนู “ดูกราฟ” (`/public/statistics`) + `ThemeToggle`, `<main class="w-full">` ให้พื้นหลังเต็มจอ; logout ไป `/`; แสดง `AppUpdateBanner` ทุกหน้า |
| `src/router/index.js` | นิยาม route ทั้งหมด + guard + scrollBehavior | guard ตรวจ `area === 'admin'` แล้วเรียก `refreshAuth()`; ถ้าไม่ผ่าน → ไป `/admin/login?redirect=...`; hash link เลื่อนแบบ smooth พร้อม offset header; `scrollBehavior` คืน `savedPosition` เมื่อ back/forward และคืน `false` (คงตำแหน่ง scroll) เมื่อเปลี่ยนเฉพาะ query บน route/params เดิม |
| `src/store/auth.js` | สถานะ auth ระดับแอป | เก็บ `session`, `profile`, `isAdmin`, `authReady`; ฟังก์ชัน `login`, `logout`, `refreshAuth`, `startAuthListener` |

---

### 6.3 `src/services/` — ชั้นคุยกับ Supabase

แนวคิด: **component ไม่เรียก Supabase ตรง ๆ** แต่เรียกผ่าน service
ทำให้แก้ query/แปลงข้อมูลได้ที่เดียว

| ไฟล์ | หน้าที่ | ตารางที่เกี่ยวข้อง | ฟังก์ชันหลัก |
|---|---|---|---|
| `supabase.js` | สร้าง Supabase client | — | อ่าน env, ตั้ง auth storage ตาม "จดจำการล็อกอิน", export `supabase`, `REMEMBER_LOGIN_KEY` |
| `auth.js` | ล็อกอิน/ออก/รีเซ็ตรหัสผ่าน/โปรไฟล์ | `user_account` (+ `auth.users`) | `signIn`, `signOut`, `getSession`, `fetchAdminProfile`, `hasAdminRole`, `requestPasswordReset`, `updatePassword`, `setRememberLogin` |
| `projects.js` | หัวใจฝั่งเจ้าหน้าที่ | `project`, `project_location_budget`, `project_plan`, `project_budget_year`, `project_agency`, `project_funding_source`, `project_external_funding_source`, `project_external_agency`, `project_attachment`, `project_note`, `project_code_counter` | `fetchManageProjects`, `fetchProject`, `createProject`, `updateProjectCore`, `upsertProjectLocationBudget`, `upsertProjectPlan`, `setProjectAgencies`, `setProjectFundingSources`, `setProjectExternalFundingSources`, `setProjectExternalAgencies`, `upsertProjectBudgetYears`, `uploadProjectAttachment`, `deleteProjectAttachment`, `getAttachmentSignedUrl`, `addProjectNote`, `startProject`, `completeProject`, `cancelProject`, `softDeleteProject`, `getStartBlockers`, `fetchPlanYears` |
| `public.js` | อ่านข้อมูลฝั่งประชาชน + cache | `village`, `project`, `project_attachment`, `project_budget_year`, `project_note` | `listVillages`, `prefetchVillages`, `listProjectsByVillage`, `listAllProjects`, `getPublicProjectById`, `getVillage`, `listBudgetYears`, `getPublicAttachmentUrl` |
| `dashboard.js` | ดึงข้อมูลแดชบอร์ด + สรุปยอด | `project`, `village`, `project_budget_year` | `fetchDashboardData`, `fetchPlanYears`, `summarize` (คำนวณ `statusCounts` + `statusBudgets` ต่อหมู่บ้าน และงบรวมไม่นับยกเลิก) |
| `villages.js` | CRUD หมู่บ้าน | `village`, `project` | `fetchVillagesWithCounts`, `createVillage`, `updateVillage`, `countVillageUsage`, `deleteVillage` |
| `masterData.js` | CRUD ข้อมูลพื้นฐาน 5 ชนิด + นับการใช้ (ช่วงปีแผนใช้ `planPeriods.js`) | `infra_type`, `agency`, `funding_source`, `strategy`, `project`, `project_agency`, `project_funding_source`, `plan_period` | `fetchMasterOptions`, `fetchMasterCounts`, `createMasterOption`, `updateMasterOption`, `deleteMasterOption`, `countMasterOptionUsage` |
| `lookups.js` | ดึงตัวเลือกสำหรับ dropdown (อ่านอย่างเดียว) | `village`, `infra_type`, `agency`, `strategy`, `funding_source`, `doc_type` | `fetchVillageOptions`, `fetchInfraTypeOptions`, `fetchAgencyOptions`, `fetchStrategyOptions`, `fetchFundingSourceOptions`, `fetchDocTypeOptions` |
| `planPeriods.js` | CRUD ช่วงปีแผน + ตัวกรอง | `plan_period`, `project` | `fetchPlanPeriods`, `fetchPlanPeriodsWithCounts`, `createPlanPeriod`, `updatePlanPeriod`, `deletePlanPeriod`, `countPlanPeriodProjects`, `planPeriodLabel`, `ALL_PLANS`, `LEGACY_PLAN_ID` |
| `geocoding.js` | แปลงพิกัดเป็นชื่อสถานที่ + ค้นหาสถานที่ | — (เรียก API ภายนอก Photon/Nominatim) | `reverseGeocode(lat, lng)`, `searchPlaces(query, options)` พร้อม timeout |

**จุดสำคัญของ `projects.js`**

- `normalizeProject()` แปลงชื่อคอลัมน์ DB → camelCase ที่ UI ใช้
- ไฟล์แนบ: storage key เป็น UUID ล้วน, ชื่อเดิมเก็บใน `file_name`
- `getAttachmentSignedUrl()` ขอ signed URL พร้อม `download` เป็นชื่อไทย
- `getStartBlockers()` รวมเงื่อนไขก่อนกด "เริ่มดำเนินการ"
- `nextProjectCode()` มีอยู่แต่ยังไม่ถูกเรียกใช้ (ดูข้อ 12)

**จุดสำคัญของ `public.js`**

- มี cache 2 ชั้น: `Map` ในหน่วยความจำ + `localStorage` (TTL 60 วินาที)
- มี inflight promise กันยิง request ซ้ำพร้อมกัน
- กรอง `is_deleted = false` / `is_active = true` เองที่ฝั่ง client
- ถ้าเน็ตหลุดสามารถใช้ cache เดิมแสดงต่อได้

---

### 6.4 `src/Admin/layouts/`

| ไฟล์ | หน้าที่ | จุดสำคัญ |
|---|---|---|
| `AdminLayout.vue` | layout ของทุกหน้า `/admin/*` | header สูง 58px + ปุ่มเปิด/ปิด sidebar (จอคอม) + drawer (จอเล็ก); จำสถานะ sidebar ใน `localStorage` คีย์ `panchumchon-sidebar-open`; แสดง `ThemeToggle` |

---

### 6.5 `src/Admin/views/` — หน้าจอเจ้าหน้าที่

| ไฟล์ | เส้นทาง | หน้าที่ | จุดสำคัญ |
|---|---|---|---|
| `LoginView.vue` | `/admin/login` | หน้าเข้าสู่ระบบ | ตรวจอีเมล/รหัสผ่าน, จดจำการล็อกอิน, แปลง error เป็นภาษาไทย, ปุ่มลืมรหัสผ่านถูกซ่อนด้วย `showForgotPassword = false`, ไม่แสดงเลขเวอร์ชัน |
| `ResetPasswordView.vue` | `/reset-password` | ตั้งรหัสผ่านใหม่จากลิงก์อีเมล | ตรวจว่ามี session จากลิงก์ก่อน; อัปเดตผ่าน `updatePassword`; เมื่อสำเร็จแล้วพาไป login พร้อมข้อความ |
| `DashboardView.vue` | `/admin/dashboard` | ภาพรวมโครงการ/งบประมาณ | KPI 7 การ์ด (เปลี่ยนตามหมู่บ้าน/คำค้น), ตัวกรองแผน/ปี/หมู่บ้าน/สถานะ/ค้นหา, ตารางโครงการ (แบ่งหน้า 10), การ์ดสรุปรายหมู่บ้าน (ภาพรวมทุกหมู่บ้าน); กดการ์ดหมู่บ้าน → `/admin/projects?village=<id>`; ค่าเริ่มต้น "ทุกแผน" |
| `ManageProjectsView.vue` | `/admin/projects` | จัดการโครงการ | การ์ดโครงการ, สร้างผ่าน `CreateProjectModal`, ยืนยันฉบับร่าง, เปลี่ยนสถานะ (เริ่ม/เสร็จ/ยกเลิก), soft delete เฉพาะฉบับร่าง, ตัวกรอง + ค้นหา + แบ่งหน้า 5; อ่าน `?village=` เพื่อกรองเฉพาะหมู่บ้าน |
| `ProjectFormView.vue` | `/admin/projects/new`, `/admin/projects/:projectId` | ฟอร์มโครงการ (ไฟล์ใหญ่สุด ~110 KB) | 4 ส่วน: ข้อมูลหลัก / พื้นที่+งบ / แผนดำเนินงาน / เอกสาร+หมายเหตุ; ช่วงปีแผนเป็น dropdown จาก `plan_period` พร้อมตัวเลือก "(ค่าเดิม)" และตัดปีงบประมาณนอกช่วง; แท็บ 2 มีแผนที่ปักหมุด (Leaflet), แหล่งเงินหลายรายการ, หน่วยงาน อปท./ภายนอก; จัดการงบรายปี, ไฟล์แนบ, หมายเหตุ; บังคับกรอก “วัตถุประสงค์” (`purpose`) แยกจาก “ปัญหา/ความต้องการ” (`objective`); ปุ่มยืนยันฉบับร่าง; ตรวจเงื่อนไขก่อนเริ่ม; ใช้ `ProjectDocumentView` แสดงเอกสาร |
| `ManageVillagesView.vue` | `/admin/villages` | จัดการหมู่บ้าน | เพิ่ม/แก้ไขผ่าน `VillageFormModal`, เปิด-ปิด, ลบเมื่อไม่มีโครงการ, แสดงจำนวนโครงการ, มีแท็บข้อมูลพื้นฐาน |
| `MasterDataView.vue` | `/admin/master-data/*` | จัดการข้อมูลพื้นฐาน | ใช้ component เดียวกัน 6 โหมดตาม `route.meta.masterKind`: planPeriod/infra/agency/funding/strategy (+ village ผ่านหน้าหมู่บ้าน); planPeriod ใช้ `PlanPeriodModal`; เพิ่ม/แก้ไข/ลบ/เปิด-ปิด; แสดงจำนวนโครงการที่อ้างถึง |

---

### 6.6 `src/Admin/components/` — คอมโพเนนต์เฉพาะ admin

| ไฟล์ | หน้าที่ | ใช้ที่ |
|---|---|---|
| `AdminSidebar.vue` | เมนูด้านข้าง | ทุกหน้า admin ผ่าน `AdminLayout` |
| `AdminIcon.vue` (`icons/`) | ชุดไอคอน SVG (dashboard, clipboard, database, logout, menu, chevron ฯลฯ) | ทั่วฝั่ง admin |
| `ThemeToggle.vue` | dropdown เลือกธีม 3 โหมด | header ทั้ง public/admin |
| `StatCard.vue` | การ์ด KPI | แดชบอร์ด |
| `FilterBar.vue` | แถบตัวกรอง (แผน/ปี/หมู่บ้าน/สถานะ/ค้นหา) | แดชบอร์ด, จัดการโครงการ |
| `ProjectTable.vue` | ตารางโครงการ + แบ่งหน้า | แดชบอร์ด |
| `PaginationBar.vue` | ปุ่มแบ่งหน้า | ตาราง/การ์ด |
| `VillageSummaryCard.vue` | การ์ดสรุปสถานะรายหมู่บ้าน (5 สถานะ + วงเงินแยกสถานะสีเทา, งบรวมไม่นับยกเลิก) | แดชบอร์ด |
| `ProjectManageCard.vue` | การ์ดโครงการพร้อมเมนูจัดการ | หน้าจัดการโครงการ |
| `CreateProjectModal.vue` | modal สร้างโครงการด่วน (ชื่อ/ประเภท/หมู่บ้าน/ปัญหา/ความต้องการ/ช่วงปีแผน/ปีที่เสนอแผน) | หน้าจัดการโครงการ |
| `PlanPeriodModal.vue` | modal เพิ่ม/แก้ไขช่วงปีแผน (ปีเริ่ม–ปีสิ้นสุด) | หน้าข้อมูลพื้นฐาน |
| `StatusBadge.vue` | ป้ายสถานะสีตามสถานะจริง | หลายหน้า |
| `EmptyState.vue` | หน้าว่างเมื่อไม่มีข้อมูล | หลายหน้า |
| `ConfirmDialog.vue` | dialog ยืนยันทั่วไป | ลบ/ยืนยัน |
| `CancelProjectDialog.vue` | dialog ยกเลิกโครงการ (บังคับกรอกเหตุผล) | หน้าจัดการโครงการ |
| `StartBlockersDialog.vue` | dialog แจ้งเงื่อนไขที่ขาดก่อนเริ่มโครงการ | หน้าจัดการโครงการ |
| `VillageFormModal.vue` | modal เพิ่ม/แก้ไขหมู่บ้าน | หน้าหมู่บ้าน |
| `MasterOptionModal.vue` | modal เพิ่ม/แก้ไขข้อมูลพื้นฐาน | หน้าข้อมูลพื้นฐาน |
| `MasterDataTabs.vue` | แท็บสลับชนิดข้อมูลพื้นฐาน | หน้าหมู่บ้าน/ข้อมูลพื้นฐาน |
| `ProjectDocumentView.vue` | แสดงรายละเอียดโครงการแบบเอกสาร + ไฟล์แนบ/ตัวอย่างรูป/ดาวน์โหลด | ฟอร์มโครงการ |
| `LocationPickerMap.vue` | แผนที่ Leaflet + OpenStreetMap สำหรับปัก/ลากหมุด GPS, ค้นหาสถานที่ (Nominatim), ซูมด้วยลูกกลิ้ง, สลับชั้นแผนที่/ดาวเทียม (Esri); ชั้นถนนกลับสีในโหมดมืด | ฟอร์มโครงการ (แท็บ 2) |
| `charts/StatusDonutChart.vue` | กราฟโดนัทสัดส่วนสถานะ (ใช้ CSS variables ตามธีม) | หน้าสถิติ |
| `charts/VerticalBudgetBarChart.vue` | กราฟแท่งงบประมาณรายปี (ใช้ CSS variables ตามธีม) | หน้าสถิติ |

---

### 6.7 `src/Public/components/` และ `src/Public/views/`

| ไฟล์ | เส้นทาง | หน้าที่ | จุดสำคัญ |
|---|---|---|---|
| `PublicNavbar.vue` | — | navbar ฝั่งประชาชน (ไม่ได้แสดงในหน้าปัจจุบัน) | โลโก้ + ชื่อระบบ + ลิงก์หน้าแรก `/` |
| `PublicMap.vue` | — | แผนที่ Leaflet (โหมดอ่านอย่างเดียว/เลื่อนซูมได้) | ปักหมุดหลายจุด/จุดเดียว; prop `interactive` เปิด drag/scroll zoom/touch zoom/ปุ่ม +/- แต่หมุดยังเป็น `interactive: false` และ `pointer-events: none`; โหมดเริ่มต้นปิดทุกการโต้ตอบ; ใช้ `villageLocations.js` เป็นพิกัดเริ่มต้น/จุดศูนย์กลางสำรอง; ตรวจสอบพิกัด null/ว่างและ (0,0) ก่อนปักหมุด |
| `PublicProjectTable.vue` | — | ตารางโครงการฝั่งประชาชน | สไตล์เดียวกับ `Admin/components/ProjectTable.vue`, คอลัมน์ลำดับ/ชื่อโครงการ-ปัญหา/ปีที่เสนอ/งบ/สถานะ, แบ่งหน้า, คลิกแถวหรือ Enter ไปรายละเอียด |
| `VillageArt.vue` | — | ภาพวาดหมู่บ้านแบบเส้นมือ (SVG 7 ฉาก) | ใช้ในหน้าแรก/หน้าหมู่บ้าน/ภาพประกอบการ์ดผลงาน |
| `LandingView.vue` | `/` (`public-home`) | หน้าแรกของเว็บไซต์ | Hero + panorama โทนกระดาษ/เขียว (ไม่มีกล่องตัวเลข), การ์ดหมู่บ้าน 13 แห่งจัดกลุ่มตามตำบล (มือถือเป็นแท็บตำบล + การ์ด 3 คอลัมน์), เกี่ยวกับแผนชุมชน (`#about`) 2 ย่อหน้า, ผลงานในชุมชนสุ่ม 3 การ์ดจาก `COMPLETED` (รูปหลังปรับปรุงหรือภาพประกอบ) |
| `VillageProjectsView.vue` | `/public/villages/:villageId/projects` (`public-projects`) | โครงการรายหมู่บ้าน | dropdown เลือกหมู่บ้าน (สลับแล้วล้างตัวกรอง), กรองค้นหา/ช่วงปีแผน/สถานะ (query `q`, `plan`, `status`), การ์ดสรุป 3 ใบ, ตารางเรียงตาม `ranking`, แผนที่ตำแหน่งโครงการที่เลื่อน/ซูมได้ — หมุดสร้างจากรายการที่ผ่านตัวกรองซึ่งมี `latitude`/`longitude` (ไม่ปักหมุดตำแหน่งหมู่บ้าน) และใช้ตำแหน่งหมู่บ้านเป็น center สำรองเมื่อไม่มีหมุด |
| `ProjectDetailView.vue` | `/public/projects/:projectId` (`public-project-detail`) | รายละเอียดโครงการ | แสดงเฉพาะข้อมูลที่เปิดเผย; แนวตั้ง: `ข้อมูลโครงการ` (ฟิลด์ตามลำดับด้านบน + แผนที่ OSM/ลิงก์ Google Maps) → `งบประมาณและแผนการดำเนินงาน` → `ภาพก่อน–หลังปรับปรุง` + lightbox; ไม่มีไฟล์แนบ/สภาพโครงสร้างพื้นฐาน/ลำดับโครงการ/หมายเหตุ; ไม่มีปุ่มแก้ไข; ปุ่มย้อนกลับไปหน้าหมู่บ้านหรือหน้าแรก |
| `VillageSelectView.vue` | ซ่อน (เดิม `/public/villages` → redirect `/`) | เลือกหมู่บ้าน | ยังเก็บไฟล์ไว้ ไม่ได้ผูกเข้า router |
| `AllProjectsView.vue` | ซ่อน (เดิม `/public/projects` → redirect `/`) | โครงการทั้งหมด | ยังเก็บไฟล์ไว้ ไม่ได้ผูกเข้า router |
| `PublicStatisticsView.vue` | `/public/statistics` (`public-statistics`) | สถิติและภาพรวม | ตัวกรองช่วงปีแผน/ปีงบประมาณ/หมู่บ้าน/สถานะ (sync query), KPI, กราฟ, ตาราง/การ์ดรายหมู่บ้าน |

**หลักการฝั่งประชาชน:** อ่านอย่างเดียว, ไม่มีฟอร์มแก้ไข, ไม่แสดงข้อมูลที่ถูกลบ/ปิดใช้งาน
พิกัดหมู่บ้านทั้ง 13 แห่งเป็นค่าคงที่ใน `src/shared/constants/villageLocations.js` (คีย์ `ตำบล:หมู่ที่`)
โดยไม่เก็บในฐานข้อมูล

---

### 6.8 `src/shared/` — ของใช้ร่วม

#### components

| ไฟล์ | หน้าที่ |
|---|---|
| `AppUpdateBanner.vue` | แบนเนอร์ล่างจอ "มีเวอร์ชันใหม่ — โหลดใหม่" เมื่อตรวจพบ deploy ใหม่ |
| `PlaceholderPage.vue` | หน้า placeholder แบบมีหัวข้อ/คำอธิบาย (ใช้โดย `RoutePlaceholder`) |

#### composables

| ไฟล์ | หน้าที่ | จุดสำคัญ |
|---|---|---|
| `useTheme.js` | จัดการธีม 3 โหมด | `THEME_MODES = ['light','dark','system']`, คีย์ `panchumchon-theme`, ติดตาม `prefers-color-scheme` แบบ real-time, ใส่ class `dark` ที่ `<html>` |
| `useAppUpdate.js` | ตรวจว่ามี deploy ใหม่ | ตรวจทุก 5 นาที + ตอนกลับมาโฟกัส/แท็บ visible, ใช้ `<meta name="app-version">`, ข้ามใน dev |

#### constants

| ไฟล์ | หน้าที่ |
|---|---|
| `status.js` | `PROJECT_STATUS` (ค่าคงที่), `STATUS_LABEL` (ชื่อไทย), `STATUS_SHORT_LABEL`, `STATUS_ORDER`, `PROGRESS_RANGE` |
| `colors.js` | `STATUS_COLOR`, `STATUS_BADGE`, `STATUS_DOT` — สีของแต่ละสถานะ |
| `project.js` | `STRUCTURE_STATUS_OPTIONS`, `PROJECT_STATUS_GUIDE`, `STATUS_SORT_ORDER`, `MANAGE_PAGE_SIZE`, `FISCAL_YEAR_FILTER` |
| `masterData.js` | `MASTER_KINDS` (path/ชื่อ/ตารางของข้อมูลพื้นฐานแต่ละชนิด), `MASTER_ORDER`, `MASTER_SUBTITLE` |
| `villageLocations.js` | `VILLAGE_LOCATIONS` (พิกัดละติจูด/ลองจิจูดหมู่บ้าน 13 แห่งตาม `ตำบล:หมู่ที่`), `MAP_DEFAULT_CENTER`, `getVillageLocation(village)` |

#### utils

| ไฟล์ | หน้าที่ | ตัวอย่าง |
|---|---|---|
| `buddhistYear.js` | ปี พ.ศ. ปัจจุบัน | `currentBuddhistYear()` |
| `format.js` | จัดรูปแบบตัวเลข/เปอร์เซ็นต์ | `formatNumber(4782200)` → `4,782,200` |
| `thaiDate.js` | วันที่ไทย | `formatThaiDate`, `formatThaiDateTime` |
| `village.js` | ชื่อหมู่บ้าน | `villageLabel('ปงสนุก')` → `บ้านปงสนุก`; `normalizeVillageName` ตัดคำซ้ำ |
| `gps.js` | แปลง/ตรวจพิกัดและลิงก์แผนที่ | `parseGpsInput`, `parseMapInput`, `isShortMapLink`, `extractPlaceName` |
| `projectSearch.js` | ค้นหาโครงการแบบฉลาด | รองรับชื่อโครงการ, ชื่อหมู่บ้าน, `หมู่ 3`/`ม.3`, ชื่อสถานะ |
| `ranking.js` | เรียงหมู่บ้าน + ลำดับโครงการ | `compareByVillageRanking` (หมู่บ้านก่อน แล้วค่อย ranking, ค่าว่างไปท้าย), `compareByVillage`, `compareByVillageMoo` |

#### views

| ไฟล์ | หน้าที่ |
|---|---|
| `NotFoundView.vue` | หน้า 404 เต็มจอ (ปุ่มกลับหน้าหรือย้อนกลับ) |
| `RoutePlaceholder.vue` | ห่อ `PlaceholderPage` สำหรับ route ที่ยังไม่ทำ (ปัจจุบันใช้กับ `/admin/history`) |

---

### 6.9 `src/assets/`

| ไฟล์ | หน้าที่ |
|---|---|
| `main.css` | Tailwind + ฟอนต์ Noto Sans Thai + ตัวแปรสี/override โหมดมืด + สไตล์พื้นฐาน |
| `logo.png` | โลโก้เทศบาล ใช้ใน header/sidebar/login |
| `fonts/NotoSansThai-*.ttf` | ฟอนต์ 3 น้ำหนัก (Regular/Medium/SemiBold) |

---

## 7. เส้นทาง (Routes) และสิทธิ์การเข้า

### 7.1 ตารางเส้นทาง

| Path | Name | Component | ต้องล็อกอิน | Layout |
|---|---|---|---|---|
| `/` | `public-home` | `LandingView` | ไม่ | public header |
| `/public/villages` | `public-villages` | redirect → `/` (ไฟล์ `VillageSelectView` เก็บไว้) | ไม่ | — |
| `/public/projects` | `public-all-projects` | redirect → `/` (ไฟล์ `AllProjectsView` เก็บไว้) | ไม่ | — |
| `/public/statistics` | `public-statistics` | `PublicStatisticsView` | ไม่ | public header |
| `/public/villages/:villageId/projects` | `public-projects` | `VillageProjectsView` | ไม่ | public header |
| `/public/projects/:projectId` | `public-project-detail` | `ProjectDetailView` | ไม่ | public header |
| `/admin/login` | `admin-login` | `LoginView` | ไม่ | standalone |
| `/reset-password` | `reset-password` | `ResetPasswordView` | ไม่ | standalone |
| `/admin` | — | redirect → `/admin/dashboard` | ใช่ | admin |
| `/admin/dashboard` | `admin-dashboard` | `DashboardView` | ใช่ | admin |
| `/admin/projects` | `admin-projects` | `ManageProjectsView` | ใช่ | admin |
| `/admin/projects/create` | — | redirect → `/admin/projects?create=1` | ใช่ | admin |
| `/admin/projects/new` | `admin-project-create` | `ProjectFormView` | ใช่ | admin |
| `/admin/projects/:projectId` | `admin-project-form` | `ProjectFormView` | ใช่ | admin |
| `/admin/villages` | `admin-villages` | `ManageVillagesView` | ใช่ | admin |
| `/admin/villages/create` | — | redirect → `/admin/villages?create=1` | ใช่ | admin |
| `/admin/master-data` | — | redirect → `/admin/master-data/infra-types` | ใช่ | admin |
| `/admin/master-data/plan-periods` | `admin-master-plan-periods` | `MasterDataView` | ใช่ | admin |
| `/admin/master-data/infra-types` | `admin-master-infra-types` | `MasterDataView` | ใช่ | admin |
| `/admin/master-data/agencies` | `admin-master-agencies` | `MasterDataView` | ใช่ | admin |
| `/admin/master-data/funding-sources` | `admin-master-funding-sources` | `MasterDataView` | ใช่ | admin |
| `/admin/master-data/strategies` | `admin-master-strategies` | `MasterDataView` | ใช่ | admin |
| `/admin/master-data/create` | — | redirect → `infra-types?create=1` | ใช่ | admin |
| `/admin/history` | `admin-history` | `RoutePlaceholder` | ใช่ | admin |
| `/:pathMatch(.*)*` | `not-found` | `NotFoundView` | ไม่ | standalone |

> `/admin/history` เป็น **หน้า placeholder** (ยังไม่ทำจริง) และไม่อยู่ในเมนู sidebar
> — ถ้าต้องการ "ไม่แสดง log" ควรลบ route นี้หรือ redirect ไปแดชบอร์ด

### 7.2 Guard การตรวจสิทธิ์

```
beforeEach(to)
  ├─ ถ้าไม่ใช่โซน admin → ผ่าน
  ├─ ถ้าเป็น login/reset-password → ผ่าน
  └─ เรียก refreshAuth()
       ├─ true  → ผ่าน
       └─ false → ไป /admin/login?redirect=<path เดิม>
```

`refreshAuth()` จะ:
1. ดึง session จาก Supabase
2. อ่าน `user_account` + `role`
3. ตรวจ `is_active`, `role.is_active`, `role_name === 'ADMIN'`

---

## 8. ลำดับการทำงานของข้อมูล (Data Flow)

### 8.1 Login → แดชบอร์ด

```
LoginView
  → store/auth.login(email, password)
      → services/auth.signIn()  [Supabase Auth]
      → refreshAuth()
          → fetchAdminProfile()  [user_account + role]
          → hasAdminRole()
  → ถ้าผ่าน → router.push(redirect || /admin/dashboard)
```

### 8.2 แดชบอร์ด

```
DashboardView
  → fetchDashboardData({ planStartYear, planEndYear, fiscalYear })
      → query project (ไม่ถูกลบ) + village + project_budget_year
      → normalizeProject()
  → fetchPlanPeriods()  [จัดกลุ่มปีจาก project]
  → summarize(projects, villages)              [การ์ดรายหมู่บ้าน — ภาพรวมทุกหมู่บ้าน]
  → summarize(projects ที่กรองหมู่บ้าน+คำค้น)  [KPI 7 ใบ — เปลี่ยนตามตัวกรอง]
  → กรองสถานะ/เรียง/แบ่งหน้าในหน่วยความจำ
```

### 8.3 สร้างโครงการใหม่

```
ManageProjectsView
  → CreateProjectModal (ชื่อ/ประเภท/หมู่บ้าน/ปัญหา/ความต้องการ/ช่วงปีแผน/ปีที่เสนอแผน)
  → services/projects.createProject()
      → INSERT project (progress_status = DRAFT)
  → พาไป ProjectFormView (/admin/projects/:id)
      แท็บ 1: updateProjectCore()          → project (ช่วงปีแผนเป็น dropdown จาก plan_period)
      แท็บ 2: upsertProjectLocationBudget()→ project_location_budget (ที่ตั้ง/งบ ไม่มีแหล่งเงินแล้ว)
               setProjectFundingSources()  → project_funding_source (หลายแหล่งเงิน)
               setProjectExternalAgencies()→ project_external_agency (ชื่อที่พิมพ์เอง)
               upsertProjectBudgetYears()  → project_budget_year
               setProjectAgencies()        → project_agency (อปท. MAIN + ภายในเดิม)
      แท็บ 3: upsertProjectPlan()          → project_plan
      แท็บ 4: uploadProjectAttachment()    → Storage + project_attachment
               addProjectNote()            → project_note
  → กด "ยืนยันโครงการ" (confirmDraftProject) → PENDING_APPROVAL
  → กด "เริ่มดำเนินการ"
      → getStartBlockers() ตรวจเงื่อนไข
      → startProject() → project.progress_status = IN_PROGRESS
                        + project_plan.actual_start = วันนี้
```

### 8.4 ประชาชนดูข้อมูล

```
LandingView (/)
  → listVillages()  [cache 60 วิ + localStorage]
      → การ์ดหมู่บ้าน 13 แห่ง (จัดกลุ่มตามตำบล)
  → listAllProjects()
      → กรอง COMPLETED → สุ่ม 3 โครงการ → getPublicProjectById(id) ขอรูปหลังปรับปรุง
  → เลือกหมู่บ้าน → /public/villages/:id/projects
      → getVillage(id) + listProjectsByVillage(id) + listVillages() (dropdown)
      → กรองคำค้น/ช่วงปีแผน/สถานะ → เรียงตาม ranking → ตาราง + แผนที่ตำแหน่งโครงการ (หมุดตามรายการที่กรองแล้วที่มีพิกัด, เลื่อน/ซูมได้)
  → เลือกโครงการ → /public/projects/:id
      → getPublicProjectById(id)
          → project + งบรายปี + แผน + หน่วยงาน + แหล่งเงิน + ยุทธศาสตร์ + รูปภาพ (pre-signed)
      → แสดง ข้อมูลโครงการ → งบประมาณและแผนการดำเนินงาน → ภาพก่อน–หลังปรับปรุง
  → เมนู “ดูกราฟ” → /public/statistics
      → listAllProjects() + summarizePublicStatistics() (filter: แผน/ปี/หมู่บ้าน/สถานะ)
      → กราฟสถานะ/งบรายปี + สรุปรายหมู่บ้าน
```

### 8.5 การเปลี่ยนสถานะโครงการ

| จาก | ไป | ฟังก์ชัน | ผลข้างเคียง |
|---|---|---|---|
| `DRAFT` | `PENDING_APPROVAL` | `confirmDraftProject` | เผยแพร่ให้ประชาชนเห็น |
| `PENDING_APPROVAL` | `IN_PROGRESS` | `startProject` | บันทึก `actual_start`; ต้องผ่าน `getStartBlockers` ก่อน |
| `IN_PROGRESS` | `COMPLETED` | `completeProject` | บันทึก `actual_end` |
| `PENDING_APPROVAL`/`IN_PROGRESS` | `CANCELLED` | `cancelProject` | บังคับกรอก `cancel_reason` |
| `DRAFT` | ถูกลบ | `softDeleteProject` | ตั้ง `is_deleted = true` (ลบได้เฉพาะฉบับร่าง) |

> การเปลี่ยนสถานะทำผ่าน UI เท่านั้น ไม่มี DB trigger บังคับลำดับ

---

## 9. ระบบธีม 3 โหมด

**ไฟล์ที่เกี่ยวข้อง:** `index.html`, `shared/composables/useTheme.js`, `Admin/components/ThemeToggle.vue`, `assets/main.css`

- โหมด: `light` / `dark` / `system`
- เก็บค่าใน `localStorage` คีย์ `panchumchon-theme`
- ค่าเริ่มต้น = `light`
- `system` จะฟัง `prefers-color-scheme` และเปลี่ยนตามทันที
- `index.html` มี inline script ตั้ง class `dark` และ `color-scheme` **ก่อน paint**
  เพื่อไม่ให้จอแวบขาวตอนเปิดโหมดมืด
- สีในโหมดมืดถูก override ผ่าน `.dark` ใน `main.css` และปรับให้ผ่าน WCAG AA
- `ThemeToggle` แสดงที่ header ฝั่ง public/admin และบนหน้า `LoginView` / `ResetPasswordView`
  (สองหน้าเป็น standalone layout ที่ไม่มี header กลาง)
- **กราฟ** ใช้ `var(--border-soft)` / `var(--text-muted)` / `var(--brand-accent)` แทน hex
- **แผนที่ Leaflet** กลับสีเฉพาะชั้นถนน (`.pc-map-street-tiles`) และปรับสี controls/popup/attribution
- จุดที่คงสีเดิม: โลโก้/รูปภาพ และ badge สีสถานะ

---

## 10. ระบบตรวจเวอร์ชัน / แบนเนอร์โหลดใหม่

**ปัญหา:** ผู้ใช้ที่เปิดเว็บค้างไว้อาจยังรัน JS เวอร์ชันเก่าหลัง deploy ใหม่

**วิธีแก้:**

1. `vite.config.js` ใส่ `<meta name="app-version" content="0.0.0+<commit>">` ตอน build
2. `useAppUpdate()` ตรวจทุก **5 นาที** และเมื่อกลับมาโฟกัส/แท็บ visible
3. เปรียบเทียบ version ในหน้า กับ version จาก `index.html` ที่ fetch ใหม่
4. ถ้าต่าง → แสดง `AppUpdateBanner` ("มีเวอร์ชันใหม่ — โหลดใหม่")
5. ผู้ใช้กดโหลดใหม่ → `window.location.reload()`

> เลขเวอร์ชัน **ไม่แสดงบนหน้าจอ** (ซ่อนจาก sidebar และ login ตามคำขอ)
> แต่ยังอยู่ใน meta เพื่อใช้ตรวจสอบ

---

## 11. ธรรมเนียมการเขียนโค้ด และวิธีเพิ่มฟีเจอร์

### 11.1 รูปแบบที่ใช้

- Vue 3 `<script setup>` + Composition API
- ชื่อไฟล์ component เป็น PascalCase (`ManageProjectsView.vue`)
- ฟังก์ชัน/ตัวแปรเป็น camelCase
- ค่าคงที่ระดับโมดูลเป็น UPPER_SNAKE_CASE
- ใช้ alias `@/` แทน path ยาว
- คอมเมนต์ภาษาไทยอธิบาย "ทำไม" ไม่ใช่ "ทำอะไร"
- Service คืนข้อมูลที่ normalize แล้ว (camelCase) ให้ UI ใช้ตรง ๆ

### 11.2 ขั้นตอนเพิ่มหน้า admin ใหม่

1. สร้าง view ใน `src/Admin/views/`
2. เพิ่ม route ลูกใน `src/router/index.js` ใต้ `/admin`
3. เพิ่มเมนูใน `src/Admin/components/AdminSidebar.vue` (`items`)
4. ถ้าต้องใช้ข้อมูล → เพิ่มฟังก์ชันใน `src/services/`
5. ถ้ามีค่าคงที่/สี → เพิ่มใน `src/shared/constants/`
6. อัปเดต `README.md` + เอกสารนี้

### 11.3 ขั้นตอนเพิ่มตัวเลือกข้อมูลพื้นฐาน

1. เพิ่มตาราง/คอลัมน์ใน DB (ถ้าเป็นชนิดใหม่)
2. เพิ่มใน `TABLES` ของ `services/masterData.js`
3. เพิ่มใน `MASTER_KINDS`/`MASTER_ORDER` ของ `shared/constants/masterData.js`
4. เพิ่ม route `master-data/<ชื่อ>` ใน router
5. เมนูจะขึ้นเองเพราะ sidebar สร้างจาก `MASTER_ORDER`

### 11.4 ข้อควรระวัง

- อย่าเรียก `supabase.from()` จาก component โดยตรง — ใช้ service
- ฝั่งประชาชนต้องกรอง `is_deleted`/`is_active` เสมอ (ถึงแม้ DB จะมี policy)
- ชื่อไฟล์อัปโหลดต้องแยก **storage key** (ASCII) ออกจาก **ชื่อที่แสดง** (ไทย)
- เปลี่ยนสถานะต้องตรวจเงื่อนไขก่อน (ดู `getStartBlockers`)
- อย่าแสดง error ดิบจาก Supabase ให้ผู้ใช้เห็น — แปลงเป็นข้อความไทย
- หลีกเลี่ยง `console.log` ในโค้ดที่ deploy (ปัจจุบันไม่มี)

---

## 12. ข้อจำกัดที่ยังมีอยู่

| # | เรื่อง | สถานะ |
|---|---|---|
| 1 | `/admin/history` | เป็น placeholder, ไม่ได้อยู่ในเมนู, ไม่ควรให้ผู้ใช้เข้าถึง |
| 2 | ~~แหล่งเงินหลายรายการ~~ | แก้แล้วด้วย `project_funding_source` + `project_external_agency` (ต้องสร้างตารางบน Supabase ก่อน) |
| 3 | ป้าย "เสร็จสิ้นล่าช้า" | คำนวณแล้ว (`delayed`) แต่ยังไม่แสดงบนการ์ด/รายละเอียด |
| 4 | ข้อความใต้ชื่อโครงการ | ใช้ข้อความคงที่ ยังไม่ผูก `project_note` ล่าสุด |
| 5 | แก้ไขโครงการหลังเริ่มดำเนินการ | ยังไม่เปิดให้แก้บางส่วน |
| 6 | รหัสโครงการ (`INF-...`) | มีฟังก์ชันแต่ไม่ถูกเรียก และไม่มีคอลัมน์เก็บ |
| 7 | ช่วงปีแผน | ใช้ช่วงปีจากแผนงานที่เลือก; ยังไม่มีตัวเลือกปีอิสระนอกแผน |
| 8 | Audit log | เขียนลง DB แล้ว แต่ไม่มีหน้าเว็บให้ดู (ตั้งใจ) |
| 9 | ชุดทดสอบ | ไม่มี unit/e2e test |
| 10 | ข้อมูลตัวอย่าง | อาจมีโครงการชื่อ "test" และหมู่บ้านที่ยังไม่มีโครงการ |

---

## 13. Checklist ก่อน deploy

- [ ] `npm run build` ผ่าน ไม่มี error
- [ ] ตั้ง env บน Vercel ครบ (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
- [ ] ทดสอบ public (หน้าแรก `/`, รายหมู่บ้าน, รายละเอียด, สถิติ `/public/statistics`) + ตรวจว่า `/public/villages`, `/public/projects` redirect ไป `/`
- [ ] ทดสอบ navbar (ดูกราฟไป `/public/statistics`) และพื้นหลังเต็มจอ/ไม่ล้นแนวนอนที่ 320/390/768/1440px
- [ ] ทดสอบ login → dashboard → จัดการโครงการ → ฟอร์ม → อัปโหลดไฟล์ชื่อไทย
- [ ] ทดสอบเปลี่ยนสถานะ (เริ่ม/เสร็จ/ยกเลิก) และ soft delete
- [ ] ทดสอบโหมดมืด/สว่าง/ตามระบบ ทุกหน้าหลัก
- [ ] ทดสอบ responsive (มือถือ/แท็บเล็ต)
- [ ] ตรวจว่าไม่มี `console.log`/error แดงใน console
- [ ] อัปเดต `README.md` changelog
- [ ] merge ขึ้น `main` (Vercel deploy จาก `main`)

---

## 14. เอกสารที่เกี่ยวข้อง

- [`README.md`](../README.md) — สถานะโปรเจกต์, วิธีรัน, ประวัติการเปลี่ยนแปลง
- [`docs/BRANCHES.md`](./BRANCHES.md) — สรุป branch ทั้งหมด (main / title / legacy/pre-landing / fana ฯลฯ) และวิธีสลับ/กู้คืน
- [`docs/DATABASE.md`](./DATABASE.md) — โครงสร้างฐานข้อมูลทุกตาราง, RLS, Storage, ตัวอย่าง query
