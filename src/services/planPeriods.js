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

function planYearRange(row) {
  const start = toNumber(row.plan_year)
  const end = toNumber(row.plan_end_year) || start
  return { start, end }
}

function periodSpan(period) {
  return period.endYear - period.startYear
}

// เลือกช่วงปีแผน "ช่วงเดียว" ของแต่ละโครงการ เพื่อไม่ให้นับซ้ำเมื่อหลายช่วงปีทับซ้อนกัน
// ลำดับการเลือก: plan_period_id → ปีเริ่ม/สิ้นสุดตรงกัน → ช่วงที่ครอบคลุมทั้งช่วง → ช่วงที่เริ่มใกล้ปีโครงการที่สุด
function resolvePeriodId(row, periods) {
  const linkedId = row.plan_period_id != null ? String(row.plan_period_id) : ''
  if (linkedId && periods.some((period) => period.id === linkedId)) return linkedId

  const { start, end } = planYearRange(row)
  if (!start) return ''

  const exact = periods.filter(
    (period) => period.startYear === start && period.endYear === end,
  )
  if (exact.length) {
    return [...exact].sort(
      (a, b) => periodSpan(a) - periodSpan(b) || b.startYear - a.startYear,
    )[0].id
  }

  const containing = periods.filter(
    (period) => period.startYear <= start && period.endYear >= end,
  )
  if (containing.length) {
    return [...containing].sort(
      (a, b) => periodSpan(a) - periodSpan(b) || b.startYear - a.startYear,
    )[0].id
  }

  const started = periods.filter((period) => period.startYear <= start)
  if (started.length) {
    return [...started].sort(
      (a, b) => b.startYear - a.startYear || periodSpan(a) - periodSpan(b),
    )[0].id
  }

  return ''
}

function emptyProjectStats() {
  return { draft: 0, pending: 0, budgetApproved: 0, inProgress: 0, completed: 0, cancelled: 0 }
}

function blockingCount(stats) {
  return stats.draft + stats.pending + stats.budgetApproved + stats.inProgress
}

async function fetchProjects() {
  const baseSelect = 'project_id, plan_year, plan_end_year, progress_status'
  const query = (select) =>
    supabase.from('project').select(select).eq('is_deleted', false)

  let { data, error } = await query(`plan_period_id, ${baseSelect}`)

  // environment ที่ยังไม่ได้รัน SQL เพิ่มคอลัมน์ → ถอยไปจับคู่ตามปีแทน
  if (error) {
    const retry = await query(baseSelect)
    if (retry.error) throw retry.error
    return retry.data ?? []
  }

  return data ?? []
}

// สรุปจำนวนโครงการแยกตามสถานะของแต่ละช่วงปีแผน (แต่ละโครงการถูกนับเพียงช่วงเดียว)
async function loadProjectStats() {
  const [periods, rows] = await Promise.all([fetchPlanPeriods(), fetchProjects()])
  const statsByPeriod = new Map()

  for (const row of rows) {
    const periodId = resolvePeriodId(row, periods)
    if (!periodId) continue

    const stats = statsByPeriod.get(periodId) ?? emptyProjectStats()
    if (row.progress_status === 'DRAFT') stats.draft += 1
    else if (row.progress_status === 'PENDING_APPROVAL') stats.pending += 1
    else if (row.progress_status === 'BUDGET_APPROVED') stats.budgetApproved += 1
    else if (row.progress_status === 'IN_PROGRESS') stats.inProgress += 1
    else if (row.progress_status === 'COMPLETED') stats.completed += 1
    else if (row.progress_status === 'CANCELLED') stats.cancelled += 1
    statsByPeriod.set(periodId, stats)
  }

  return { periods, statsByPeriod }
}

// นับโครงการที่ "บล็อกการลบช่วงปีแผน" = สถานะ ร่าง / บรรจุแผนพัฒนาท้องถิ่น / อนุมัติงบประมาณ / กำลังดำเนินการ ที่ผูกกับช่วงปีนั้น
export async function countPlanPeriodProjects({ startYear, endYear, periodId } = {}) {
  const { periods, statsByPeriod } = await loadProjectStats()
  const target =
    periods.find((period) => String(period.id) === String(periodId ?? '')) ??
    periods.find(
      (period) =>
        period.startYear === toNumber(startYear) && period.endYear === toNumber(endYear),
    )

  if (!target) return 0
  const stats = statsByPeriod.get(target.id)
  return stats ? blockingCount(stats) : 0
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
      `ไม่สามารถลบช่วงปีแผน ${startYear}–${endYear} ได้ เนื่องจากยังมีโครงการสถานะ ร่าง/บรรจุแผนพัฒนาท้องถิ่น/อนุมัติงบประมาณ/กำลังดำเนินการ อยู่ ${projectCount} โครงการ`,
    )
  }

  const { error } = await supabase
    .from('plan_period')
    .delete()
    .eq('plan_period_id', period.planPeriodId ?? period.id)

  if (error) throw error
}

// รายการช่วงปีแผนพร้อมจำนวนโครงการแยกตามสถานะ
// projectCount = จำนวนที่บล็อกการลบ (ร่าง/บรรจุแผนพัฒนาท้องถิ่น/อนุมัติงบประมาณ/กำลังดำเนินการ)
// โครงการแต่ละตัวนับเพียงช่วงเดียว → ช่วงปีที่ทับซ้อนกันจะไม่ขึ้นจำนวนซ้ำ
export async function fetchPlanPeriodsWithCounts() {
  const { periods, statsByPeriod } = await loadProjectStats()

  return periods.map((period) => {
    const stats = statsByPeriod.get(period.id) ?? emptyProjectStats()
    return {
      ...period,
      projectCount: blockingCount(stats),
      draftCount: stats.draft,
      pendingCount: stats.pending,
      budgetApprovedCount: stats.budgetApproved,
      inProgressCount: stats.inProgress,
      completedCount: stats.completed,
      cancelledCount: stats.cancelled,
    }
  })
}
