// ทุกโครงการต้องระบุปีแผน (พ.ศ.) ค่าเริ่มต้นคือปีปัจจุบัน
export function currentBuddhistYear() {
  return new Date().getFullYear() + 543
}

const MIN_PROPOSED_YEAR = 2400
const MAX_PROPOSED_YEAR = 2700

// ตัวเลือก "ปีที่เสนอแผน (พ.ศ.)" — คำนวณจากปีปัจจุบันทุกครั้ง (ไม่ hardcode)
// ครอบคลุม: ปีปัจจุบัน − pastYears ถึง + futureYears, ปีของทุกช่วงปีแผน, และค่าเดิมของโครงการ
export function buildProposedYearOptions({
  planPeriods = [],
  currentValue = '',
  pastYears = 5,
  futureYears = 10,
} = {}) {
  const current = currentBuddhistYear()
  const years = new Set()

  const addYear = (value) => {
    const year = Number(value)
    if (Number.isInteger(year) && year >= MIN_PROPOSED_YEAR && year <= MAX_PROPOSED_YEAR) {
      years.add(year)
    }
  }

  for (let year = current - pastYears; year <= current + futureYears; year += 1) addYear(year)

  for (const period of planPeriods) {
    const start = Number(period?.startYear)
    const end = Number(period?.endYear)
    if (Number.isInteger(start) && Number.isInteger(end) && end >= start) {
      for (let year = start; year <= end; year += 1) addYear(year)
    } else {
      addYear(start)
      addYear(end)
    }
  }

  addYear(currentValue)

  return Array.from(years).sort((a, b) => b - a)
}
