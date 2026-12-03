import { normalizeVillageName } from '@/shared/utils/village'
import { supabase } from './supabase'

// เลขหมู่ต้องไม่ซ้ำกันทั้งตาราง (รวมที่ปิดใช้งานแล้ว)
function duplicateMooError(mooNo) {
  return new Error(`หมู่ที่ ${mooNo} มีอยู่แล้ว กรุณาเปลี่ยนเลขหมู่`)
}

function friendlyError(error) {
  if (error?.code === '23505' || /duplicate key/i.test(error?.message ?? '')) {
    return new Error('เลขหมู่นี้มีอยู่แล้ว กรุณาเปลี่ยนเลขหมู่')
  }
  return error
}

function cleanName(name) {
  const value = normalizeVillageName(name)
  if (!value) throw new Error('กรุณากรอกชื่อหมู่บ้าน')
  return value
}

// ตรวจซ้ำฝั่งแอปด้วย (unique index ใน DB เป็นชั้นสุดท้าย)
// ไม่กรอง is_active → หมู่บ้านที่ปิดใช้งานก็ยังสงวนเลขหมู่ไว้
async function assertUnique(mooNo, ignoreId = null) {
  const { data, error } = await supabase
    .from('village')
    .select('village_id, moo_no')
    .eq('moo_no', mooNo)

  if (error) throw error

  const duplicated = (data ?? []).some((village) => village.village_id !== ignoreId)
  if (duplicated) throw duplicateMooError(mooNo)
}

// รายชื่อหมู่บ้านทั้งหมด (รวมที่ปิดใช้งาน) + จำนวนโครงการ
// ถ้าไม่ระบุปี จะนับทุกปีแผน (ค่าเริ่มต้นของหน้านี้)
export async function fetchVillagesWithCounts(year = null) {
  let projectQuery = supabase
    .from('project')
    .select('village_id')
    .eq('is_deleted', false) // ไม่แสดงโครงการที่ถูกลบ

  if (year) projectQuery = projectQuery.eq('plan_year', year)

  const [villageResult, projectResult] = await Promise.all([
    supabase
      .from('village')
      .select('village_id, village_name, moo_no, is_active')
      .order('moo_no', { ascending: true }),
    projectQuery,
  ])

  if (villageResult.error) throw villageResult.error
  if (projectResult.error) throw projectResult.error

  const counts = new Map()
  for (const row of projectResult.data ?? []) {
    counts.set(row.village_id, (counts.get(row.village_id) ?? 0) + 1)
  }

  return (villageResult.data ?? [])
    .map((village) => ({
      id: village.village_id,
      name: village.village_name,
      mooNo: village.moo_no,
      isActive: village.is_active,
      projectCount: counts.get(village.village_id) ?? 0,
    }))
    // หมู่บ้านที่เปิดใช้งานอยู่ขึ้นก่อน แล้วเรียงตามหมู่ที่
    .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.mooNo - b.mooNo)
}

export async function createVillage({ name, mooNo }) {
  await assertUnique(mooNo)

  const { data, error } = await supabase
    .from('village')
    .insert({ village_name: cleanName(name), moo_no: mooNo })
    .select('village_id')
    .single()

  if (error) throw friendlyError(error)
  return data
}

// เดิม: ใช้การปิดใช้งานแทนการลบ
export async function updateVillage(villageId, { name, mooNo, isActive }) {
  await assertUnique(mooNo, villageId)

  const { error } = await supabase
    .from('village')
    .update({ village_name: cleanName(name), moo_no: mooNo, is_active: Boolean(isActive) })
    .eq('village_id', villageId)

  if (error) throw friendlyError(error)
}

// นับโครงการที่อ้างอิงหมู่บ้านนี้ แยกโครงการที่ใช้งานอยู่กับที่ถูกลบแล้ว
export async function countVillageUsage(villageId) {
  const { data, error } = await supabase
    .from('project')
    .select('is_deleted')
    .eq('village_id', villageId)

  if (error) throw error
  const rows = data ?? []
  const deleted = rows.filter((row) => row.is_deleted).length
  return { active: rows.length - deleted, deleted }
}

// ลบจริงจากฐานข้อมูล — ถ้ามีโครงการใช้งานอยู่จะไม่ลบและแจ้งเตือน
export async function deleteVillage(villageId) {
  const { active, deleted } = await countVillageUsage(villageId)

  if (active > 0) {
    throw new Error(`ไม่สามารถลบหมู่บ้านนี้ได้ เนื่องจากมีโครงการใช้งานอยู่ ${active} โครงการ`)
  }

  // ตัดการอ้างอิงจากโครงการที่ถูกลบแล้ว เพื่อให้ลบหมู่บ้านได้
  if (deleted > 0) {
    const { error: detachError } = await supabase
      .from('project')
      .update({ village_id: null })
      .eq('village_id', villageId)
      .eq('is_deleted', true)

    if (detachError) throw detachError
  }

  const { error } = await supabase.from('village').delete().eq('village_id', villageId)

  if (error) {
    if (error.code === '23503') {
      throw new Error('ไม่สามารถลบหมู่บ้านนี้ได้ เนื่องจากมีข้อมูลอื่นอ้างอิงอยู่')
    }
    throw friendlyError(error)
  }
}
