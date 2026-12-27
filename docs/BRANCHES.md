# สรุป branch ทั้งหมดของโปรเจกต์แผนชุมชน

> อัปเดตล่าสุด: 27 ธันวาคม 2569 (ตรวจจาก `git for-each-ref` ในเครื่อง)
> เอกสารนี้สรุปว่าแต่ละ branch ใช้ทำอะไร และวิธีกลับไปใช้ระบบเก่าหรือระบบใหม่

## ภาพรวม branch

| Branch | Commit ล่าสุด | วันที่ | สถานะ / ใช้ทำอะไร |
|---|---|---|---|
| `main` | `e9b5ac9` | 26 ธ.ค. 2569 | สายงานหลักที่ deploy ขึ้น Vercel — เป็นระบบก่อนหน้า landing page ใหม่ |
| `title` | `e9b5ac9` | 26 ธ.ค. 2569 | สายงานพัฒนาปัจจุบัน — มีงานหน้าแรกใหม่ + หน้าหมู่บ้านปรับปรุง + เอกสาร 27 ธ.ค. 2569 แก้ค้างอยู่ใน working tree (ยังไม่ commit) |
| `legacy/pre-landing` | `e9b5ac9` | 26 ธ.ค. 2569 | **branch ระบบเก่า** ก่อนทำ landing page — สร้างไว้เป็นจุดอ้างอิง/local snapshot เอาไว้กลับมาใช้ถ้าไม่เอางานหน้าใหม่ |
| `fana` | `0d920f5` | 22 พ.ย. 2569 | branch งานเก่า (เอกสาร README เรื่อง Supabase/branch) ไม่ได้ใช้งานแล้ว |
| `fana-check` | `04a3510` | 2 ธ.ค. 2569 | branch ตรวจงาน/merge `origin/fana` เรื่องหน้าฝั่งประชาชน ไม่ได้ใช้งานแล้ว |
| `origin/main` | `e9b5ac9` | 26 ธ.ค. 2569 | remote หลักของ repo |
| `origin/title` | `e9b5ac9` | 26 ธ.ค. 2569 | remote ของ `title` (ยังไม่รวมงาน 27 ธ.ค. เพราะยังไม่ commit/push) |
| `origin/fana` | `417e0d3` | 12 ธ.ค. 2569 | remote ของ `fana` เวอร์ชันล่าสุด |
| `origin/feat/statistics-charts` | `b998b32` | 7 ธ.ค. 2569 | remote งานหน้า statistics ฝั่ง admin (ไม่ได้ merge เข้า main) |

หมายเหตุ: `legacy/pre-landing` อยู่บนเครื่องนี้เท่านั้น ยังไม่ได้ push ขึ้น GitHub

## แต่ละ branch ต่างกันตรงไหน

### `main` — ระบบที่ใช้งานจริง
- เป็นฐานของ repo และเป็น commit เดียวกับ `legacy/pre-landing` ในตอนนี้ (`e9b5ac9`)
- ยังไม่มีหน้า landing page ใหม่ ยังใช้หน้าเลือกหมู่บ้านเดิม (`/public/villages`)
- ใช้เป็น base เวลา deploy หรือ merge งานที่พร้อมแล้ว

### `title` — สายงานพัฒนาใหม่ (ยังไม่ commit)
- ต่อยอดจาก `main` (`e9b5ac9`)
- งาน 27 ธ.ค. 2569 ที่แก้ค้างใน working tree:
  - `LandingView.vue` หน้าแรก `/` ดีไซน์ใหม่ (hero, การ์ดหมู่บ้าน 13 แห่ง, แผนที่ 13 หมุด, เกี่ยวกับแผนชุมชน, ผลงานในชุมชน)
  - `VillageProjectsView.vue` หน้าหมู่บ้าน `/public/villages/:villageId/projects` ปรับใหม่
  - `PublicMap.vue`, `PublicProjectTable.vue`, `VillageArt.vue`, `src/shared/constants/villageLocations.js`
  - Header ใหม่ (แผนชุมชน | เทศบาลตำบลเชียงม่วน + เกี่ยวกับแผนชุมชน + ดูกราฟ + ปุ่มธีม) และ `<main>` เต็มความกว้างจอ
  - เปิดเส้นทาง `/public/statistics` กลับมาใช้กับเมนู “ดูกราฟ”
  - ซ่อน `/public/villages` และ `/public/projects` ให้ redirect ไป `/` (ไฟล์ยังเก็บไว้ครบ)
- **งานทั้งหมดยังไม่ commit** — ถ้าจะสลับ branch ต้อง commit หรือ stash ก่อน

### `legacy/pre-landing` — ระบบเก่าก่อน landing page
- ชี้ที่ `e9b5ac9` เท่ากับ `main` และเป็นสถานะก่อนงาน 27 ธ.ค. 2569 ทั้งหมด
- ใช้เมื่อต้องการกลับไปดู/รันระบบเดิมก่อนมีหน้าแรกใหม่
- ยังไม่มี commit ของงาน landing page ใหม่ จึงยังเทียบความต่างกับ `title` แบบ commit ต่อ commit ไม่ได้ จนกว่าจะ commit งานบน `title`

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
- งานใหม่ยังเป็นไฟล์ค้างใน `title` ไม่ได้แตะ `main`
- กลับไปใช้ระบบเก่าได้ด้วย `git switch legacy/pre-landing` หรือ `git switch main`
- หากต้องการทิ้งงานค้างบน `title` ให้เก็บสำรองก่อนด้วย `git stash -u` แล้วค่อย reset/ลบ branch ภายหลัง

### ถ้าจะรวมงานใหม่เข้า `main` ภายหลัง
```bash
git switch title
git add -A
git commit -m "feat(public): revamp landing page and village page"
git switch main
git merge --no-ff title
```

## ข้อควรระวัง
- อย่า force-push หรือลบ `main` / `legacy/pre-landing` โดยไม่สำรองข้อมูล
- ไฟล์ SQL migration และ `.env.local` ยังอยู่นอก repo ตามเดิม
- งาน 27 ธ.ค. 2569 ยังไม่ commit: ตรวจ `git status` ทุกครั้งก่อนสลับ branch
