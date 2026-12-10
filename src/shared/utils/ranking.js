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

// เทียบเฉพาะเลขหมู่บ้าน (ไม่สนวันที่) — ใช้ร่วมกับตัวเรียงอื่น
export function compareByVillageMoo(a, b) {
  const mooA = Number(a?.mooNo ?? 999)
  const mooB = Number(b?.mooNo ?? 999)
  const safeA = Number.isFinite(mooA) ? mooA : 999
  const safeB = Number.isFinite(mooB) ? mooB : 999
  return safeA - safeB
}
