import { supabase } from './supabase'

function actionOf(row) {
  if (row.field_name !== '*') return 'UPDATE'
  if (row.old_value === null && row.new_value !== null) return 'INSERT'
  if (row.old_value !== null && row.new_value === null) return 'DELETE'
  return 'UPDATE'
}

// ประวัติการเปลี่ยนแปลงของโครงการ (audit_log) พร้อมชื่อผู้แก้ไข
export async function fetchProjectAuditLog(projectId, { limit = 200 } = {}) {
  if (!projectId) return []

  const { data, error } = await supabase
    .from('audit_log')
    .select(
      'log_id, project_id, table_name, record_id, field_name, old_value, new_value, changed_by, changed_at',
    )
    .eq('project_id', Number(projectId))
    .order('changed_at', { ascending: false })
    .order('log_id', { ascending: false })
    .limit(limit)

  if (error) throw error

  const rows = data ?? []

  // audit_log.changed_by ไม่มี FK → ดึงชื่อผู้ใช้แยก
  const userIds = [...new Set(rows.map((row) => row.changed_by).filter(Boolean))]
  let names = new Map()
  if (userIds.length) {
    const { data: users, error: userError } = await supabase
      .from('user_account')
      .select('user_id, display_name')
      .in('user_id', userIds)

    if (!userError) {
      names = new Map((users ?? []).map((user) => [user.user_id, user.display_name]))
    }
  }

  return rows.map((row) => ({
    id: row.log_id,
    projectId: row.project_id,
    tableName: row.table_name,
    recordId: row.record_id,
    fieldName: row.field_name,
    oldValue: row.old_value,
    newValue: row.new_value,
    action: actionOf(row),
    changedBy: row.changed_by,
    actorName: names.get(row.changed_by) ?? '',
    changedAt: row.changed_at,
  }))
}
