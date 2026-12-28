import { PROJECT_STATUS } from '@/shared/constants/status'
import { isImageFile } from '@/shared/utils/file'
import { compareVillageOrder } from '@/shared/utils/village'
import { supabase } from './supabase'

const CACHE_TTL_MS = 60_000
const STORAGE_KEY = 'pc:public:villages:v3'
const PROJECTS_STORAGE_PREFIX = 'pc:public:village-projects:v7:'
const PROJECT_DETAIL_STORAGE_PREFIX = 'pc:public:project-detail:v5:'
const BUDGET_YEARS_STORAGE_KEY = 'pc:public:budget-years:v1'
const STORAGE_BUCKET = 'project-docs'

// ตัวกรอง “ยังไม่ได้รับอนุมัติ” = ไม่มีแถวใน project_budget_year เลย
export const UNAPPROVED_YEAR = '__unapproved__'

// เผื่ออนาคต: สถานะที่ไม่ต้องแสดงฝั่งประชาชน (ปัจจุบันยังไม่มี DRAFT ในระบบ)
const PUBLIC_HIDDEN_STATUSES = new Set(['DRAFT'])

let cachedVillages = null
let cachedAt = 0
let inflight = null

let budgetYearsCache = null
let budgetYearsAt = 0
let budgetYearsInflight = null

const projectCache = new Map()
const projectInflight = new Map()
const projectDetailCache = new Map()
const projectDetailInflight = new Map()

function canUseStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function readStoredJson(key) {
  if (!canUseStorage()) return null
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function writeStoredJson(key, value) {
  if (!canUseStorage()) return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota/privacy errors; in-memory cache still works.
  }
}

function readStoredVillages() {
  const parsed = readStoredJson(STORAGE_KEY)
  if (!Array.isArray(parsed?.data)) return null
  return {
    data: parsed.data.filter((village) => village && village.id && village.name),
    at: Number(parsed.at) || 0,
  }
}

function writeStoredVillages(data) {
  writeStoredJson(STORAGE_KEY, { at: Date.now(), data })
}

function readStoredBudgetYears() {
  const parsed = readStoredJson(BUDGET_YEARS_STORAGE_KEY)
  if (!Array.isArray(parsed?.data)) return null
  return {
    data: parsed.data.map(Number).filter((year) => Number.isFinite(year)),
    at: Number(parsed.at) || 0,
  }
}

// ปีงบประมาณที่อนุมัติมาจากตาราง project_budget_year (แบบ B ไม่มี fiscal_year master)
// ถ้ายังไม่มีตาราง/ยังไม่มีสิทธิ์ จะ throw ให้หน้าเว็บจัดการเอง
export async function listBudgetYears({ force = false } = {}) {
  if (!budgetYearsCache) {
    const stored = readStoredBudgetYears()
    if (stored) {
      budgetYearsCache = stored.data
      budgetYearsAt = stored.at
    }
  }

  const fresh = budgetYearsCache && Date.now() - budgetYearsAt < CACHE_TTL_MS
  if (!force && fresh) return budgetYearsCache
  if (!force && budgetYearsInflight) return budgetYearsInflight

  budgetYearsInflight = (async () => {
    const { data, error } = await supabase.from('project_budget_year').select('fiscal_year')
    if (error) throw error

    const years = [
      ...new Set((data ?? []).map((row) => Number(row.fiscal_year)).filter((year) => Number.isFinite(year))),
    ].sort((a, b) => b - a)

    budgetYearsCache = years
    budgetYearsAt = Date.now()
    writeStoredJson(BUDGET_YEARS_STORAGE_KEY, { at: budgetYearsAt, data: years })
    return years
  })()

  try {
    return await budgetYearsInflight
  } finally {
    budgetYearsInflight = null
  }
}

function emptyVillageStats() {
  return {
    projectCount: 0,
    budgetTotal: 0,
    statusCounts: {
      PENDING_APPROVAL: 0,
      BUDGET_APPROVED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    },
    completedCount: 0,
  }
}

function normalizeVillage(row, statsMap) {
  const id = String(row.village_id ?? '')
  const mooNo = row.moo_no == null ? null : Number(row.moo_no)
  const subdistrict = String(row.subdistrict ?? '').trim()
  const villageName = String(row.village_name ?? '').trim()
  const mooLabel = mooNo == null || !Number.isFinite(mooNo) ? '' : `หมู่ที่ ${mooNo}`
  const subLabel = subdistrict ? `ต.${subdistrict}` : ''
  const stats = statsMap?.get(id) ?? null
  const projectCount = stats ? stats.projectCount : null

  return {
    id,
    no: Number.isFinite(mooNo) ? mooNo : null,
    mooNo: Number.isFinite(mooNo) ? mooNo : null,
    rawName: villageName,
    subdistrict,
    name:
      [mooLabel, villageName, subLabel].filter(Boolean).join(' ').trim() || `หมู่บ้าน ${id}`,
    projectCount,
    budgetTotal: stats ? stats.budgetTotal : 0,
    statusCounts: stats ? stats.statusCounts : emptyVillageStats().statusCounts,
    completedCount: stats ? stats.completedCount : 0,
  }
}

export function getCachedVillages() {
  if (cachedVillages) return cachedVillages
  const stored = readStoredVillages()
  if (!stored) return null
  cachedVillages = stored.data
  cachedAt = stored.at
  return cachedVillages
}

async function fetchVillageStatsMap() {
  const { data, error } = await supabase
    .from('project')
    .select('village_id, progress_status, project_location_budget(budget_amount)')
    .eq('is_deleted', false)
    .neq('progress_status', 'DRAFT')

  if (error) throw error

  const map = new Map()
  for (const row of data ?? []) {
    const id = String(row.village_id ?? '')
    if (!id) continue
    const status = String(row.progress_status ?? '').trim()
    if (status === 'DRAFT') continue

    const entry = map.get(id) ?? emptyVillageStats()
    const budget = toNum(firstOf(row.project_location_budget)?.budget_amount)

    if (status !== 'CANCELLED') {
      entry.projectCount += 1
      entry.budgetTotal += budget
    }

    if (Object.prototype.hasOwnProperty.call(entry.statusCounts, status)) {
      entry.statusCounts[status] += 1
    }
    if (status === 'COMPLETED') entry.completedCount += 1

    map.set(id, entry)
  }
  return map
}

export async function listVillages({ force = false } = {}) {
  const fresh = cachedVillages && Date.now() - cachedAt < CACHE_TTL_MS
  if (!force && fresh) return cachedVillages
  if (!force && inflight) return inflight

  inflight = (async () => {
    const [villagesResult, statsResult] = await Promise.allSettled([
      supabase
        .from('village')
        .select('village_id, village_name, moo_no, subdistrict')
        .eq('is_active', true)
        .order('moo_no', { ascending: true })
        .order('village_name', { ascending: true }),
      fetchVillageStatsMap(),
    ])

    if (villagesResult.status !== 'fulfilled') throw villagesResult.reason
    const { data, error } = villagesResult.value
    if (error) throw error

    const statsMap = statsResult.status === 'fulfilled' ? statsResult.value : null

    cachedVillages = (data ?? [])
      .map((row) => normalizeVillage(row, statsMap))
      .filter((village) => village.id)
      .sort(compareVillageOrder)
    cachedAt = Date.now()
    writeStoredVillages(cachedVillages)
    return cachedVillages
  })()

  try {
    return await inflight
  } finally {
    inflight = null
  }
}

export function prefetchVillages() {
  return listVillages().catch(() => {})
}

function firstOf(value) {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function toNum(value) {
  if (value == null || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function isImagePath(path) {
  return isImageFile(path)
}

// bucket `project-docs` เป็น private → ต้องสร้าง signed URL แทน getPublicUrl
// downloadName: ถ้าระบุ จะให้ Supabase ใส่ Content-Disposition ตามชื่อไฟล์เดิม (รวมภาษาไทย)
export async function getPublicAttachmentUrl(filePath, expiresIn = 3600, downloadName = '') {
  const path = String(filePath ?? '').trim()
  if (!path) return ''
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(path, expiresIn, downloadName ? { download: downloadName } : undefined)
  if (error) {
    console.warn('Failed to create signed URL', error)
    return ''
  }
  return data?.signedUrl ?? ''
}

async function hydrateImageUrls(project) {
  if (!project) return project
  const images = [...(project.beforeImages ?? []), ...(project.afterImages ?? []), ...(project.attachments ?? [])]
  const unique = []
  const seen = new Set()
  for (const item of images) {
    const key = String(item?.path ?? '')
    if (!key || seen.has(key)) continue
    seen.add(key)
    unique.push(item)
  }
  await Promise.all(
    unique.map(async (img) => {
      img.url = await getPublicAttachmentUrl(img.path, 3600, img.name)
    }),
  )
  return project
}

function normalizeProject(row) {
  const id = String(row.project_id ?? '')
  const budget = firstOf(row.project_location_budget)
  const plan = firstOf(row.project_plan)
  const infra = firstOf(row.infra_type)
  const strategy = firstOf(row.strategy)
  const village = firstOf(row.village)
  const internalAgencies = Array.isArray(row.project_agency)
    ? row.project_agency
        .map((item) => String(firstOf(item?.agency)?.agency_name ?? item?.agency_name ?? '').trim())
        .filter(Boolean)
    : []
  const externalAgencies = Array.isArray(row.project_external_agency)
    ? row.project_external_agency
        .map((item) => String(item?.agency_name ?? '').trim())
        .filter(Boolean)
    : []
  const agencies = [...internalAgencies, ...externalAgencies]
  const externalFundingSources = (Array.isArray(row.project_external_funding_source)
    ? row.project_external_funding_source
    : []
  )
    .map((item) => String(item?.source_name ?? '').trim())
    .filter(Boolean)
  const fundingSources = [
    ...new Set([
      ...(Array.isArray(row.project_funding_source) ? row.project_funding_source : [])
        .map((item) => String(firstOf(item?.funding_source)?.source_name ?? '').trim())
        .filter(Boolean),
      ...externalFundingSources,
    ]),
  ]
  const mooNo = village?.moo_no
  const subdistrict = String(village?.subdistrict ?? '').trim()
  const villageName = String(village?.village_name ?? '').trim()
  const mooLabel = mooNo == null ? '' : `หมู่ที่ ${mooNo}`
  const subLabel = subdistrict ? `ต.${subdistrict}` : ''
  const villageLabel = [mooLabel, villageName, subLabel].filter(Boolean).join(' ').trim()
  const budgetYearRows = Array.isArray(row.project_budget_year) ? row.project_budget_year : []
  const budgetYears = [
    ...new Set(
      budgetYearRows
        .map((item) => Number(item?.fiscal_year))
        .filter((year) => Number.isFinite(year)),
    ),
  ].sort((a, b) => b - a)
  // ยอดงบประมาณรายปี (ใช้กับหน้าสถิติฝั่งประชาชน) — key เป็น string ปี พ.ศ.
  const budgetYearAmounts = Object.fromEntries(
    budgetYearRows
      .filter((item) => Number.isFinite(Number(item?.fiscal_year)))
      .map((item) => [String(Number(item.fiscal_year)), toNum(item?.amount) ?? 0]),
  )

  return {
    id,
    name: String(row.project_name ?? '').trim(),
    objective: String(row.objective ?? '').trim(),
    purpose: String(row.purpose ?? '').trim(),
    status: String(row.progress_status ?? '').trim(),
    planYear: row.plan_year == null ? null : Number(row.plan_year),
    // plan_end_year อาจไม่ถูก select ในทุก query; ถ้า DB ไม่มีคอลัมน์นี้จะ fallback ตอน select
    planEndYear: row.plan_end_year == null ? null : Number(row.plan_end_year),
    proposedYear: row.proposed_year == null ? null : Number(row.proposed_year),
    ranking: row.ranking == null ? null : Number(row.ranking),
    structureStatus: String(row.structure_status ?? '').trim(),
    infraType: String(infra?.type_name ?? '').trim(),
    strategyName: String(strategy?.strategy_name ?? '').trim(),
    budgetYear: row.budget_year == null ? null : Number(row.budget_year),
    budgetYears,
    budgetYearAmounts,
    budgetAmount: toNum(budget?.budget_amount),
    latitude: toNum(budget?.latitude),
    longitude: toNum(budget?.longitude),
    locationText: String(budget?.location_text ?? '').trim(),
    actualStart: plan?.actual_start ?? null,
    plannedStart: plan?.planned_start ?? null,
    plannedEnd: plan?.planned_end ?? null,
    actualEnd: plan?.actual_end ?? null,
    agencies,
    fundingSources,
    villageId: row.village_id == null ? '' : String(row.village_id),
    villageName: villageLabel,
    mooNo: mooNo == null ? null : Number(mooNo),
    subdistrict,
  }
}

function normalizeProjectDetail(row, extra = {}) {
  const base = normalizeProject(row)
  const plan = firstOf(row.project_plan)
  const budget = firstOf(row.project_location_budget)
  const village = firstOf(row.village)
  const infra = firstOf(row.infra_type)
  const attachments = Array.isArray(extra.attachments)
    ? extra.attachments
    : Array.isArray(row.project_attachment)
      ? row.project_attachment
      : []
  const notes = Array.isArray(extra.notes)
    ? extra.notes
    : Array.isArray(row.project_note)
      ? row.project_note
      : []

  const beforeImages = []
  const afterImages = []
  const allAttachments = []
  for (const item of attachments) {
    const docType = String(firstOf(item?.doc_type)?.doc_type_name ?? '').trim()
    const filePath = String(item?.file_path ?? '').trim()
    const name = String(item?.file_name ?? '').trim()
    if (!filePath) continue
    const file = { url: '', name: name || filePath.split('/').pop() || 'ไฟล์แนบ', path: filePath, docType }
    allAttachments.push(file)
    if (!isImagePath(filePath)) continue
    // เก็บ path ไว้ก่อน แล้วค่อยสร้าง signed URL ตอนอ่าน/ตอน render (URL มีอายุ)
    const img = { url: '', name, path: filePath, docType }
    if (docType.includes('ก่อน')) beforeImages.push(img)
    else if (docType.includes('หลัง')) afterImages.push(img)
  }

  const latestNote = notes
    .map((n) => ({ content: String(n?.content ?? '').trim(), createdAt: n?.created_at ?? null }))
    .filter((n) => n.content)
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0]
  const cancelReason = String(extra.cancelReason ?? row.cancel_reason ?? '').trim()

  // project_budget_year อาจไม่ถูก select ในทุก query; ถ้า DB ไม่มีคอลัมน์นี้จะ fallback ตอน select
  const budgetYearRows = Array.isArray(row.project_budget_year) ? row.project_budget_year : []
  const budgetYears = Array.isArray(extra.budgetYears)
    ? extra.budgetYears
    : budgetYearRows.length
      ? budgetYearRows
          .map((item) => Number(item?.fiscal_year))
          .filter((year) => Number.isFinite(year))
          .sort((a, b) => b - a)
      : []
  const budgetYearAmounts =
    budgetYearRows.length > 0
      ? Object.fromEntries(
          budgetYearRows
            .filter((item) => Number.isFinite(Number(item?.fiscal_year)))
            .map((item) => [String(Number(item.fiscal_year)), toNum(item?.amount) ?? 0]),
        )
      : base.budgetYearAmounts || {}

  const plannedEnd = plan?.planned_end ?? base.plannedEnd ?? null
  const actualEnd = plan?.actual_end ?? base.actualEnd ?? null
  const isDelayed =
    base.status === 'COMPLETED' && !!plannedEnd && !!actualEnd && String(actualEnd) > String(plannedEnd)

  const villageName = village
    ? String(village.village_name ?? '').trim() ||
      (village.moo_no != null ? `หมู่ที่ ${village.moo_no}` : '')
    : base.villageName
  const subdistrict = String(village?.subdistrict ?? base.subdistrict ?? '').trim()

  return {
    ...base,
    purpose: String(extra.purpose ?? base.purpose ?? '').trim(),
    structureStatus: String(row.structure_status ?? base.structureStatus ?? '').trim(),
    proposedYear: row.proposed_year == null ? base.proposedYear ?? null : Number(row.proposed_year),
    budgetYears,
    budgetYearAmounts,
    villageId: String(row.village_id ?? village?.village_id ?? base.villageId ?? ''),
    villageName,
    subdistrict,
    infraType: String(infra?.type_name ?? base.infraType ?? '').trim(),
    plannedStart: plan?.planned_start ?? base.plannedStart ?? null,
    plannedEnd,
    actualStart: plan?.actual_start ?? base.actualStart ?? null,
    actualEnd,
    budgetAmount: toNum(budget?.budget_amount),
    latitude: toNum(budget?.latitude),
    longitude: toNum(budget?.longitude),
    locationText: String(budget?.location_text ?? '').trim(),
    beforeImages,
    afterImages,
    attachments: allAttachments,
    // หมายเหตุ: ใช้เหตุผลยกเลิกเมื่อเป็นโครงการที่ถูกยกเลิก; ถ้าไม่มีให้ fallback ไป note ล่าสุด
    note: base.status === 'CANCELLED' ? (cancelReason || latestNote?.content || '') : (latestNote?.content || ''),
    isDelayed,
  }
}

export function getCachedVillage(villageId) {
  const id = String(villageId ?? '')
  if (!id) return null
  return getCachedVillages()?.find((village) => village.id === id) ?? null
}

export async function getVillage(villageId, { force = false } = {}) {
  const id = String(villageId ?? '')
  if (!id) return null

  const cached = !force ? getCachedVillage(id) : null
  if (cached) return cached

  const { data, error } = await supabase
    .from('village')
    .select('village_id, village_name, moo_no, subdistrict')
    .eq('village_id', id)
    .eq('is_active', true)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return normalizeVillage(data, null)
}

function normalizeYear(year) {
  if (year === '' || year == null) return null
  if (year === UNAPPROVED_YEAR) return UNAPPROVED_YEAR
  const value = Number(year)
  return Number.isFinite(value) && value > 0 ? value : null
}

function projectKey(villageId, year) {
  return `${villageId}:${year == null ? 'all' : year}`
}

function readStoredProjects(villageId, year) {
  const parsed = readStoredJson(`${PROJECTS_STORAGE_PREFIX}${projectKey(villageId, year)}`)
  if (!Array.isArray(parsed?.data)) return null
  return {
    data: parsed.data.filter((project) => project && project.id && project.name),
    at: Number(parsed.at) || 0,
  }
}

function writeStoredProjects(villageId, year, data) {
  writeStoredJson(`${PROJECTS_STORAGE_PREFIX}${projectKey(villageId, year)}`, { at: Date.now(), data })
}

function cacheProjects(villageId, year, data) {
  projectCache.set(projectKey(villageId, year), { data, at: Date.now() })
  writeStoredProjects(villageId, year, data)
  return data
}

export function getCachedProjects(villageId, year = null) {
  const id = String(villageId ?? '')
  if (!id) return null

  const selectedYear = normalizeYear(year)
  const key = projectKey(id, selectedYear)
  const cached = projectCache.get(key)
  if (cached) return cached.data

  const stored = readStoredProjects(id, selectedYear)
  if (!stored) return null
  projectCache.set(key, stored)
  return stored.data
}

export async function listProjectsByVillage(villageId, { force = false, year = null } = {}) {
  const id = String(villageId ?? '')
  if (!id) return []

  const selectedYear = normalizeYear(year)
  const key = projectKey(id, selectedYear)

  const cached = projectCache.get(key)
  const fresh = cached && Date.now() - cached.at < CACHE_TTL_MS
  if (!force && fresh) return cached.data
  if (!force && projectInflight.has(key)) return projectInflight.get(key)

  const request = (async () => {
    let projectIds = null
    let approvedIds = null

    if (selectedYear === UNAPPROVED_YEAR) {
      // ยังไม่ได้รับอนุมัติ = ไม่มีแถวใน project_budget_year เลย
      const { data: yearRows, error: yearError } = await supabase
        .from('project_budget_year')
        .select('project_id')

      if (yearError) {
        throw new Error(`ยังไม่สามารถกรองโครงการที่ยังไม่ได้รับอนุมัติได้: ${yearError.message ?? ''}`.trim())
      }

      approvedIds = [
        ...new Set((yearRows ?? []).map((row) => Number(row.project_id)).filter(Number.isFinite)),
      ]
      // ถ้าไม่มีแถวเลย แปลว่าทุกโครงการยังไม่ติ๊กปี → ไม่ต้องใส่เงื่อนไข .not
    } else if (selectedYear != null) {
      const { data: yearRows, error: yearError } = await supabase
        .from('project_budget_year')
        .select('project_id')
        .eq('fiscal_year', selectedYear)

      if (yearError) {
        throw new Error(`ยังไม่สามารถกรองปีงบประมาณที่อนุมัติได้: ${yearError.message ?? ''}`.trim())
      }

      projectIds = [...new Set((yearRows ?? []).map((row) => row.project_id))]
      if (!projectIds.length) return cacheProjects(id, selectedYear, [])
    }

    // strategy/plan_end_year อาจยังไม่มีใน DB บาง environment → ลอง select แบบเต็มก่อน แล้วค่อยถอยทีละ level
    // ไม่ select project_plan แล้ว เพราะหน้าการ์ดไม่ได้โชว์วันที่เริ่มแล้ว
    const selects = [
      [
        'project_id, project_name, objective, progress_status, plan_year, plan_end_year, ranking',
        'infra_type:infra_type_id(type_name)',
        'strategy:strategy_id(strategy_name)',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, plan_year, plan_end_year',
        'infra_type:infra_type_id(type_name)',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, plan_year',
        'infra_type:infra_type_id(type_name)',
        'strategy:strategy_id(strategy_name)',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, plan_year',
        'infra_type:infra_type_id(type_name)',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, plan_year',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      'project_id, project_name, objective, progress_status, plan_year, ranking',
      'project_id, project_name, objective, progress_status, plan_year',
    ]

    let data = null
    let lastError = null

    for (const select of selects) {
      let query = supabase
        .from('project')
        .select(select)
        .eq('village_id', id)
        .eq('is_deleted', false)
        .neq('progress_status', 'DRAFT')
        .order('created_at', { ascending: false })

      if (projectIds) query = query.in('project_id', projectIds)

      const { data: rows, error } = await query
      if (!error) {
        data = rows
        lastError = null
        break
      }
      lastError = error
    }

    if (lastError) throw lastError

    // ยังไม่ได้รับอนุมัติ: ตัดโครงการที่ต้องมีแถว project_budget_year ออกฝั่ง client
    // (ใช้ .not('project_id','in',...) ไม่ได้เพราะค่าอาจเป็น bigint จำนวนมาก)
    const approvedSet = new Set(approvedIds ?? [])
    const approvedFiltered = approvedSet.size
      ? (data ?? []).filter((row) => !approvedSet.has(Number(row.project_id)))
      : (data ?? [])

    const projects = approvedFiltered.map(normalizeProject).filter((project) => project.id && project.name)
    return cacheProjects(id, selectedYear, projects)
  })()

  projectInflight.set(key, request)
  try {
    return await request
  } finally {
    projectInflight.delete(key)
  }
}

function readStoredProjectDetail(projectId) {
  const parsed = readStoredJson(`${PROJECT_DETAIL_STORAGE_PREFIX}${projectId}`)
  if (!parsed?.data?.id) return null
  return { data: parsed.data, at: Number(parsed.at) || 0 }
}

function writeStoredProjectDetail(projectId, data) {
  writeStoredJson(`${PROJECT_DETAIL_STORAGE_PREFIX}${projectId}`, { at: Date.now(), data })
}

export function getCachedProjectDetail(projectId) {
  const id = String(projectId ?? '')
  if (!id) return null
  const cached = projectDetailCache.get(id)
  if (cached) return cached.data
  const stored = readStoredProjectDetail(id)
  if (!stored) return null
  projectDetailCache.set(id, stored)
  return stored.data
}


const ALL_PROJECTS_STORAGE_PREFIX = 'pc:public:all-projects:v6:'

function allProjectsKey(year) {
  return `${year == null ? 'all' : year}`
}

function readStoredAllProjects(year) {
  const parsed = readStoredJson(`${ALL_PROJECTS_STORAGE_PREFIX}${allProjectsKey(year)}`)
  if (!Array.isArray(parsed?.data)) return null
  return {
    data: parsed.data.filter((project) => project && project.id && project.name),
    at: Number(parsed.at) || 0,
  }
}

function writeStoredAllProjects(year, data) {
  writeStoredJson(`${ALL_PROJECTS_STORAGE_PREFIX}${allProjectsKey(year)}`, { at: Date.now(), data })
}

export function getCachedAllProjects(year = null) {
  const selectedYear = normalizeYear(year)
  const key = `all:${selectedYear == null ? 'all' : selectedYear}`
  const cached = projectCache.get(key)
  if (cached) return cached.data
  const stored = readStoredAllProjects(selectedYear)
  if (!stored) return null
  projectCache.set(key, stored)
  return stored.data
}

export async function listAllProjects({ force = false, year = null } = {}) {
  const selectedYear = normalizeYear(year)
  const key = `all:${selectedYear == null ? 'all' : selectedYear}`

  const cached = projectCache.get(key)
  const fresh = cached && Date.now() - cached.at < CACHE_TTL_MS
  if (!force && fresh) return cached.data
  if (!force && projectInflight.has(key)) return projectInflight.get(key)

  const request = (async () => {
    let projectIds = null
    let approvedIds = null

    if (selectedYear === UNAPPROVED_YEAR) {
      const { data: yearRows, error: yearError } = await supabase
        .from('project_budget_year')
        .select('project_id')
      if (yearError) {
        throw new Error(`ไม่สามารถตรวจสอบปีงบประมาณที่ได้รับอนุมัติได้: ${yearError.message ?? ''}`.trim())
      }
      approvedIds = [
        ...new Set((yearRows ?? []).map((row) => Number(row.project_id)).filter(Number.isFinite)),
      ]
    } else if (selectedYear != null) {
      const { data: yearRows, error: yearError } = await supabase
        .from('project_budget_year')
        .select('project_id')
        .eq('fiscal_year', selectedYear)
      if (yearError) {
        throw new Error(`ไม่สามารถตรวจสอบโครงการตามปีงบประมาณได้: ${yearError.message ?? ''}`.trim())
      }
      projectIds = [...new Set((yearRows ?? []).map((row) => row.project_id))]
      if (!projectIds.length) {
        projectCache.set(key, { data: [], at: Date.now() })
        writeStoredAllProjects(selectedYear, [])
        return []
      }
    }

    const selects = [
      [
        'project_id, project_name, objective, progress_status, plan_year, plan_end_year, village_id, ranking',
        'village:village_id(village_id, village_name, moo_no, subdistrict)',
        'infra_type:infra_type_id(type_name)',
        'strategy:strategy_id(strategy_name)',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_budget_year(fiscal_year, amount)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, plan_year, plan_end_year, village_id',
        'village:village_id(village_id, village_name, moo_no, subdistrict)',
        'infra_type:infra_type_id(type_name)',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_budget_year(fiscal_year, amount)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, plan_year, village_id',
        'village:village_id(village_id, village_name, moo_no, subdistrict)',
        'infra_type:infra_type_id(type_name)',
        'strategy:strategy_id(strategy_name)',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_budget_year(fiscal_year, amount)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, plan_year, village_id',
        'village:village_id(village_id, village_name, moo_no, subdistrict)',
        'project_location_budget(budget_amount, latitude, longitude, location_text)',
        'project_budget_year(fiscal_year, amount)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      'project_id, project_name, objective, progress_status, plan_year, village_id, ranking',
      'project_id, project_name, objective, progress_status, plan_year, village_id',
    ]

    let data = null
    let lastError = null
    for (const select of selects) {
      let query = supabase
        .from('project')
        .select(select)
        .eq('is_deleted', false)
        .neq('progress_status', 'DRAFT')
        .order('created_at', { ascending: false })
      if (projectIds) query = query.in('project_id', projectIds)
      const { data: rows, error } = await query
      if (!error) {
        data = rows
        lastError = null
        break
      }
      lastError = error
    }
    if (lastError) throw lastError

    const approvedSet = new Set(approvedIds ?? [])
    const approvedFiltered = approvedSet.size
      ? (data ?? []).filter((row) => !approvedSet.has(Number(row.project_id)))
      : (data ?? [])

    const projects = approvedFiltered.map(normalizeProject).filter((project) => project.id && project.name)
    projectCache.set(key, { data: projects, at: Date.now() })
    writeStoredAllProjects(selectedYear, projects)
    return projects
  })()

  projectInflight.set(key, request)
  try {
    return await request
  } finally {
    projectInflight.delete(key)
  }
}

export async function getPublicProjectById(projectId, { force = false } = {}) {
  const id = String(projectId ?? '')
  if (!id) return null

  const cached = projectDetailCache.get(id)
  const fresh = cached && Date.now() - cached.at < CACHE_TTL_MS
  // ถึงจะติด cache ก็สร้าง signed URL ใหม่ทุกครั้ง เพราะ URL มีอายุ
  if (!force && fresh) return hydrateImageUrls(cached.data)
  if (!force && projectDetailInflight.has(id)) return projectDetailInflight.get(id)

  const request = (async () => {
    const selects = [
      [
        'project_id, project_name, objective, progress_status, structure_status, plan_year, plan_end_year, proposed_year, village_id, cancel_reason, ranking',
        'village:village_id(village_id, village_name, moo_no, subdistrict)',
        'infra_type:infra_type_id(type_name)',
        'strategy:strategy_id(strategy_name)',
        'project_location_budget(latitude, longitude, location_text, budget_amount)',
        'project_budget_year(fiscal_year, amount)',
        'project_plan(planned_start, planned_end, actual_start, actual_end)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
        'project_attachment(file_name, file_path, doc_type:doc_type_id(doc_type_name))',
        'project_note(content, note_type, created_at)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, structure_status, plan_year, proposed_year, village_id, cancel_reason',
        'village:village_id(village_id, village_name, moo_no, subdistrict)',
        'infra_type:infra_type_id(type_name)',
        'strategy:strategy_id(strategy_name)',
        'project_location_budget(latitude, longitude, location_text, budget_amount)',
        'project_plan(planned_start, planned_end, actual_start, actual_end)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, structure_status, plan_year, plan_end_year, proposed_year, village_id',
        'village:village_id(village_id, village_name, moo_no, subdistrict)',
        'infra_type:infra_type_id(type_name)',
        'strategy:strategy_id(strategy_name)',
        'project_location_budget(latitude, longitude, location_text, budget_amount)',
        'project_budget_year(fiscal_year, amount)',
        'project_plan(planned_start, planned_end, actual_start, actual_end)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
        'project_attachment(file_name, file_path, doc_type:doc_type_id(doc_type_name))',
        'project_note(content, note_type, created_at)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, structure_status, plan_year, proposed_year, village_id',
        'village:village_id(village_id, village_name, moo_no, subdistrict)',
        'infra_type:infra_type_id(type_name)',
        'strategy:strategy_id(strategy_name)',
        'project_location_budget(latitude, longitude, location_text, budget_amount)',
        'project_plan(planned_start, planned_end, actual_start, actual_end)',
        'project_agency(agency(agency_name))',
        'project_funding_source(funding_source:funding_source_id(source_name))',
        'project_external_funding_source(source_name)',
        'project_external_agency(agency_name)',
      ].join(', '),
      'project_id, project_name, objective, progress_status, structure_status, plan_year, proposed_year, village_id, cancel_reason, ranking',
      'project_id, project_name, objective, progress_status, plan_year, village_id, ranking',
      'project_id, project_name, objective, progress_status, plan_year, village_id, cancel_reason',
      'project_id, project_name, objective, progress_status, plan_year, village_id',
    ]

    let data = null
    let lastError = null
    for (const select of selects) {
      const { data: row, error } = await supabase
        .from('project')
        .select(select)
        .eq('project_id', id)
        .eq('is_deleted', false)
        .neq('progress_status', 'DRAFT')
        .maybeSingle()
      if (!error) {
        data = row
        lastError = null
        break
      }
      lastError = error
    }

    if (lastError) throw lastError
    if (!data) return null

    const extra = {}

    // วัตถุประสงค์ (migration 0015) — ดึงแยกเพื่อให้หน้ารายละเอียดยังทำงานได้ก่อนรัน SQL
    if (!('purpose' in data)) {
      const { data: purposeRow, error: purposeError } = await supabase
        .from('project')
        .select('purpose')
        .eq('project_id', id)
        .maybeSingle()
      if (!purposeError) extra.purpose = purposeRow?.purpose ?? ''
      else console.warn('Failed to load project purpose', purposeError)
    }

    if (!('project_attachment' in data)) {
      const { data: rows, error } = await supabase
        .from('project_attachment')
        .select('file_name, file_path, doc_type:doc_type_id(doc_type_name)')
        .eq('project_id', id)
      if (!error) extra.attachments = rows ?? []
      else console.warn('Failed to load project attachments', error)
    }

    if (!('project_note' in data)) {
      const { data: rows, error } = await supabase
        .from('project_note')
        .select('content, note_type, created_at')
        .eq('project_id', id)
      if (!error) extra.notes = rows ?? []
      else console.warn('Failed to load project notes', error)
    }

    if (!('project_budget_year' in data)) {
      const { data: rows, error } = await supabase
        .from('project_budget_year')
        .select('fiscal_year')
        .eq('project_id', id)
      if (!error) {
        extra.budgetYears = (rows ?? [])
          .map((item) => Number(item?.fiscal_year))
          .filter((year) => Number.isFinite(year))
          .sort((a, b) => b - a)
      } else {
        console.warn('Failed to load project budget years', error)
      }
    }

    if (!('cancel_reason' in data)) {
      const { data: row, error } = await supabase
        .from('project')
        .select('cancel_reason')
        .eq('project_id', id)
        .eq('is_deleted', false)
        .maybeSingle()
      if (!error) extra.cancelReason = row?.cancel_reason ?? ''
      else console.warn('Failed to load cancel reason', error)
    }

    const project = await hydrateImageUrls(normalizeProjectDetail(data, extra))
    projectDetailCache.set(id, { data: project, at: Date.now() })
    writeStoredProjectDetail(id, project)
    return project
  })()

  projectDetailInflight.set(id, request)
  try {
    return await request
  } finally {
    projectDetailInflight.delete(id)
  }
}



// สรุปสถิติสำหรับหน้าภาพรวมฝั่งประชาชน (คำนวณจากรายการโครงการที่โหลดมาทั้งหมด)
// กติกาเดียวกับหน้าสถิติฝั่งเจ้าหน้าที่: ตัดโครงการที่ยกเลิกออกจากการนับและงบประมาณ
export function summarizePublicStatistics(
  projects,
  { planStartYear = 0, planEndYear = 0, fiscalYear = '', villageId = '', status = '' } = {},
) {
  const list = Array.isArray(projects) ? projects : []
  const planStart = Number(planStartYear) || 0
  const planEnd = Number(planEndYear) || planStart
  const fy = fiscalYear === '' || fiscalYear == null ? '' : String(fiscalYear)
  const isUnapproved = fy === UNAPPROVED_YEAR
  const villageFilter = villageId == null ? '' : String(villageId)
  const statusFilter = status == null ? '' : String(status)

  function inPlan(project) {
    if (!planStart) return true
    const start = Number(project?.planYear) || 0
    if (!start) return false
    const end = Number(project?.planEndYear) || start
    return start <= planEnd && end >= planStart
  }

  function inYear(project) {
    if (fy === '') return true
    const years = Array.isArray(project?.budgetYears) ? project.budgetYears : []
    if (isUnapproved) return years.length === 0
    return years.includes(Number(fy))
  }

  function budgetOf(project) {
    const byYear = project?.budgetYearAmounts || {}
    if (fy && !isUnapproved && Object.prototype.hasOwnProperty.call(byYear, fy)) {
      return Number(byYear[fy]) || 0
    }
    return Number(project?.budgetAmount) || 0
  }

  const activeProjects = list.filter(
    (project) =>
      project &&
      project.status !== PROJECT_STATUS.DRAFT &&
      project.status !== PROJECT_STATUS.CANCELLED &&
      inPlan(project) &&
      inYear(project) &&
      (!villageFilter || String(project.villageId ?? '') === villageFilter) &&
      (!statusFilter || project.status === statusFilter),
  )

  const statusCounts = {
    [PROJECT_STATUS.PENDING_APPROVAL]: 0,
    [PROJECT_STATUS.BUDGET_APPROVED]: 0,
    [PROJECT_STATUS.IN_PROGRESS]: 0,
    [PROJECT_STATUS.COMPLETED]: 0,
  }
  let totalBudget = 0
  const budgetMap = new Map()
  const villageMap = new Map()

  for (const project of activeProjects) {
    if (statusCounts[project.status] !== undefined) statusCounts[project.status] += 1
    const budget = budgetOf(project)
    totalBudget += budget

    // งบประมาณรายปี: ใช้ยอดตามปีงบ ถ้าไม่มีใช้ยอดรวมของโครงการ
    const entries = Object.entries(project.budgetYearAmounts || {}).filter(
      ([, amount]) => Number(amount) > 0,
    )
    if (entries.length) {
      for (const [year, amount] of entries) {
        if (fy && !isUnapproved && String(year) !== fy) continue
        const row = budgetMap.get(String(year)) || { label: String(year), value: 0, count: 0 }
        row.value += Number(amount) || 0
        row.count += 1
        budgetMap.set(String(year), row)
      }
    } else if (budget > 0) {
      const label = 'ไม่ระบุปี'
      const row = budgetMap.get(label) || { label, value: 0, count: 0 }
      row.value += budget
      row.count += 1
      budgetMap.set(label, row)
    }

    const villageKey = project.villageId
      ? `id:${project.villageId}`
      : `name:${project.villageName || ''}`
    const mooNo = Number(project.mooNo)
    const villageRow = villageMap.get(villageKey) || {
      id: project.villageId || '',
      label: String(project.villageName || '').trim() || 'ไม่ระบุหมู่บ้าน',
      mooNo: Number.isFinite(mooNo) ? mooNo : 999,
      subdistrict: String(project.subdistrict ?? '').trim(),
      total: 0,
      completed: 0,
      budget: 0,
    }
    villageRow.total += 1
    if (project.status === PROJECT_STATUS.COMPLETED) villageRow.completed += 1
    villageRow.budget += budget
    villageMap.set(villageKey, villageRow)
  }

  const totalProjects = activeProjects.length
  const completed = statusCounts[PROJECT_STATUS.COMPLETED]

  return {
    totals: {
      projects: totalProjects,
      budget: totalBudget,
      completed,
      completionPercent: totalProjects ? Math.round((completed / totalProjects) * 100) : 0,
    },
    statusCounts,
    budgetByYear: [...budgetMap.values()].sort((a, b) => {
      if (a.label === 'ไม่ระบุปี') return 1
      if (b.label === 'ไม่ระบุปี') return -1
      return Number(a.label) - Number(b.label)
    }),
    villages: [...villageMap.values()]
      .filter((row) => row.total > 0 || row.budget > 0)
      .sort((a, b) => compareVillageOrder(a, b) || a.label.localeCompare(b.label, 'th'))
      .map((row) => ({
        ...row,
        percent: row.total ? Math.round((row.completed / row.total) * 100) : 0,
      })),
  }
}
