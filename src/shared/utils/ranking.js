// ลำดับการ์ดโครงการ: แยกตามหมู่บ้านก่อน แล้วค่อยเรียง Ranking ภายในหมู่บ้าน
// (หมู่ 1 มีลำดับ 1,2,3… ของตัวเอง / หมู่ 2 เริ่ม 1,2,3… ใหม่)

export function rankingOf(project) {
  const value = project?.ranking
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

// เรียงตามหมู่บ้าน (moo_no) แล้วตามด้วยวันที่สร้าง
export function compareByVillage(a, b) {
  const mooA = Number(a?.mooNo ?? 999)
  const mooB = Number(b?.mooNo ?? 999)
  const mooDiff = (Number.isFinite(mooA) ? mooA : 999) - (Number.isFinite(mooB) ? mooB : 999)
  if (mooDiff !== 0) return mooDiff
  return String(a?.createdAt ?? '').localeCompare(String(b?.createdAt ?? ''))
}

// เรียงตามหมู่บ้าน → Ranking → วันที่สร้าง (โครงการที่ยังไม่มี Ranking ไปท้ายสุด)
export function compareByVillageRanking(a, b) {
  const villageDiff = compareByVillageMoo(a, b)
  if (villageDiff !== 0) return villageDiff

  const rankA = rankingOf(a)
  const rankB = rankingOf(b)
  const safeA = rankA ?? Number.MAX_SAFE_INTEGER
  const safeB = rankB ?? Number.MAX_SAFE_INTEGER
  if (safeA !== safeB) return safeA - safeB

  return String(a?.createdAt ?? '').localeCompare(String(b?.createdAt ?? ''))
}

// ลำดับสถานะสำหรับการ์ดที่ยังไม่มี Ranking (ฝั่งประชาชน)
const STATUS_PRIORITY = Object.freeze({
  IN_PROGRESS: 0,
  PENDING_APPROVAL: 1,
  COMPLETED: 2,
  CANCELLED: 3,
})

function compareCreatedAt(a, b) {
  return String(a?.createdAt ?? '').localeCompare(String(b?.createdAt ?? ''))
}

// เรียงการ์ดฝั่งประชาชน
// 1) โครงการที่มี Ranking ขึ้นก่อน — หมู่ 1 ครบก่อน → หมู่ 2 → …
// 2) โครงการที่ไม่มี Ranking ไปท้ายสุด (ทุกหมู่บ้าน) เรียงตามสถานะ
//    กำลังดำเนินการ → รอดำเนินการ → เสร็จสิ้นโครงการ → ยกเลิก
export function compareByRankingThenStatus(a, b) {
  const rankA = rankingOf(a)
  const rankB = rankingOf(b)
  const hasA = rankA != null
  const hasB = rankB != null

  if (hasA !== hasB) return hasA ? -1 : 1

  if (hasA) {
    const villageDiff = compareByVillageMoo(a, b)
    if (villageDiff !== 0) return villageDiff
    if (rankA !== rankB) return rankA - rankB
    return compareCreatedAt(a, b)
  }

  const statusDiff = (STATUS_PRIORITY[a?.status] ?? 9) - (STATUS_PRIORITY[b?.status] ?? 9)
  if (statusDiff !== 0) return statusDiff

  const villageDiff = compareByVillageMoo(a, b)
  if (villageDiff !== 0) return villageDiff
  return compareCreatedAt(a, b)
}

// ลำดับสถานะสำหรับหน้าแอดมิน (มีฉบับร่างด้วย — ขึ้นก่อนเสมอ)
const ADMIN_STATUS_PRIORITY = Object.freeze({
  DRAFT: 0,
  IN_PROGRESS: 1,
  PENDING_APPROVAL: 2,
  COMPLETED: 3,
  CANCELLED: 4,
})

export function adminStatusPriority(status) {
  return ADMIN_STATUS_PRIORITY[status] ?? 9
}

// เรียงการ์ดหน้าแอดมิน (จัดการโครงการ / แดชบอร์ด)
// 1) โครงการที่มี Ranking ขึ้นก่อน — หมู่ 1 ครบก่อน → หมู่ 2 → … แล้วเรียงตาม Ranking
// 2) โครงการที่ไม่มี Ranking ต่อท้าย — หมู่บ้านก่อน แล้วค่อยสถานะภายในหมู่บ้าน
//    ฉบับร่าง → กำลังดำเนินการ → รอดำเนินการ → เสร็จสิ้นโครงการ → ยกเลิก
// 3) ลำดับสุดท้ายใช้วันที่สร้าง เพื่อไม่ให้การ์ดสลับกันเอง
export function compareByRankingThenVillageStatus(a, b) {
  const rankA = rankingOf(a)
  const rankB = rankingOf(b)
  const hasA = rankA != null
  const hasB = rankB != null

  if (hasA !== hasB) return hasA ? -1 : 1

  const villageDiff = compareByVillageMoo(a, b)
  if (villageDiff !== 0) return villageDiff

  if (hasA) {
    if (rankA !== rankB) return rankA - rankB
    return compareCreatedAt(a, b)
  }

  const statusDiff = adminStatusPriority(a?.status) - adminStatusPriority(b?.status)
  if (statusDiff !== 0) return statusDiff
  return compareCreatedAt(a, b)
}

// เทียบเฉพาะเลขหมู่บ้าน (ไม่สนวันที่) — ใช้ร่วมกับตัวเรียงอื่น
export function compareByVillageMoo(a, b) {
  const mooA = Number(a?.mooNo ?? 999)
  const mooB = Number(b?.mooNo ?? 999)
  const safeA = Number.isFinite(mooA) ? mooA : 999
  const safeB = Number.isFinite(mooB) ? mooB : 999
  return safeA - safeB
}
