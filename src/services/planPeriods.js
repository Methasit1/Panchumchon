import { supabase } from './supabase'

// ค่าพิเศษสำหรับตัวกรอง "ทุกแผน" (ไม่กรองตามช่วงปีแผน)
export const ALL_PLANS = 'all'

function toNumber(value) {
  return Number(value) || 0
}

export function planPeriodLabel(period) {
  return period ? `${period.startYear}–${period.endYear}` : 'ทุกแผน'
}

// แหล่งข้อมูลเดียวของช่วงปีแผนคือข้อมูลที่กรอกตอนสร้างการ์ดโครงการ
// (project.plan_year / project.plan_end_year) — ไม่มีตาราง plan_period แยกอีกต่อไป
export async function fetchPlanPeriods() {
  const { data, error } = await supabase
    .from('project')
    .select('plan_year, plan_end_year')
    .eq('is_deleted', false)

  if (error) throw error

  const groups = new Map()
  for (const row of data ?? []) {
    const startYear = toNumber(row.plan_year)
    if (!startYear) continue

    const endYear = toNumber(row.plan_end_year) || startYear
    const key = `${startYear}-${endYear}`
    const group = groups.get(key) ?? { startYear, endYear, projectCount: 0 }
    group.projectCount += 1
    groups.set(key, group)
  }

  const sorted = [...groups.values()].sort(
    (a, b) => b.startYear - a.startYear || b.endYear - a.endYear,
  )

  return sorted.map((item, index) => ({
    id: `${item.startYear}-${item.endYear}`,
    startYear: item.startYear,
    endYear: item.endYear,
    label: `${item.startYear}–${item.endYear}`,
    // ช่วงล่าสุดทำหน้าที่เป็นแผนปัจจุบันเฉพาะในหน่วยความจำ (ไม่เขียน DB)
    isActive: index === 0,
    projectCount: item.projectCount,
  }))
}
