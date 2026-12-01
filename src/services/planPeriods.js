import { supabase } from './supabase'

// ค่าพิเศษสำหรับตัวกรอง "ทุกแผน" (ไม่กรองตามช่วงปีแผน)
export const ALL_PLANS = 'all'

const PERIOD_SELECT = 'plan_period_id, plan_start_year, plan_end_year, is_active'

function friendlyError(error) {
  if (error?.code === '23505' || /duplicate key/i.test(error?.message ?? '')) {
    return new Error('ช่วงปีแผนนี้มีอยู่แล้ว หรือมีแผนปัจจุบันอยู่แล้ว กรุณาตรวจสอบอีกครั้ง')
  }
  return error
}

function toNumber(value) {
  return Number(value) || 0
}

export function planPeriodLabel(period) {
  return period ? `${period.startYear}–${period.endYear}` : 'ทุกแผน'
}

// โหลดช่วงปีแผน + จำนวนโครงการในแต่ละช่วง (ดูประวัติได้โดยไม่ต้องย้ายโครงการเก่า)
export async function fetchPlanPeriods() {
  const [periodResult, projectResult] = await Promise.all([
    supabase.from('plan_period').select(PERIOD_SELECT).order('plan_start_year', { ascending: false }),
    supabase.from('project').select('plan_year').eq('is_deleted', false),
  ])

  if (periodResult.error) throw periodResult.error
  if (projectResult.error) throw projectResult.error

  const counts = new Map()
  for (const row of projectResult.data ?? []) {
    const year = toNumber(row.plan_year)
    if (year) counts.set(year, (counts.get(year) ?? 0) + 1)
  }

  return (periodResult.data ?? []).map((row) => {
    const startYear = toNumber(row.plan_start_year)
    const endYear = toNumber(row.plan_end_year)
    let projectCount = 0
    for (const [year, count] of counts) {
      if (year >= startYear && year <= endYear) projectCount += count
    }

    return {
      id: row.plan_period_id,
      startYear,
      endYear,
      label: `${startYear}–${endYear}`,
      isActive: Boolean(row.is_active),
      projectCount,
    }
  })
}

async function clearActive(exceptId = null) {
  let query = supabase.from('plan_period').update({ is_active: false }).eq('is_active', true)
  if (exceptId !== null) query = query.neq('plan_period_id', exceptId)

  const { error } = await query
  if (error) throw friendlyError(error)
}

function yearPayload({ startYear, endYear }) {
  const s = toNumber(startYear)
  const e = toNumber(endYear)
  if (!s || !e) throw new Error('กรุณากรอกปีเริ่มต้นและปีสิ้นสุด')
  if (s < 2400 || s > 2700 || e < 2400 || e > 2700) {
    throw new Error('ปีต้องอยู่ระหว่าง 2400–2700 (พ.ศ.)')
  }
  if (e < s) throw new Error('ปีสิ้นสุดต้องไม่น้อยกว่าปีเริ่มต้น')

  return { plan_start_year: s, plan_end_year: e }
}

export async function createPlanPeriod(payload) {
  const values = yearPayload(payload)
  if (payload.isActive) await clearActive()

  const { data, error } = await supabase
    .from('plan_period')
    .insert({ ...values, is_active: Boolean(payload.isActive) })
    .select('plan_period_id')
    .single()

  if (error) throw friendlyError(error)
  return data
}

export async function updatePlanPeriod(id, payload) {
  const values = yearPayload(payload)
  if (payload.isActive) await clearActive(id)

  const { error } = await supabase
    .from('plan_period')
    .update({ ...values, is_active: Boolean(payload.isActive) })
    .eq('plan_period_id', id)

  if (error) throw friendlyError(error)
}
