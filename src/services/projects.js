import { FISCAL_YEAR_FILTER } from '@/shared/constants/project'
import { PROJECT_STATUS } from '@/shared/constants/status'
import { guessMimeType } from '@/shared/utils/file'
import { supabase } from './supabase'

const MANAGE_SELECT_BASE = `
  project_id,
  project_name,
  objective,
  structure_status,
  progress_status,
  plan_year,
  plan_end_year,
  proposed_year,
  plan_period_id,
  strategy_id,
  cancel_reason,
  created_at,
  village:village_id ( village_id, village_name, moo_no, subdistrict ),
  infra_type:infra_type_id ( infra_type_id, type_name ),
  strategy:strategy_id ( strategy_id, strategy_name ),
  project_location_budget ( latitude, longitude, location_text, budget_amount, fiscal_year ),
  project_budget_year ( fiscal_year, amount ),
  project_plan ( planned_start, planned_end, actual_start, actual_end ),
  project_agency ( agency_id, agency_role, agency:agency_id ( agency_id, agency_name, agency_type ) ),
  project_attachment ( attachment_id )
`

// ตารางเชื่อมใหม่อาจยังไม่มีใน environment ที่ยังไม่รัน SQL → ถ้า select พังให้ถอยไปใช้ชุดเดิม
const MANAGE_SELECT = `${MANAGE_SELECT_BASE},
  ranking,
  project_funding_source ( funding_source_id, funding_source:funding_source_id ( funding_source_id, source_name ) ),
  project_external_agency ( agency_name ),
  project_external_funding_source ( source_name )
`

// ใช้เมื่อมีตารางแหล่งเงิน/หน่วยงานแล้ว แต่ยังไม่มีตารางแหล่งเงินอื่น ๆ
const MANAGE_SELECT_NO_EXTERNAL_FUNDING = `${MANAGE_SELECT_BASE},
  ranking,
  project_funding_source ( funding_source_id, funding_source:funding_source_id ( funding_source_id, source_name ) ),
  project_external_agency ( agency_name )
`

// fallback ชั้นกลาง: ตารางเชื่อมบางตัวใช้ไม่ได้ แต่คอลัมน์ ranking มีแล้ว
const MANAGE_SELECT_BASE_WITH_RANKING = `${MANAGE_SELECT_BASE}, ranking`

function firstOf(value) {
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function toRankingOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  return Number.isInteger(num) && num >= 1 ? num : null
}

// ปีที่เสนอแผน (พ.ศ.) ไม่บังคับ: ว่าง → null, ต้องเป็นปี พ.ศ. 4 หลักในช่วง 2400–2700
function toProposedYearOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isInteger(num) || num < 2400 || num > 2700) return null
  return num
}

// แปลง error จาก unique index (หมู่บ้าน + ปีแผน + ranking) เป็นข้อความที่อ่านรู้เรื่อง
function rethrowProjectSaveError(error) {
  const detail = `${error?.message ?? ''} ${error?.details ?? ''}`
  if (error?.code === '23505' && detail.includes('project_ranking_village_unique')) {
    throw new Error('ลำดับนี้ถูกใช้แล้วในหมู่บ้านนี้สำหรับช่วงปีแผนเดียวกัน กรุณากรอกลำดับอื่น')
  }
  throw error
}

function normalizeProject(row) {
  const budget = firstOf(row.project_location_budget)
  const plan = firstOf(row.project_plan)

  const fundingRows = Array.isArray(row.project_funding_source) ? row.project_funding_source : []
  const internalFundingSources = fundingRows
    .map((item) =>
      String(firstOf(item?.funding_source)?.source_name ?? item?.source_name ?? '').trim(),
    )
    .filter(Boolean)
  const fundingSourceIds = fundingRows
    .map((item) => Number(item?.funding_source_id))
    .filter((id) => Number.isFinite(id))
  // แหล่งเงินอื่น ๆ ที่พิมพ์เองรายโครงการ (ไม่ผูกกับ master funding_source)
  const externalFundingSources = Array.isArray(row.project_external_funding_source)
    ? row.project_external_funding_source
        .map((item) => String(item?.source_name ?? '').trim())
        .filter(Boolean)
    : []
  const fundingSources = [...new Set([...internalFundingSources, ...externalFundingSources])]
  const externalAgencies = Array.isArray(row.project_external_agency)
    ? row.project_external_agency
        .map((item) => String(item?.agency_name ?? '').trim())
        .filter(Boolean)
    : []

  return {
    id: row.project_id,
    code: '',
    name: row.project_name,
    objective: row.objective,
    purpose: row.purpose ?? '',
    structureStatus: row.structure_status,
    status: row.progress_status,
    progress: 0,
    planYear: row.plan_year,
    planEndYear: row.plan_end_year ?? row.plan_year,
    proposedYear: row.proposed_year == null ? null : Number(row.proposed_year),
    planPeriodId: row.plan_period_id ?? null,
    ranking: row.ranking == null ? null : Number(row.ranking),
    strategyId: row.strategy_id ?? null,
    strategyName: row.strategy?.strategy_name ?? '',
    cancelReason: row.cancel_reason ?? '',
    createdAt: row.created_at,
    villageId: row.village?.village_id ?? null,
    villageName: row.village?.village_name ?? '',
    mooNo: row.village?.moo_no ?? null,
    subdistrict: row.village?.subdistrict ?? '',
    infraTypeId: row.infra_type?.infra_type_id ?? null,
    typeName: row.infra_type?.type_name ?? '',
    budget: Number(budget?.budget_amount ?? 0),
    location: {
      latitude: budget?.latitude ?? null,
      longitude: budget?.longitude ?? null,
      text: budget?.location_text ?? '',
      fiscalYear: budget?.fiscal_year ?? null,
      fundingSources,
      fundingSourceName: fundingSources.join(' / '),
    },
    fundingSourceIds,
    fundingSources,
    externalFundingSources,
    externalAgencies,
    budgetYears: (row.project_budget_year ?? []).map((b) => b.fiscal_year),
    budgetYearAmounts: Object.fromEntries((row.project_budget_year ?? []).map((b) => [b.fiscal_year, b.amount])),

    plan: {
      plannedStart: plan?.planned_start ?? null,
      plannedEnd: plan?.planned_end ?? null,
      actualStart: plan?.actual_start ?? null,
      actualEnd: plan?.actual_end ?? null,
    },
    agencyIds: (row.project_agency ?? []).map((item) => item.agency_id),
    agencies: (row.project_agency ?? []).map((item) => ({
      id: item.agency_id,
      name: item.agency?.agency_name ?? '',
      type: item.agency?.agency_type ?? '',
      role: item.agency_role ?? 'SECONDARY',
    })),
    attachmentCount: (row.project_attachment ?? []).length,
    isDelayed: computeDelayed(row.progress_status, plan?.planned_end, plan?.actual_end),
  }
}

function computeDelayed(status, plannedEnd, actualEnd) {
  if (!plannedEnd) return false
  const today = new Date().toISOString().slice(0, 10)
  const end = actualEnd || today
  if (status === 'COMPLETED') return !!actualEnd && actualEnd > plannedEnd
  return plannedEnd < today
}

const PROJECT_DETAIL_SELECT_BASE = `
  project_id,
  project_name,
  objective,
  structure_status,
  progress_status,
  plan_year,
  plan_end_year,
  proposed_year,
  plan_period_id,
  strategy_id,
  cancel_reason,
  created_at,
  village:village_id ( village_id, village_name, moo_no, subdistrict ),
  infra_type:infra_type_id ( infra_type_id, type_name ),
  strategy:strategy_id ( strategy_id, strategy_name ),
  project_location_budget ( latitude, longitude, location_text, budget_amount, fiscal_year ),
  project_budget_year ( fiscal_year, amount ),
  project_plan ( planned_start, planned_end, actual_start, actual_end ),
  project_agency ( agency_id, agency_role, agency:agency_id ( agency_id, agency_name, agency_type ) ),
  project_attachment ( attachment_id, doc_type_id, file_name, file_path, uploaded_at, doc_type:doc_type_id ( doc_type_id, doc_type_name ) ),
  project_note ( note_id, note_type, content, created_at )
`

const PROJECT_DETAIL_SELECT = `${PROJECT_DETAIL_SELECT_BASE},
  ranking,
  project_funding_source ( funding_source_id, funding_source:funding_source_id ( funding_source_id, source_name ) ),
  project_external_agency ( agency_name ),
  project_external_funding_source ( source_name )
`

const PROJECT_DETAIL_SELECT_NO_EXTERNAL_FUNDING = `${PROJECT_DETAIL_SELECT_BASE},
  ranking,
  project_funding_source ( funding_source_id, funding_source:funding_source_id ( funding_source_id, source_name ) ),
  project_external_agency ( agency_name )
`

// fallback ชั้นกลาง: ตารางเชื่อมบางตัวใช้ไม่ได้ แต่คอลัมน์ ranking มีแล้ว
const PROJECT_DETAIL_SELECT_BASE_WITH_RANKING = `${PROJECT_DETAIL_SELECT_BASE}, ranking`

export async function fetchProject(projectId) {
  let { data, error } = await supabase
    .from('project')
    .select(PROJECT_DETAIL_SELECT)
    .eq('project_id', projectId)
    .maybeSingle()

  // fallback สำหรับ environment ที่ยังไม่ได้สร้างตารางเชื่อมใหม่ (ถอยทีละขั้น)
  if (error) {
    const retry = await supabase
      .from('project')
      .select(PROJECT_DETAIL_SELECT_NO_EXTERNAL_FUNDING)
      .eq('project_id', projectId)
      .maybeSingle()

    if (!retry.error) {
      data = retry.data
      error = null
    } else {
      const baseWithRanking = await supabase
        .from('project')
        .select(PROJECT_DETAIL_SELECT_BASE_WITH_RANKING)
        .eq('project_id', projectId)
        .maybeSingle()

      if (!baseWithRanking.error) {
        data = baseWithRanking.data
        error = null
      } else {
        const base = await supabase
          .from('project')
          .select(PROJECT_DETAIL_SELECT_BASE)
          .eq('project_id', projectId)
          .maybeSingle()
        data = base.data
        error = base.error
      }
    }
  }

  if (error) throw error
  if (!data) throw new Error('ไม่พบโครงการนี้')

  const normalized = normalizeProject(data)
  // วัตถุประสงค์ (migration 0015) — ดึงแยกเพื่อไม่ให้หน้าเดิมพังก่อนรัน SQL
  if (!('purpose' in data)) {
    const { data: purposeRow, error: purposeError } = await supabase
      .from('project')
      .select('purpose')
      .eq('project_id', projectId)
      .maybeSingle()
    if (!purposeError) normalized.purpose = purposeRow?.purpose ?? ''
  }
  const plan = Array.isArray(data.project_plan) ? (data.project_plan[0] ?? null) : data.project_plan

  normalized.budgetYears = (data.project_budget_year ?? []).map((b) => b.fiscal_year)
  normalized.budgetYearAmounts = Object.fromEntries((data.project_budget_year ?? []).map((b) => [b.fiscal_year, b.amount]))
  normalized.agencies = (data.project_agency ?? []).map((item) => ({
    id: item.agency_id,
    name: item.agency?.agency_name ?? '',
    type: item.agency?.agency_type ?? '',
    role: item.agency_role ?? 'SECONDARY',
  }))
  normalized.attachments = (data.project_attachment ?? []).map((item) => ({
    id: item.attachment_id,
    docTypeId: item.doc_type_id,
    docTypeName: item.doc_type?.doc_type_name ?? '',
    fileName: item.file_name,
    filePath: item.file_path,
    uploadedAt: item.uploaded_at,
  }))
  normalized.notes = (data.project_note ?? []).map((item) => ({
    id: item.note_id,
    type: item.note_type,
    content: item.content,
    createdAt: item.created_at,
  }))

  return normalized
}

export async function updateProjectCore(projectId, payload) {
  const planPeriodId =
    payload.planPeriodId && payload.planPeriodId !== 'legacy'
      ? Number(payload.planPeriodId)
      : null
  const updateData = {
    project_name: payload.name.trim(),
    infra_type_id: payload.infraTypeId,
    objective: payload.objective.trim(),
    purpose: String(payload.purpose ?? '').trim(),
    structure_status: payload.structureStatus,
    plan_year: payload.planYear,
    plan_end_year: payload.planEndYear ?? payload.planYear,
    proposed_year: toProposedYearOrNull(payload.proposedYear),
    strategy_id: payload.strategyId === '' || payload.strategyId === null ? null : Number(payload.strategyId),
  }
  if (payload.planPeriodId !== undefined) {
    updateData.plan_period_id = Number.isFinite(planPeriodId) ? planPeriodId : null
  }
  if (payload.ranking !== undefined) {
    updateData.ranking = toRankingOrNull(payload.ranking)
  }
  const { error } = await supabase
    .from('project')
    .update(updateData)
    .eq('project_id', projectId)

  if (error) rethrowProjectSaveError(error)
}

export async function upsertProjectLocationBudget(projectId, payload) {
  const toNumberOrNull = (value) => {
    if (value === '' || value === null || value === undefined) return null
    const num = Number(value)
    return Number.isFinite(num) ? num : null
  }
  const budget = toNumberOrNull(payload.budgetAmount)

  const { error } = await supabase
    .from('project_location_budget')
    .upsert(
      {
        project_id: projectId,
        latitude: toNumberOrNull(payload.latitude),
        longitude: toNumberOrNull(payload.longitude),
        location_text: payload.locationText?.trim() || null,
        // check constraint ของ DB กำหนด budget_amount > 0 → ค่าที่ไม่มากกว่า 0 เก็บเป็น null
        budget_amount: budget !== null && budget > 0 ? budget : null,
        fiscal_year: toNumberOrNull(payload.fiscalYear),
      },
      { onConflict: 'project_id' },
    )

  if (error) throw error
}

export async function upsertProjectPlan(projectId, payload) {
  const { error } = await supabase
    .from('project_plan')
    .upsert(
      {
        project_id: projectId,
        planned_start: payload.plannedStart || null,
        planned_end: payload.plannedEnd || null,
        actual_start: payload.actualStart || null,
        actual_end: payload.actualEnd || null,
      },
      { onConflict: 'project_id' },
    )

  if (error) throw error
}

export async function setProjectAgencies(projectId, agencies) {
  const { error: deleteError } = await supabase
    .from('project_agency')
    .delete()
    .eq('project_id', projectId)

  if (deleteError) throw deleteError

  const list = (agencies ?? []).map((a) =>
    typeof a === 'object' ? a : { id: a, role: 'SECONDARY' },
  )

  if (list.length) {
    const rows = list.map((a) => ({
      project_id: projectId,
      agency_id: Number(a.id ?? a.agencyId),
      agency_role: a.role ?? a.agencyRole ?? 'SECONDARY',
    }))
    const { error } = await supabase.from('project_agency').insert(rows)
    if (error) throw error
  }
}

// แหล่งเงินหลายรายการต่อโครงการ (ตารางเชื่อม) — เขียนใหม่ทั้งชุดทุกครั้ง
export async function setProjectFundingSources(projectId, fundingSourceIds) {
  const { error: deleteError } = await supabase
    .from('project_funding_source')
    .delete()
    .eq('project_id', projectId)

  if (deleteError) throw deleteError

  const ids = [...new Set((fundingSourceIds ?? []).map(Number).filter(Number.isFinite))]
  if (!ids.length) return

  const { error } = await supabase.from('project_funding_source').insert(
    ids.map((id) => ({ project_id: projectId, funding_source_id: id })),
  )

  if (error) throw error
}

// หน่วยงานภายนอกพิมพ์เองรายโครงการ — เก็บเป็นรายชื่อในตารางเชื่อม
export async function setProjectExternalAgencies(projectId, agencyNames) {
  const { error: deleteError } = await supabase
    .from('project_external_agency')
    .delete()
    .eq('project_id', projectId)

  if (deleteError) throw deleteError

  const names = [...new Set((agencyNames ?? []).map((name) => String(name ?? '').trim()).filter(Boolean))]
  if (!names.length) return

  const { error } = await supabase
    .from('project_external_agency')
    .insert(names.map((name) => ({ project_id: projectId, agency_name: name })))

  if (error) throw error
}

// แหล่งเงินอื่น ๆ ที่พิมพ์เองรายโครงการ — เขียนใหม่ทั้งชุดทุกครั้ง
export async function setProjectExternalFundingSources(projectId, sourceNames) {
  const { error: deleteError } = await supabase
    .from('project_external_funding_source')
    .delete()
    .eq('project_id', projectId)

  if (deleteError) throw deleteError

  const names = [...new Set((sourceNames ?? []).map((name) => String(name ?? '').trim()).filter(Boolean))]
  if (!names.length) return

  const { error } = await supabase
    .from('project_external_funding_source')
    .insert(names.map((name) => ({ project_id: projectId, source_name: name })))

  if (error) throw error
}

export async function upsertProjectBudgetYears(projectId, years) {
  const { error: deleteError } = await supabase
    .from('project_budget_year')
    .delete()
    .eq('project_id', projectId)

  if (deleteError) throw deleteError

  const list = (years ?? []).map((y) => {
    if (typeof y === 'object' && y !== null) {
      return { year: Number(y.year ?? y.fiscal_year), amount: y.amount }
    }
    return { year: Number(y), amount: null }
  }).filter((y) => !Number.isNaN(y.year))

  if (list.length) {
    const rows = list.map((y) => ({
      project_id: projectId,
      fiscal_year: y.year,
      amount: y.amount === '' || y.amount === null || y.amount === undefined ? null : Number(y.amount),
    }))
    const { error } = await supabase.from('project_budget_year').insert(rows)
    if (error) throw error
  }
}

export async function addProjectNote(projectId, content, noteType = 'UPDATE') {
  const { data, error } = await supabase
    .from('project_note')
    .insert({ project_id: projectId, note_type: noteType, content: content.trim() })
    .select('note_id, note_type, content, created_at')
    .single()

  if (error) throw error
  return {
    id: data.note_id,
    type: data.note_type,
    content: data.content,
    createdAt: data.created_at,
  }
}

// Supabase Storage รับเฉพาะ key ที่เป็น ASCII — ใช้ UUID ล้วนเป็นชื่อไฟล์ใน storage
// โดยยังเก็บชื่อไฟล์เดิม (รวมภาษาไทย) ไว้ใน DB เพื่อแสดงผล
function buildStorageFileName(originalName) {
  const name = String(originalName ?? '').trim()
  const dot = name.lastIndexOf('.')
  const rawExt = dot > 0 ? name.slice(dot + 1) : ''
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)

  let base
  try {
    base = crypto.randomUUID()
  } catch {
    base = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  }

  return `${base}${ext ? `.${ext}` : ''}`
}

// key สำรองแบบ hex ล้วน — ใช้เมื่อ storage ปฏิเสธ key ปกติ (Invalid key)
function buildFallbackStorageFileName(originalName) {
  const name = String(originalName ?? '').trim()
  const dot = name.lastIndexOf('.')
  const rawExt = dot > 0 ? name.slice(dot + 1) : ''
  const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10)
  const base = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  return `${base}${ext ? `.${ext}` : ''}`
}

export async function uploadProjectAttachment(projectId, docTypeId, file) {
  const contentType = guessMimeType(file.name, file.type)
  let filePath = `${projectId}/${buildStorageFileName(file.name)}`
  let { error: uploadError } = await supabase.storage
    .from('project-docs')
    .upload(filePath, file, { contentType, upsert: false })

  // กันกรณี server ยังปฏิเสธ key (เช่นมีอักขระแปลกหลุดมา) — ลองใหม่ด้วย key hex ล้วน 1 ครั้ง
  if (uploadError && /invalid key/i.test(uploadError.message ?? '')) {
    filePath = `${projectId}/${buildFallbackStorageFileName(file.name)}`
    const retry = await supabase.storage
      .from('project-docs')
      .upload(filePath, file, { contentType, upsert: false })
    uploadError = retry.error
  }

  if (uploadError) {
    throw new Error(`อัปโหลดไฟล์ "${file.name}" ไม่สำเร็จ: ${uploadError.message}`)
  }

  const { data, error } = await supabase
    .from('project_attachment')
    .insert({
      project_id: projectId,
      doc_type_id: docTypeId,
      file_name: file.name,
      file_path: filePath,
    })
    .select('attachment_id, doc_type_id, file_name, file_path, uploaded_at, doc_type:doc_type_id ( doc_type_id, doc_type_name )')
    .single()

  if (error) throw error
  return {
    id: data.attachment_id,
    docTypeId: data.doc_type_id,
    docTypeName: data.doc_type?.doc_type_name ?? '',
    fileName: data.file_name,
    filePath: data.file_path,
    uploadedAt: data.uploaded_at,
  }
}

// ลบไฟล์แนบทั้งใน storage และแถว project_attachment
// หมายเหตุ: storage.remove() อาจคืน [] โดยไม่ throw เมื่อ RLS ไม่อนุญาตให้ลบ
// จึงต้องตรวจซ้ำว่าไฟล์ยังอยู่ไหม ก่อนจะลบแถวใน DB (กันข้อมูลไม่ตรงกัน)
export async function deleteProjectAttachment(attachmentId, filePath) {
  if (filePath) {
    const { data: removed, error: storageError } = await supabase.storage
      .from('project-docs')
      .remove([filePath])
    if (storageError) throw storageError

    if (!removed?.length) {
      // ถ้า list ไม่สำเร็จ (เช่น RLS ยังไม่ครบ) ถือว่ายังลบไม่ได้ เพื่อไม่ให้ข้อมูลไม่ตรงกัน
      const gone = await isStorageObjectGone(filePath).catch(() => false)
      if (!gone) {
        throw new Error('ลบไฟล์ใน storage ไม่สำเร็จ กรุณาตรวจสอบสิทธิ์ลบไฟล์ของ bucket project-docs')
      }
    }
  }

  const { error } = await supabase
    .from('project_attachment')
    .delete()
    .eq('attachment_id', attachmentId)

  if (error) throw error
}

// ตรวจว่าไฟล์หายจาก bucket จริงหรือยัง (คืน true = ไม่มีไฟล์แล้ว)
async function isStorageObjectGone(filePath) {
  const slash = filePath.lastIndexOf('/')
  const folder = slash >= 0 ? filePath.slice(0, slash) : ''
  const name = slash >= 0 ? filePath.slice(slash + 1) : filePath

  const { data, error } = await supabase.storage
    .from('project-docs')
    .list(folder, { search: name, limit: 100 })

  if (error) throw error
  return !(data ?? []).some((file) => file.name === name)
}

// downloadName: ถ้าระบุ จะให้ Supabase ใส่ Content-Disposition เพื่อให้ไฟล์ที่ดาวน์โหลด
// ใช้ชื่อเดิม (รวมภาษาไทย) แม้ storage key จะเป็น UUID
export async function getAttachmentSignedUrl(filePath, expiresIn = 3600, downloadName = '') {
  const { data, error } = await supabase.storage
    .from('project-docs')
    .createSignedUrl(filePath, expiresIn, downloadName ? { download: downloadName } : undefined)

  if (error) throw error
  return data?.signedUrl ?? ''
}

export async function fetchPlanYears() {
  const { data, error } = await supabase
    .from('project')
    .select('plan_year')
    .eq('is_deleted', false)

  if (error) throw error
  return [...new Set((data ?? []).map((r) => r.plan_year))].sort((a, b) => b - a)
}

export async function fetchManageProjects({ planStartYear = 0, planEndYear = 0, fiscalYear = 0 } = {}) {
  const s = Number(planStartYear) || 0
  const e = Number(planEndYear) || 0

  const runQuery = (select) => {
    let query = supabase
      .from('project')
      .select(select)
      .eq('is_deleted', false) // ไม่แสดงโครงการที่ถูกลบ
      .order('created_at', { ascending: true })

    if (s && e) {
      query = query.gte('plan_year', s).lte('plan_year', e)
    } else if (s) {
      query = query.gte('plan_year', s)
    } else if (e) {
      query = query.lte('plan_year', e)
    }
    return query
  }

  let { data, error } = await runQuery(MANAGE_SELECT)
  // fallback เมื่อยังไม่มีตารางเชื่อมใหม่ — ถอยทีละขั้น
  if (error) {
    const withoutExternalFunding = await runQuery(MANAGE_SELECT_NO_EXTERNAL_FUNDING)
    if (!withoutExternalFunding.error) {
      data = withoutExternalFunding.data
      error = null
    } else {
      const baseWithRanking = await runQuery(MANAGE_SELECT_BASE_WITH_RANKING)
      if (!baseWithRanking.error) {
        data = baseWithRanking.data
        error = null
      } else {
        const base = await runQuery(MANAGE_SELECT_BASE)
        data = base.data
        error = base.error
      }
    }
  }
  if (error) throw error

  // กันกรณี fallback ไปใช้ select รุ่นเก่าที่ไม่มี ranking: ดึง ranking แยกแล้ว merge
  let rows = data ?? []
  if (rows.some((row) => !('ranking' in row))) {
    const { data: rankingRows, error: rankingError } = await supabase
      .from('project')
      .select('project_id, ranking')
      .eq('is_deleted', false)

    if (!rankingError) {
      const rankingById = new Map(
        (rankingRows ?? []).map((row) => [String(row.project_id), row.ranking]),
      )
      rows = rows.map((row) => ({
        ...row,
        ranking: rankingById.get(String(row.project_id)) ?? null,
      }))
    }
  }

  const all = rows.map(normalizeProject)
  const noBudget = fiscalYear === FISCAL_YEAR_FILTER.UNAPPROVED
  const fy = noBudget ? 0 : Number(fiscalYear) || 0

  if (noBudget) {
    // ตรงกับเครื่องหมาย "-" ในตาราง: budget_amount เป็น 0 / ไม่มีค่า
    return all.filter((project) => !(Number(project.budget) > 0))
  }

  if (fy) {
    return all.filter((project) => {
      const years = (project.budgetYears ?? []).map(Number)
      return (years.length ? years : [Number(project.planYear)]).includes(fy)
    })
  }

  return all
}

// INF-69001 = INF + ปี พ.ศ. 2 หลักท้าย + ลำดับ 3 หลัก (ตัวนับรายปี)
async function nextProjectCode(planYear) {
  const { data, error } = await supabase
    .from('project_code_counter')
    .select('last_no')
    .eq('plan_year', planYear)
    .maybeSingle()

  if (error) throw error

  const nextNo = (data?.last_no ?? 0) + 1

  const { error: upsertError } = await supabase
    .from('project_code_counter')
    .upsert({ plan_year: planYear, last_no: nextNo }, { onConflict: 'plan_year' })

  if (upsertError) throw upsertError

  return `INF-${String(planYear).slice(-2)}${String(nextNo).padStart(3, '0')}`
}

// ชื่อ ประเภท ปัญหา/ความต้องการ วัตถุประสงค์ และปีแผนบังคับ; เริ่มที่สถานะฉบับร่าง (ยังไม่เผยแพร่)
export async function createProject(payload) {
  const insert = async () => {
    const planPeriodId =
      payload.planPeriodId && payload.planPeriodId !== 'legacy'
        ? Number(payload.planPeriodId)
        : null
    const { data, error } = await supabase
      .from('project')
      .insert({
        project_name: payload.name.trim(),
        infra_type_id: payload.infraTypeId,
        village_id: payload.villageId,
        objective: payload.objective.trim(),
        purpose: String(payload.purpose ?? '').trim(),
        structure_status: payload.structureStatus || 'ใช้งานได้ปกติ',
        progress_status: PROJECT_STATUS.DRAFT,
        plan_year: payload.planYear,
        plan_end_year: payload.planEndYear ?? payload.planYear,
        proposed_year: toProposedYearOrNull(payload.proposedYear),
        strategy_id: payload.strategyId === '' || payload.strategyId === null ? null : Number(payload.strategyId),
        plan_period_id: Number.isFinite(planPeriodId) ? planPeriodId : null,
        ranking: toRankingOrNull(payload.ranking),
      })
      .select('project_id')
      .single()

    if (error) throw error
    return data
  }

  try {
    return await insert(null)
  } catch (error) {
    rethrowProjectSaveError(error)
  }
}

function todayIso() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

// ฉบับร่าง → บรรจุแผนพัฒนาท้องถิ่น (เฉพาะฉบับร่างเท่านั้น)
export async function confirmDraftProject(projectId) {
  const { data, error } = await supabase
    .from('project')
    .update({ progress_status: PROJECT_STATUS.PENDING_APPROVAL })
    .eq('project_id', projectId)
    .eq('progress_status', PROJECT_STATUS.DRAFT)
    .select('project_id')

  if (error) throw error
  if (!data?.length) {
    throw new Error('ยืนยันได้เฉพาะโครงการสถานะฉบับร่างเท่านั้น')
  }
}

// บรรจุแผนพัฒนาท้องถิ่น → อนุมัติงบประมาณ
export async function approveProjectBudget(projectId) {
  const { data, error } = await supabase
    .from('project')
    .update({ progress_status: PROJECT_STATUS.BUDGET_APPROVED })
    .eq('project_id', projectId)
    .eq('progress_status', PROJECT_STATUS.PENDING_APPROVAL)
    .select('project_id')

  if (error) throw error
  if (!data?.length) {
    throw new Error('อนุมัติงบประมาณได้เฉพาะโครงการสถานะบรรจุแผนพัฒนาท้องถิ่นเท่านั้น')
  }
}

// อนุมัติงบประมาณ → กำลังดำเนินการ (ไม่ใช้เปอร์เซ็นต์ความคืบหน้าแล้ว)
export async function startProject(projectId) {
  const { data, error } = await supabase
    .from('project')
    .update({ progress_status: PROJECT_STATUS.IN_PROGRESS })
    .eq('project_id', projectId)
    .eq('progress_status', PROJECT_STATUS.BUDGET_APPROVED)
    .select('project_id')

  if (error) throw error
  if (!data?.length) {
    throw new Error('เริ่มดำเนินการได้เฉพาะโครงการสถานะอนุมัติงบประมาณเท่านั้น')
  }

  const { error: planError } = await supabase
    .from('project_plan')
    .upsert({ project_id: projectId, actual_start: todayIso() }, { onConflict: 'project_id' })

  if (planError) throw planError
}

// ดำเนินการเสร็จสิ้น (ไม่ใช้เปอร์เซ็นต์ความคืบหน้าแล้ว)
export async function completeProject(projectId) {
  const { error } = await supabase
    .from('project')
    .update({ progress_status: PROJECT_STATUS.COMPLETED })
    .eq('project_id', projectId)

  if (error) throw error

  const { error: planError } = await supabase
    .from('project_plan')
    .upsert({ project_id: projectId, actual_end: todayIso() }, { onConflict: 'project_id' })

  if (planError) throw planError
}

// ต้องมีเหตุผล และคง % เดิมไว้
export async function cancelProject(projectId, reason) {
  const { error } = await supabase
    .from('project')
    .update({ progress_status: PROJECT_STATUS.CANCELLED, cancel_reason: reason.trim() })
    .eq('project_id', projectId)

  if (error) throw error
}

// soft delete เฉพาะโครงการที่ยังเป็นฉบับร่าง
export async function softDeleteProject(projectId) {
  const { data, error } = await supabase
    .from('project')
    .update({ is_deleted: true })
    .eq('project_id', projectId)
    .eq('progress_status', PROJECT_STATUS.DRAFT)
    .select('project_id')

  if (error) throw error
  if (!data?.length) {
    throw new Error('ลบได้เฉพาะโครงการสถานะฉบับร่างเท่านั้น')
  }
}

// เงื่อนไขก่อนเปลี่ยนเป็น "กำลังดำเนินการ"
// งบประมาณรวม/ปีที่อนุมัติ/แหล่งเงิน "ไม่บังคับ" (18 ธ.ค. 2569) — บางโครงการยังไม่เคลียร์งบ
export function getStartBlockers(project) {
  const blockers = []
  const { location, plan, agencyIds, agencies, attachmentCount } = project

  if (!location?.latitude && !location?.longitude && !location?.text) {
    blockers.push('ต้องระบุพิกัด GPS หรือที่ตั้งโครงการ')
  }
  if (!project.strategyId) {
    blockers.push('ต้องเลือกยุทธศาสตร์')
  }
  if (!plan?.plannedStart) {
    blockers.push('ต้องระบุวันที่คาดว่าจะเริ่ม')
  }
  if (!plan?.plannedEnd) {
    blockers.push('ต้องระบุวันที่คาดว่าจะสิ้นสุด')
  }
  if (
    plan?.plannedStart &&
    plan?.plannedEnd &&
    plan.plannedEnd < plan.plannedStart
  ) {
    blockers.push('วันที่คาดว่าจะสิ้นสุดต้องไม่น้อยกว่าวันที่เริ่ม')
  }
  const totalAgencies =
    (agencyIds ?? []).length ||
    (project.agencies ?? []).length ||
    (project.externalAgencies ?? []).length
  if (!totalAgencies) {
    blockers.push('ต้องมีหน่วยงานผู้รับผิดชอบอย่างน้อย 1 หน่วยงาน')
  }
  if (!attachmentCount) {
    blockers.push('ต้องแนบเอกสารประกอบอย่างน้อย 1 ไฟล์')
  }

  return blockers
}

