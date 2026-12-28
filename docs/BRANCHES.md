# สรุป branch ทั้งหมดของโปรเจกต์แผนชุมชน

> อัปเดตล่าสุด: 28 ธันวาคม 2569 (ตรวจจาก `git for-each-ref` ในเครื่อง)
> เอกสารนี้สรุปว่าแต่ละ branch ใช้ทำอะไร และวิธีกลับไปใช้ระบบเก่าหรือระบบใหม่

## ภาพรวม branch

| Branch | Commit ล่าสุด | วันที่ | สถานะ / ใช้ทำอะไร |
|---|---|---|---|
| `main` | `HEAD` (28 ธ.ค. 2569) | 28 ธ.ค. 2569 | สายงานหลักที่ deploy ขึ้น Vercel — รวมงาน refining หน้า public + ฟิลด์วัตถุประสงค์ + แผนที่หน้าหมู่บ้านแล้ว |
| `title` | `HEAD` (28 ธ.ค. 2569) | 28 ธ.ค. 2569 | สายงานพัฒนาปัจจุบัน — commit เดียวกับ `main` (merge แล้ว) |
| `legacy/pre-landing` | `e9b5ac9` | 26 ธ.ค. 2569 | **branch ระบบเก่า** ก่อนทำ landing page — สร้างไว้เป็นจุดอ้างอิง/local snapshot เอาไว้กลับมาใช้ถ้าไม่เอางานหน้าใหม่ |
| `fana` | `0d920f5` | 22 พ.ย. 2569 | branch งานเก่า (เอกสาร README เรื่อง Supabase/branch) ไม่ได้ใช้งานแล้ว |
| `fana-check` | `04a3510` | 2 ธ.ค. 2569 | branch ตรวจงาน/merge `origin/fana` เรื่องหน้าฝั่งประชาชน ไม่ได้ใช้งานแล้ว |
| `origin/main` | `HEAD` (28 ธ.ค. 2569) | 28 ธ.ค. 2569 | remote หลักของ repo (push งานใหม่แล้ว) |
| `origin/title` | `HEAD` (28 ธ.ค. 2569) | 28 ธ.ค. 2569 | remote ของ `title` (push งานใหม่แล้ว) |
| `origin/fana` | `417e0d3` | 12 ธ.ค. 2569 | remote ของ `fana` เวอร์ชันล่าสุด |
| `origin/feat/statistics-charts` | `b998b32` | 7 ธ.ค. 2569 | remote งานหน้า statistics ฝั่ง admin (ไม่ได้ merge เข้า main) |

หมายเหตุ: `legacy/pre-landing` อยู่บนเครื่องนี้เท่านั้น ยังไม่ได้ push ขึ้น GitHub

## แต่ละ branch ต่างกันตรงไหน

### `main` — ระบบที่ใช้งานจริง
- เป็นฐานของ repo และรวมงาน 28 ธ.ค. 2569 แล้ว (merge แบบ fast-forward จาก `title`)
- ใช้เป็น base เวลา deploy

### `title` — สายงานพัฒนาใหม่
- ต่อยอดจาก `main` (`e9b5ac9`) และถูก merge เข้า `main` แล้วที่ `6a39174` (27 ธ.ค.) และ `23d5072` (28 ธ.ค.) รวมถึงงานแผนที่หน้าหมู่บ้านล่าสุด (28 ธ.ค.)
- งาน 27 ธ.ค. 2569:
  - `LandingView.vue` หน้าแรก `/` ดีไซน์ใหม่ (hero, การ์ดหมู่บ้าน 13 แห่ง, แผนที่ 13 หมุด, เกี่ยวกับแผนชุมชน, ผลงานในชุมชน)
  - `VillageProjectsView.vue` หน้าหมู่บ้าน `/public/villages/:villageId/projects` ปรับใหม่ (เรียง สรุปตัวเลข → ตัวกรอง → ตาราง → แผนที่)
  - `PublicMap.vue`, `PublicProjectTable.vue`, `VillageArt.vue`, `src/shared/constants/villageLocations.js`
  - Header ใหม่ (แผนชุมชน | เทศบาลตำบลเชียงม่วน + เกี่ยวกับแผนชุมชน + ดูกราฟ + ปุ่มธีม) และ `<main>` เต็มความกว้างจอ
  - เปิดเส้นทาง `/public/statistics` กลับมาใช้กับเมนู “ดูกราฟ” และปรับดีไซน์หน้าสถิติ/รายละเอียดโครงการตามโทนหน้าแรก
  - ซ่อน `/public/villages` และ `/public/projects` ให้ redirect ไป `/` (ไฟล์ยังเก็บไว้ครบ)
- งาน 28 ธ.ค. 2569 (commit `23d5072` — merge/push เข้า `main` แล้ว):
  - Landing: ตัดกล่องสถิติ hero, ตัด section แผนที่ 13 หมู่บ้าน, ตัด eyebrow/ลิงก์ “ดูกราฟสถิติทั้งหมด” ในส่วนผลงาน
  - Header: เหลือเฉพาะ “ดูกราฟ” + ปุ่มธีม (ตัด “เกี่ยวกับแผนชุมชน”)
  - สถิติ: เพิ่มตัวกรองหมู่บ้าน/สถานะ + sync query, ตัดปุ่ม “กลับไปหน้าแรก”
  - หน้าหมู่บ้าน: เพิ่ม dropdown เลือกหมู่บ้าน (เปลี่ยนแล้วล้างตัวกรอง) + จัดปุ่มกลับหน้าแรก/dropdown ด้วย `items-center justify-between`
  - หน้ารายละเอียดโครงการ: เรียงข้อมูลใหม่ตามลำดับที่กำหนด, เพิ่มสถานะ/แผนที่/งบประมาณและแผนการดำเนินงาน, ตัดไฟล์แนบ/สภาพ/ลำดับ/หมายเหตุ, จัดเป็นคอลัมน์เดียว
  - โครงการ: เพิ่มฟิลด์บังคับ “วัตถุประสงค์” (`project.purpose`) แยกจาก “ปัญหา/ความต้องการ” + migration `0015_add_project_purpose.sql` (รันบน Supabase แล้วและทดสอบผ่าน)
  - Router: คงตำแหน่ง scroll เมื่อเปลี่ยนเฉพาะ query บนหน้าเดิม
- งาน 28 ธ.ค. 2569 (แผนที่หน้าหมู่บ้าน — merge/push เข้า `main` แล้ว):
  - หน้าหมู่บ้าน: เอาการปักหมุดตำแหน่งหมู่บ้านออก ใช้ตำแหน่งหมู่บ้านเป็นจุดศูนย์กลางสำรอง
  - ปักหมุดเฉพาะโครงการที่ผ่านตัวกรองและมีพิกัด (`latitude`/`longitude` จาก `project_location_budget`) — โครงการไม่มีพิกัดไม่แสดงหมุด
  - `PublicMap.vue`: เพิ่ม prop `interactive` เปิดเลื่อน/ซูมแผนที่ (ลาก, ลูกกลิ้งเมาส์, แตะ, ดับเบิลคลิก, ปุ่ม `+ −`) แต่หมุดยังกดไม่ได้ (`pointer-events: none`)
  - bump cache เป็น `pc:public:village-projects:v7:`

### `legacy/pre-landing` — ระบบเก่าก่อน landing page
- ชี้ที่ `e9b5ac9` เท่ากับ `main` เดิม และเป็นสถานะก่อนงาน 27 ธ.ค. 2569 ทั้งหมด
- ใช้เมื่อต้องการกลับไปดู/รันระบบเดิมก่อนมีหน้าแรกใหม่
- เปรียบเทียบกับระบบใหม่ได้ด้วย `git diff legacy/pre-landing..main`

## วิธีใช้งาน

### ดู branch ทั้งหมด
```bash
git branch -a -vv
```

### ทำงานหน้าใหม่ต่อ (branch `title`)
```bash
git switch title
npm run dev
```

### กลับไปใช้ระบบเก่า (`legacy/pre-landing`)
```bash
# ควร commit หรือ stash งานค้างก่อนสลับ branch
git status
git switch legacy/pre-landing
npm run dev
```

ถ้าต้องการแยกโฟลเดอร์ทดสอบระบบเก่าโดยไม่รบกวนงานที่แก้ค้างอยู่ ใช้ worktree:
```bash
git worktree add ../Panchumchon-old legacy/pre-landing
```
แล้วเข้าไปรันที่ `../Panchumchon-old` ได้เลย

### เก็บ `legacy/pre-landing` ขึ้น GitHub (ถ้าต้องการ)
```bash
git push -u origin legacy/pre-landing
```

### ถ้าไม่เอางานหน้าใหม่ทั้งหมด
- งานใหม่ถูก merge เข้า `main` แล้ว — กลับไปใช้ระบบเก่าได้ด้วย `git switch legacy/pre-landing`
- หรือย้อน commit บน `main` ด้วย `git revert <commit>` (ควรสำรอง/สร้าง branch ก่อน)

### การรวมงานเข้า `main` (ทำแล้ว)
```bash
git switch title
git add -A
git commit -m "feat(public): show project pins on village map and allow zoom/pan"
git push origin title
git switch main
git merge --ff-only title
git push origin main
```

## ข้อควรระวัง
- อย่า force-push หรือลบ `main` / `legacy/pre-landing` โดยไม่สำรองข้อมูล
- ไฟล์ SQL migration และ `.env.local` ยังอยู่นอก repo ตามเดิม
- ตรวจ `git status` ทุกครั้งก่อนสลับ branch
