import { supabase } from './supabase'

const CACHE_TTL_MS = 60_000
const STORAGE_KEY = 'pc:public:villages:v1'
const PROJECTS_STORAGE_PREFIX = 'pc:public:village-projects:v1:'
const PROJECT_DETAIL_STORAGE_PREFIX = 'pc:public:project-detail:v1:'
const STORAGE_BUCKET = 'project-docs'

let cachedVillages = null
let cachedAt = 0
let inflight = null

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

function normalizeVillage(row, projectCountMap) {
  const id = String(row.village_id ?? '')
  const mooNo = row.moo_no
  const villageName = String(row.village_name ?? '').trim()
  const mooLabel = mooNo == null ? '' : `หมู่ที่ ${mooNo}`
  const projectCount = projectCountMap?.get(id)

  return {
    id,
    name: [mooLabel, villageName].filter(Boolean).join(' ').trim() || `หมู่บ้าน ${id}`,
    description: '',
    projectCount: Number.isFinite(projectCount) ? projectCount : null,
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

async function fetchProjectCountMap() {
  const { data, error } = await supabase
    .from('project')
    .select('village_id')
    .eq('is_deleted', false)

  if (error) throw error

  const map = new Map()
  for (const row of data ?? []) {
    const id = String(row.village_id ?? '')
    if (!id) continue
    map.set(id, (map.get(id) ?? 0) + 1)
  }
  return map
}

export async function listVillages({ force = false } = {}) {
  const fresh = cachedVillages && Date.now() - cachedAt < CACHE_TTL_MS
  if (!force && fresh) return cachedVillages
  if (!force && inflight) return inflight

  inflight = (async () => {
    const [villagesResult, countsResult] = await Promise.allSettled([
      supabase
        .from('village')
        .select('village_id, village_name, moo_no')
        .eq('is_active', true)
        .order('moo_no', { ascending: true })
        .order('village_name', { ascending: true }),
      fetchProjectCountMap(),
    ])

    if (villagesResult.status !== 'fulfilled') throw villagesResult.reason
    const { data, error } = villagesResult.value
    if (error) throw error

    const projectCountMap = countsResult.status === 'fulfilled' ? countsResult.value : null

    cachedVillages = (data ?? [])
      .map((row) => normalizeVillage(row, projectCountMap))
      .filter((village) => village.id)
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
  return /\.(png|jpe?g|webp|gif|svg|avif)$/i.test(String(path ?? ''))
}

function attachmentUrl(filePath) {
  const path = String(filePath ?? '').trim()
  if (!path) return ''
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(path)
  return data?.publicUrl || ''
}

function normalizeProject(row) {
  const id = String(row.project_id ?? '')
  const budget = firstOf(row.project_location_budget)
  const plan = firstOf(row.project_plan)
  const agencies = Array.isArray(row.project_agency)
    ? row.project_agency
        .map((item) => String(firstOf(item?.agency)?.agency_name ?? item?.agency_name ?? '').trim())
        .filter(Boolean)
    : []

  return {
    id,
    name: String(row.project_name ?? '').trim(),
    objective: String(row.objective ?? '').trim(),
    status: String(row.progress_status ?? '').trim(),
    planYear: row.plan_year == null ? null : Number(row.plan_year),
    budgetAmount: toNum(budget?.budget_amount),
    actualStart: plan?.actual_start ?? null,
    plannedStart: plan?.planned_start ?? null,
    agencies,
  }
}

function normalizeProjectDetail(row) {
  const base = normalizeProject(row)
  const plan = firstOf(row.project_plan)
  const budget = firstOf(row.project_location_budget)
  const village = firstOf(row.village)
  const infra = firstOf(row.infra_type)
  const attachments = Array.isArray(row.project_attachment) ? row.project_attachment : []
  const notes = Array.isArray(row.project_note) ? row.project_note : []

  const beforeImages = []
  const afterImages = []
  for (const item of attachments) {
    const docType = String(firstOf(item?.doc_type)?.doc_type_name ?? '').trim()
    const filePath = String(item?.file_path ?? '').trim()
    const url = attachmentUrl(filePath)
    if (!url || !isImagePath(filePath)) continue
    const img = { url, name: String(item?.file_name ?? '').trim() }
    if (docType.includes('ก่อน')) beforeImages.push(img)
    else if (docType.includes('หลัง')) afterImages.push(img)
  }

  const latestNote = notes
    .map((n) => ({ content: String(n?.content ?? '').trim(), createdAt: n?.created_at ?? null }))
    .filter((n) => n.content)
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')))[0]

  const plannedEnd = plan?.planned_end ?? null
  const actualEnd = plan?.actual_end ?? null
  const isDelayed =
    base.status === 'COMPLETED' && !!plannedEnd && !!actualEnd && String(actualEnd) > String(plannedEnd)

  return {
    ...base,
    villageId: String(row.village_id ?? village?.village_id ?? ''),
    villageName: village
      ? String(village.village_name ?? '').trim() ||
        (village.moo_no != null ? `หมู่ที่ ${village.moo_no}` : '')
      : '',
    infraType: String(infra?.type_name ?? '').trim(),
    plannedEnd,
    actualStart: plan?.actual_start ?? null,
    actualEnd,
    budgetAmount: toNum(budget?.budget_amount),
    latitude: toNum(budget?.latitude),
    longitude: toNum(budget?.longitude),
    locationText: String(budget?.location_text ?? '').trim(),
    beforeImages,
    afterImages,
    note: latestNote?.content ?? '',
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
    .select('village_id, village_name, moo_no')
    .eq('village_id', id)
    .eq('is_active', true)
    .maybeSingle()

  if (error) throw error
  if (!data) return null
  return normalizeVillage(data, null)
}

function readStoredProjects(villageId) {
  const parsed = readStoredJson(`${PROJECTS_STORAGE_PREFIX}${villageId}`)
  if (!Array.isArray(parsed?.data)) return null
  return {
    data: parsed.data.filter((project) => project && project.id && project.name),
    at: Number(parsed.at) || 0,
  }
}

function writeStoredProjects(villageId, data) {
  writeStoredJson(`${PROJECTS_STORAGE_PREFIX}${villageId}`, { at: Date.now(), data })
}

export function getCachedProjects(villageId) {
  const id = String(villageId ?? '')
  if (!id) return null
  const cached = projectCache.get(id)
  if (cached) return cached.data

  const stored = readStoredProjects(id)
  if (!stored) return null
  projectCache.set(id, stored)
  return stored.data
}

export async function listProjectsByVillage(villageId, { force = false } = {}) {
  const id = String(villageId ?? '')
  if (!id) return []

  const cached = projectCache.get(id)
  const fresh = cached && Date.now() - cached.at < CACHE_TTL_MS
  if (!force && fresh) return cached.data
  if (!force && projectInflight.has(id)) return projectInflight.get(id)

  const request = (async () => {
    const { data, error } = await supabase
      .from('project')
      .select(
        'project_id, project_name, objective, progress_status, plan_year, project_location_budget(budget_amount), project_plan(actual_start, planned_start), project_agency(agency(agency_name))',
      )
      .eq('village_id', id)
      .eq('is_deleted', false)
      .order('created_at', { ascending: false })

    if (error) throw error

    const projects = (data ?? []).map(normalizeProject).filter((project) => project.id && project.name)
    projectCache.set(id, { data: projects, at: Date.now() })
    writeStoredProjects(id, projects)
    return projects
  })()

  projectInflight.set(id, request)
  try {
    return await request
  } finally {
    projectInflight.delete(id)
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

export async function getPublicProjectById(projectId, { force = false } = {}) {
  const id = String(projectId ?? '')
  if (!id) return null

  const cached = projectDetailCache.get(id)
  const fresh = cached && Date.now() - cached.at < CACHE_TTL_MS
  if (!force && fresh) return cached.data
  if (!force && projectDetailInflight.has(id)) return projectDetailInflight.get(id)

  const request = (async () => {
    const selects = [
      [
        'project_id, project_name, objective, progress_status, plan_year, village_id',
        'village:village_id(village_id, village_name, moo_no)',
        'infra_type:infra_type_id(type_name)',
        'project_location_budget(latitude, longitude, location_text, budget_amount)',
        'project_plan(planned_start, planned_end, actual_start, actual_end)',
        'project_agency(agency(agency_name))',
        'project_attachment(file_name, file_path, doc_type:doc_type_id(doc_type_name))',
        'project_note(content, note_type, created_at)',
      ].join(', '),
      [
        'project_id, project_name, objective, progress_status, plan_year, village_id',
        'village:village_id(village_id, village_name, moo_no)',
        'infra_type:infra_type_id(type_name)',
        'project_location_budget(latitude, longitude, location_text, budget_amount)',
        'project_plan(planned_start, planned_end, actual_start, actual_end)',
        'project_agency(agency(agency_name))',
      ].join(', '),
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

    const project = normalizeProjectDetail(data)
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
