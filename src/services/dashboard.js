import { FISCAL_YEAR_FILTER } from '@/shared/constants/project'
import { PROJECT_STATUS } from '@/shared/constants/status'
import { supabase } from './supabase'

// ข้อมูลที่แดชบอร์ดต้องใช้: โครงการ + หมู่บ้าน + งบประมาณ + แผนงาน
// หมายเหตุ: RLS เปิดให้เฉพาะแอดมินอ่านตารางงบประมาณ (ท้าย supabase_policies.sql)
const PROJECT_SELECT_BASE = `
  project_id,
  project_name,
  objective,
  progress_status,
  plan_year,
  plan_end_year,
  created_at,
  village:village_id ( village_id, village_name, moo_no ),
  infra_type:infra_type_id ( infra_type_id, type_name ),
  strategy:strategy_id ( strategy_name ),
  project_location_budget ( budget_amount, fiscal_year ),
  project_budget_year ( fiscal_year, amount ),
  project_plan ( planned_start, planned_end )
`

const PROJECT_SELECT = `${PROJECT_SELECT_BASE},
  ranking,
  project_funding_source ( funding_source:funding_source_id ( source_name ) ),
  project_external_funding_source ( source_name )
`

const PROJECT_SELECT_NO_EXTERNAL_FUNDING = `${PROJECT_SELECT_BASE},
  ranking,
  project_funding_source ( funding_source:funding_source_id ( source_name ) )
`

function firstOf(value) {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function normalizeProject(row) {
  const budget = firstOf(row.project_location_budget)
  const plan = firstOf(row.project_plan)
  const budgetYearRows = row.project_budget_year ?? []
  const internalFundingSources = (Array.isArray(row.project_funding_source) ? row.project_funding_source : [])
    .map((item) => String(firstOf(item?.funding_source)?.source_name ?? '').trim())
    .filter(Boolean)
  const externalFundingSources = (Array.isArray(row.project_external_funding_source)
    ? row.project_external_funding_source
    : []
  )
    .map((item) => String(item?.source_name ?? '').trim())
    .filter(Boolean)
  const fundingSources = [...new Set([...internalFundingSources, ...externalFundingSources])]

  return {
    id: row.project_id,
    code: '',
    name: row.project_name,
    objective: row.objective,
    status: row.progress_status,
    progress: 0,
    planYear: row.plan_year,
    planEndYear: row.plan_end_year ?? row.plan_year,
    ranking: row.ranking == null ? null : Number(row.ranking),
    villageId: row.village?.village_id ?? null,
    villageName: row.village?.village_name ?? '',
    mooNo: row.village?.moo_no ?? null,
    infraType: row.infra_type?.type_name ?? '',
    strategyName: row.strategy?.strategy_name ?? '',
    budget: Number(budget?.budget_amount ?? 0),
    fundingSource: fundingSources.join(' / '),
    fundingSources,
    budgetYears: budgetYearRows.map((b) => b.fiscal_year),
    budgetYearAmounts: Object.fromEntries(
      budgetYearRows.map((b) => [b.fiscal_year, Number(b.amount ?? 0)]),
    ),
    plannedStart: plan?.planned_start ?? null,
    plannedEnd: plan?.planned_end ?? null,
    createdAt: row.created_at,
    isDelayed: computeDelayed(row.progress_status, plan?.planned_end, plan?.actual_end),
  }
}

function computeDelayed(status, plannedEnd, actualEnd) {
  if (!plannedEnd) return false
  const today = new Date().toISOString().slice(0, 10)
  if (status === 'COMPLETED') return !!actualEnd && actualEnd > plannedEnd
  return plannedEnd < today
}

// แสดงเฉพาะปีที่มีข้อมูล
export async function fetchPlanYears() {
  const { data, error } = await supabase
    .from('project_budget_year')
    .select('fiscal_year')

  if (error) throw error

  return [...new Set((data ?? []).map((row) => row.fiscal_year))].sort((a, b) => b - a)
}

export async function fetchDashboardData({ planStartYear = 0, planEndYear = 0, fiscalYear = 0 } = {}) {
  const runProjects = (select) =>
    supabase
      .from('project')
      .select(select)
      .eq('is_deleted', false) // โครงการที่ถูกลบไม่แสดง
      .neq('progress_status', PROJECT_STATUS.DRAFT) // ฉบับร่างยังไม่นับในแดชบอร์ด/สถิติ
      .order('created_at', { ascending: true })

  let projectResult = await runProjects(PROJECT_SELECT)
  // fallback เมื่อยังไม่มีตารางเชื่อมใหม่ — ถอยทีละขั้น
  if (projectResult.error) {
    const withoutExternalFunding = await runProjects(PROJECT_SELECT_NO_EXTERNAL_FUNDING)
    projectResult = withoutExternalFunding.error
      ? await runProjects(PROJECT_SELECT_BASE)
      : withoutExternalFunding
  }

  const villageResult = await supabase
    .from('village')
    .select('village_id, village_name, moo_no')
    .eq('is_active', true)
    .order('moo_no', { ascending: true })

  if (projectResult.error) throw projectResult.error
  if (villageResult.error) throw villageResult.error

  const all = (projectResult.data ?? []).map(normalizeProject)
  const s = Number(planStartYear) || 0
  const e = Number(planEndYear) || 0
  const noBudget = fiscalYear === FISCAL_YEAR_FILTER.UNAPPROVED
  const fy = noBudget ? 0 : Number(fiscalYear) || 0

  const filtered = all.filter((p) => {
    // กรองตามช่วงปีแผนก่อน → ค่าเริ่มต้นคือแผนปัจจุบัน ไม่ให้ปนกับแผนเก่า
    if (s && Number(p.planYear) < s) return false
    if (e && Number(p.planYear) > e) return false

    // ตรงกับเครื่องหมาย "-" ในตาราง: budget_amount เป็น 0 / ไม่มีค่า
    if (noBudget) return !(Number(p.budget) > 0)

    if (fy) {
      const years = (p.budgetYears ?? []).length ? p.budgetYears : [Number(p.planYear)]
      if (!years.some((y) => Number(y) === fy)) return false
    }

    return true
  })

  return {
    projects: filtered,
    villages: villageResult.data ?? [],
  }
}

// รวมยอดสำหรับ KPI และการ์ดรายหมู่บ้าน (คำนวณฝั่ง client เพราะยังไม่มี view/function ใน DB)
export function summarize(projects, villages) {
  const counts = {
    [PROJECT_STATUS.PENDING_APPROVAL]: 0,
    [PROJECT_STATUS.IN_PROGRESS]: 0,
    [PROJECT_STATUS.COMPLETED]: 0,
    [PROJECT_STATUS.CANCELLED]: 0,
  }

  // งบประมาณรวมตัดโครงการที่ยกเลิกออก (ทั้ง KPI และการ์ดรายหมู่บ้าน)
  let totalBudget = 0
  for (const project of projects) {
    if (counts[project.status] !== undefined) counts[project.status] += 1
    if (project.status !== PROJECT_STATUS.CANCELLED) totalBudget += project.budget
  }

  const byVillage = villages.map((village) => {
    const list = projects.filter((project) => project.villageId === village.village_id)
    const statusCounts = {
      [PROJECT_STATUS.PENDING_APPROVAL]: 0,
      [PROJECT_STATUS.IN_PROGRESS]: 0,
      [PROJECT_STATUS.COMPLETED]: 0,
      [PROJECT_STATUS.CANCELLED]: 0,
    }

    let budget = 0
    let progressSum = 0
    for (const project of list) {
      if (statusCounts[project.status] !== undefined) statusCounts[project.status] += 1
      if (project.status !== PROJECT_STATUS.CANCELLED) budget += project.budget
      progressSum += Number(project.progress) || 0
    }

    return {
      id: village.village_id,
      name: village.village_name,
      mooNo: village.moo_no,
      projectCount: list.length,
      budget,
      statusCounts,
      // ความคืบหน้าเฉลี่ย = ผลรวม % ของทุกโครงการในหมู่บ้าน ÷ จำนวนโครงการ
      avgProgress: list.length ? progressSum / list.length : 0,
    }
  })

  return {
    totalProjects: projects.length,
    counts,
    totalBudget,
    byVillage,
  }
}
