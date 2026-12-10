import { supabase } from './supabase'

// ค่าพิเศษสำหรับตัวกรอง "ทุกแผน" (ไม่กรองตามช่วงปีแผน)
export const ALL_PLANS = 'all'

// ตัวเลือกสำรองในฟอร์มแก้ไข เมื่อปีของโครงการไม่ตรงกับข้อมูลพื้นฐานแล้ว
export const LEGACY_PLAN_ID = 'legacy'

const YEAR_MIN = 2400
const YEAR_MAX = 2700

function toNumber(value) {
  return Number(value) || 0
}

export function planPeriodLabel(period) {
  return period ? `${period.startYear}–${period.endYear}` : 'ทุกแผน'
}

function normalizePeriod(row) {
  const startYear = toNumber(row.plan_start_year)
  const endYear = toNumber(row.plan_end_year) || startYear
  return {
    id: String(row.plan_period_id),
    planPeriodId: Number(row.plan_period_id),
    startYear,
    endYear,
    label: `${startYear}–${endYear}`,
    isActive: Boolean(row.is_active),
  }
}

// ช่วงปีแผนทั้งหมดจากตาราง plan_period (แหล่งข้อมูลเดียวของ dropdown/ตัวกรอง)
export async function fetchPlanPeriods() {
  const { data, error } = await supabase
    .from('plan_period')
    .select('plan_period_id, plan_start_year, plan_end_year, is_active')
    .order('plan_start_year', { ascending: false })
    .order('plan_end_year', { ascending: false })

  if (error) throw error

  return (data ?? []).map(normalizePeriod)
}

function validateYears(startYear, endYear) {
  const start = Number(startYear)
  const end = Number(endYear)

  if (!Number.isInteger(start) || !Number.isInteger(end)) {
    throw new Error('กรุณากรอกปีเริ่มต้นและปีสิ้นสุดเป็นตัวเลข 4 หลัก')
  }
  if (start < YEAR_MIN || start > YEAR_MAX || end < YEAR_MIN || end > YEAR_MAX) {
    throw new Error(`ปีต้องอยู่ระหว่าง ${YEAR_MIN}–${YEAR_MAX}`)
  }
  if (end < start) {
    throw new Error('ปีสิ้นสุดต้องไม่น้อยกว่าปีเริ่มต้น')
  }
  return { start, end }
}

// กันช่วงปีซ้ำ (unique index ใน DB เป็นชั้นสุดท้าย)
async function assertUniqueYears(startYear, endYear, ignoreId = null) {
  const { data, error } = await supabase
    .from('plan_period')
    .select('plan_period_id, plan_start_year, plan_end_year')
    .eq('plan_start_year', startYear)
    .eq('plan_end_year', endYear)

  if (error) throw error

  const duplicated = (data ?? []).some(
    (row) => String(row.plan_period_id) !== String(ignoreId ?? ''),
  )
  if (duplicated) throw new Error('ช่วงปีแผนนี้มีอยู่แล้ว')
}

async function nextPlanPeriodId() {
  const { data, error } = await supabase
    .from('plan_period')
    .select('plan_period_id')
    .order('plan_period_id', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return (Number(data?.plan_period_id) || 0) + 1
}

export async function createPlanPeriod({ startYear, endYear, isActive = true }) {
  const { start, end } = validateYears(startYear, endYear)
  await assertUniqueYears(start, end)

  const { data, error } = await supabase
    .from('plan_period')
    .insert({
      plan_start_year: start,
      plan_end_year: end,
      is_active: Boolean(isActive),
    })
    .select('plan_period_id, plan_start_year, plan_end_year, is_active')
    .single()

  if (error) {
    if (error.code === '23505') {
      const msg = `${error.message || ''} ${error.details || ''} ${error.constraint || ''}`
      if (msg.includes('plan_period_one_active') || (error.constraint && String(error.constraint).includes('one_active'))) {
        throw new Error('ไม่สามารถตั้งให้เปิดใช้งานหลายช่วงปีแผนพร้อมกันได้ตามเงื่อนไขฐานข้อมูลปัจจุบัน หากต้องการเปิดหลายช่วง ให้ลบข้อจำกัด "plan_period_one_active" ใน Supabase SQL Editor ก่อน')
      }
      throw new Error('ข้อมูลช่วงปีแผนซ้ำกับที่มีอยู่แล้ว กรุณาตรวจสอบปีเริ่มต้นและปีสิ้นสุด')
    }
    throw error
  }
  return normalizePeriod(data)
}

export async function updatePlanPeriod(id, { startYear, endYear, isActive }) {
  const { start, end } = validateYears(startYear, endYear)
  await assertUniqueYears(start, end, id)

  const payload = { plan_start_year: start, plan_end_year: end }
  if (typeof isActive === 'boolean') payload.is_active = isActive

  const { data, error } = await supabase
    .from('plan_period')
    .update(payload)
    .eq('plan_period_id', id)
    .select('plan_period_id, plan_start_year, plan_end_year, is_active')
    .single()

  if (error) {
    if (error.code === '23505') {
      const msg = `${error.message || ''} ${error.details || ''} ${error.constraint || ''}`
      if (msg.includes('plan_period_one_active') || (error.constraint && String(error.constraint).includes('one_active'))) {
        throw new Error('ไม่สามารถตั้งให้เปิดใช้งานหลายช่วงปีแผนพร้อมกันได้ตามเงื่อนไขฐานข้อมูลปัจจุบัน หากต้องการเปิดหลายช่วง ให้ลบข้อจำกัด "plan_period_one_active" ใน Supabase SQL Editor ก่อน')
      }
      throw new Error('ข้อมูลช่วงปีแผนซ้ำกับที่มีอยู่แล้ว กรุณาตรวจสอบปีเริ่มต้นและปีสิ้นสุด')
    }
    throw error
  }
  return normalizePeriod(data)
}

// นับโครงการที่ "บล็อกการลบช่วงปีแผน" โดยอิง plan_period_id (ถ้ามีคอลัมน์) หรือ fallback เป็นช่วงปี
export async function countPlanPeriodProjects({ startYear, endYear, periodId } = {}) {
  let query = supabase
    .from('project')
    .select('project_id', { count: 'exact', head: true })
    .eq('is_deleted', false)
    .not('progress_status', 'in', '(COMPLETED,CANCELLED)')

  if (periodId != null && periodId !== '') {
    query = query.eq('plan_period_id', periodId)
  } else {
    query = query.gte('plan_year', startYear).lte('plan_year', endYear)
  }

  const { count, error } = await query
  if (error) throw error
  return count ?? 0
}

export async function setPlanPeriodActive(id, isActive) {
  const { data, error } = await supabase
    .from('plan_period')
    .update({ is_active: Boolean(isActive) })
    .eq('plan_period_id', id)
    .select('plan_period_id, plan_start_year, plan_end_year, is_active')
    .single()

  if (error) throw error
  return normalizePeriod(data)
}

export async function deletePlanPeriod(period) {
  const { startYear, endYear } = period
  const projectCount = await countPlanPeriodProjects({
    startYear,
    endYear,
    periodId: period.planPeriodId ?? period.id,
  })

  if (projectCount > 0) {
    throw new Error(
      `ไม่สามารถลบช่วงปีแผน ${startYear}–${endYear} ได้ เนื่องจากยังมีโครงการที่ยังไม่เสร็จสิ้นหรือยังไม่ยกเลิกอยู่ ${projectCount} โครงการ`,
    )
  }

  const { error } = await supabase
    .from('plan_period')
    .delete()
    .eq('plan_period_id', period.planPeriodId ?? period.id)

  if (error) throw error
}

// รายการช่วงปีแผนพร้อมจำนวนโครงการที่ "บล็อกการลบ" (ยังไม่เสร็จสิ้น/ยังไม่ยกเลิก)
export async function fetchPlanPeriodsWithCounts() {
  const [periods, projectRows] = await Promise.all([
    fetchPlanPeriods(),
    supabase
      .from('project')
      .select('plan_period_id, plan_year, progress_status')
      .eq('is_deleted', false)
      .then(({ data, error }) => {
        if (error) throw error
        return data ?? []
      }),
  ])

  const blockingByPeriodId = new Map()
  const blockingByYear = []
  for (const row of projectRows) {
    if (row.progress_status === 'COMPLETED' || row.progress_status === 'CANCELLED') continue
    const pid = row.plan_period_id != null ? String(row.plan_period_id) : null
    if (pid) {
      blockingByPeriodId.set(pid, (blockingByPeriodId.get(pid) || 0) + 1)
    } else {
      const year = toNumber(row.plan_year)
      if (year) blockingByYear.push(year)
    }
  }

  return periods.map((period) => {
    const byId = blockingByPeriodId.get(String(period.id))
    if (byId != null) return { ...period, projectCount: byId }
    // fallback สำหรับข้อมูลเก่าที่ยังไม่มี plan_period_id
    const count = blockingByYear.filter(
      (year) => year >= period.startYear && year <= period.endYear,
    ).length
    return { ...period, projectCount: count }
  })
}
