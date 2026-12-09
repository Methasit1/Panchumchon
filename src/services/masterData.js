import { supabase } from './supabase'

// ตาราง + คอลัมน์ของข้อมูลพื้นฐานแต่ละชนิด (F10)
const TABLES = {
  village: { table: 'village', id: 'village_id', name: 'village_name' },
  infra: { table: 'infra_type', id: 'infra_type_id', name: 'type_name' },
  agency: { table: 'agency', id: 'agency_id', name: 'agency_name', extra: 'agency_type' },
  funding: { table: 'funding_source', id: 'funding_source_id', name: 'source_name' },
  strategy: { table: 'strategy', id: 'strategy_id', name: 'strategy_name' },
}

function configOf(kind) {
  const config = TABLES[kind]
  if (!config) throw new Error('ไม่รู้จักชนิดข้อมูลพื้นฐาน')
  return config
}

function friendlyError(error) {
  if (error?.code === '23505' || /duplicate key/i.test(error?.message ?? '')) {
    return new Error('ชื่อนี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น')
  }
  return error
}

function cleanName(name) {
  const value = String(name ?? '').trim()
  if (!value) throw new Error('กรุณากรอกชื่อตัวเลือก')
  return value
}

// ตรวจชื่อซ้ำฝั่งแอปเพื่อให้ข้อความตรงกันทุกตาราง (DB unique เป็นชั้นสุดท้าย)
async function assertNameUnique(kind, name, ignoreId = null) {
  const config = configOf(kind)
  const { data, error } = await supabase
    .from(config.table)
    .select(config.id)
    .eq(config.name, name)

  if (error) throw error

  const duplicated = (data ?? []).some((row) => row[config.id] !== ignoreId)
  if (duplicated) throw new Error('ชื่อนี้มีอยู่แล้ว กรุณาใช้ชื่ออื่น')
}

// จำนวนโครงการที่ใช้งานอยู่ (ไม่นับที่ถูกลบ) แยกตามตัวเลือกของข้อมูลพื้นฐานแต่ละชนิด
async function fetchActiveProjectIds() {
  const { data, error } = await supabase
    .from('project')
    .select('project_id')
    .eq('is_deleted', false)

  if (error) throw error
  return new Set((data ?? []).map((row) => row.project_id))
}

async function fetchProjectCountMap(kind) {
  // village / infra / strategy: นับจากคอลัมน์ตรงในตาราง project (ไม่นับโครงการที่ถูกลบ)
  if (kind === 'village' || kind === 'infra' || kind === 'strategy') {
    const column =
      kind === 'village' ? 'village_id' : kind === 'infra' ? 'infra_type_id' : 'strategy_id'
    const { data, error } = await supabase
      .from('project')
      .select(column)
      .eq('is_deleted', false)

    if (error) throw error

    const map = new Map()
    for (const row of data ?? []) {
      const key = row[column]
      if (key === null || key === undefined) continue
      map.set(key, (map.get(key) ?? 0) + 1)
    }
    return map
  }

  if (kind !== 'agency' && kind !== 'funding') {
    return new Map()
  }

  // agency / funding: นับผ่านตารางเชื่อม แล้วคัดเฉพาะโครงการที่ยังไม่ถูกลบ
  const projectIds = await fetchActiveProjectIds()
  const table = kind === 'agency' ? 'project_agency' : 'project_location_budget'
  const column = kind === 'agency' ? 'agency_id' : 'funding_source_id'

  const { data, error } = await supabase.from(table).select(`project_id, ${column}`)
  if (error) throw error

  const map = new Map()
  for (const row of data ?? []) {
    if (!projectIds.has(row.project_id)) continue
    const key = row[column]
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  return map
}

// รายการตัวเลือก + จำนวนโครงการที่อ้างถึง
export async function fetchMasterOptions(kind) {
  const config = configOf(kind)

  const selectCols = config.extra
    ? `${config.id}, ${config.name}, ${config.extra}, is_active`
    : `${config.id}, ${config.name}, is_active`

  const [optionResult, countMap] = await Promise.all([
    supabase
      .from(config.table)
      .select(selectCols)
      .order(config.name, { ascending: true }),
    fetchProjectCountMap(kind),
  ])

  if (optionResult.error) throw optionResult.error

  return (optionResult.data ?? [])
    .map((row) => ({
      id: row[config.id],
      name: row[config.name],
      isActive: row.is_active,
      projectCount: countMap.get(row[config.id]) ?? 0,
      ...(config.extra ? { agencyType: row[config.extra] } : {}),
    }))
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.name.localeCompare(b.name, 'th'))
}

// ตัวเลขบนการ์ดสรุปทุกชนิด (นับจำนวนตัวเลือกทั้งหมด)
export async function fetchMasterCounts() {
  const entries = await Promise.all(
    Object.entries(TABLES).map(async ([kind, config]) => {
      const { count, error } = await supabase
        .from(config.table)
        .select(config.id, { count: 'exact', head: true })

      if (error) throw error
      return [kind, count ?? 0]
    }),
  )

  // ช่วงปีแผนใช้ตาราง plan_period (คอลัมน์ต่างจากข้อมูลพื้นฐานอื่น)
  const { count: planPeriodCount, error: planPeriodError } = await supabase
    .from('plan_period')
    .select('plan_period_id', { count: 'exact', head: true })

  if (planPeriodError) throw planPeriodError

  return { ...Object.fromEntries(entries), planPeriod: planPeriodCount ?? 0 }
}

export async function createMasterOption(kind, name, extra = {}) {
  const config = configOf(kind)
  const value = cleanName(name)
  await assertNameUnique(kind, value)

  const payload = { [config.name]: value }
  if (config.extra && extra.agencyType) payload[config.extra] = extra.agencyType

  const { data, error } = await supabase
    .from(config.table)
    .insert(payload)
    .select(config.id)
    .single()

  if (error) throw friendlyError(error)
  return data
}

// ตารางที่อ้างอิงตัวเลือกแต่ละชนิด (ใช้ตรวจก่อนลบจริง)
const REFERENCES = {
  village: { table: 'project', column: 'village_id' },
  infra: { table: 'project', column: 'infra_type_id' },
  strategy: { table: 'project', column: 'strategy_id' },
  agency: { table: 'project_agency', column: 'agency_id' },
  funding: { table: 'project_location_budget', column: 'funding_source_id' },
}

// นับการอ้างอิง แยกโครงการที่ใช้งานอยู่กับที่ถูกลบแล้ว
export async function countMasterOptionUsage(kind, id) {
  const ref = REFERENCES[kind]
  if (!ref) return { active: 0, deleted: 0 }

  if (ref.table === 'project') {
    const { data, error } = await supabase
      .from('project')
      .select('is_deleted')
      .eq(ref.column, id)

    if (error) throw error
    const rows = data ?? []
    const deleted = rows.filter((row) => row.is_deleted).length
    return { active: rows.length - deleted, deleted }
  }

  const { data, error } = await supabase
    .from(ref.table)
    .select('project_id')
    .eq(ref.column, id)

  if (error) throw error
  const projectIds = [...new Set((data ?? []).map((row) => row.project_id))]
  if (!projectIds.length) return { active: 0, deleted: 0 }

  const { data: projects, error: projectError } = await supabase
    .from('project')
    .select('project_id, is_deleted')
    .in('project_id', projectIds)

  if (projectError) throw projectError

  const deletedIds = new Set((projects ?? []).filter((row) => row.is_deleted).map((row) => row.project_id))
  let active = 0
  let deleted = 0
  for (const projectId of projectIds) {
    if (deletedIds.has(projectId)) deleted += 1
    else active += 1
  }
  return { active, deleted }
}

// ตัดการอ้างอิงจากโครงการที่ถูกลบแล้ว เพื่อให้ลบ master ได้โดยไม่กระทบโครงการที่ใช้งานอยู่
async function detachDeletedReferences(kind, id) {
  const ref = REFERENCES[kind]
  if (!ref) return

  if (ref.table === 'project') {
    const { error } = await supabase
      .from('project')
      .update({ [ref.column]: null })
      .eq(ref.column, id)
      .eq('is_deleted', true)
    if (error) throw error
    return
  }

  const { data, error } = await supabase
    .from(ref.table)
    .select('project_id')
    .eq(ref.column, id)

  if (error) throw error
  const projectIds = [...new Set((data ?? []).map((row) => row.project_id))]
  if (!projectIds.length) return

  const { data: projects, error: projectError } = await supabase
    .from('project')
    .select('project_id')
    .in('project_id', projectIds)
    .eq('is_deleted', true)

  if (projectError) throw projectError
  const deletedIds = (projects ?? []).map((row) => row.project_id)
  if (!deletedIds.length) return

  if (kind === 'agency') {
    const { error: deleteError } = await supabase
      .from('project_agency')
      .delete()
      .eq('agency_id', id)
      .in('project_id', deletedIds)
    if (deleteError) throw deleteError
    return
  }

  if (kind === 'funding') {
    const { error: updateError } = await supabase
      .from('project_location_budget')
      .update({ funding_source_id: null })
      .eq('funding_source_id', id)
      .in('project_id', deletedIds)
    if (updateError) throw updateError
  }
}

// ลบจริงจากฐานข้อมูล — ถ้าถูกใช้งานอยู่จะไม่ลบและแจ้งเตือน
export async function deleteMasterOption(kind, id) {
  const config = configOf(kind)
  const { active, deleted } = await countMasterOptionUsage(kind, id)

  if (active > 0) {
    throw new Error(`ไม่สามารถลบได้ เนื่องจากมีโครงการใช้งานอยู่ ${active} รายการ`)
  }

  if (deleted > 0) {
    await detachDeletedReferences(kind, id)
  }

  const { error } = await supabase.from(config.table).delete().eq(config.id, id)

  if (error) {
    if (error.code === '23503') {
      throw new Error('ไม่สามารถลบได้ เนื่องจากมีข้อมูลอื่นอ้างอิงอยู่')
    }
    throw friendlyError(error)
  }
}

// เดิม: ใช้การปิดใช้งานแทนการลบ
export async function updateMasterOption(kind, id, { name, isActive, agencyType }) {
  const config = configOf(kind)
  const value = cleanName(name)
  await assertNameUnique(kind, value, id)

  const payload = { [config.name]: value, is_active: Boolean(isActive) }
  if (config.extra && agencyType) payload[config.extra] = agencyType

  const { error } = await supabase
    .from(config.table)
    .update(payload)
    .eq(config.id, id)

  if (error) throw friendlyError(error)
}
