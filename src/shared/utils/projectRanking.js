// ลำดับความสำคัญ (Ranking) ของโครงการ — กรอกเป็นตัวเลข 1, 2, 3, … ภายในหมู่บ้าน
// โครงการที่ยังไม่ระบุลำดับจะถือว่าเป็น null และถูกจัดไว้ท้ายสุด

export function toRanking(value) {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : null
}

export function compareByRanking(a, b) {
  const rankA = toRanking(a?.ranking)
  const rankB = toRanking(b?.ranking)

  if (rankA != null && rankB != null) return rankA - rankB
  if (rankA != null) return -1
  if (rankB != null) return 1
  return 0
}

// ใช้เป็นตัวเรียงรอง: หมู่บ้าน/หมู่ที่ แล้วตามด้วยชื่อหมู่บ้าน
export function compareByVillage(a, b) {
  const mooA = Number(a?.mooNo)
  const mooB = Number(b?.mooNo)
  if (Number.isFinite(mooA) && Number.isFinite(mooB) && mooA !== mooB) return mooA - mooB
  if (Number.isFinite(mooA) && !Number.isFinite(mooB)) return -1
  if (!Number.isFinite(mooA) && Number.isFinite(mooB)) return 1

  return String(a?.villageName ?? '').localeCompare(String(b?.villageName ?? ''), 'th')
}
