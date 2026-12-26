// ตำบลที่อยู่ในเขตเทศบาลตำบลเชียงม่วน (ใช้เลือกในฟอร์มหมู่บ้าน)
export const VILLAGE_SUBDISTRICTS = ['เชียงม่วน', 'บ้านมาง']

// ชื่อหมู่บ้านใน DB อาจมีหรือไม่มีคำว่า "บ้าน" นำหน้า — แสดงผลให้เหมือนกันทุกหน้า
export function villageLabel(name) {
  const value = String(name ?? '').trim()
  if (!value) return '—'
  return value.startsWith('บ้าน') ? value : `บ้าน${value}`
}

// ป้ายเต็ม: "บ้านมาง หมู่ 1 ต.บ้านมาง" (มีหรือไม่มีส่วนใดก็ได้)
export function villageFullLabel(name, mooNo, subdistrict) {
  const base = villageLabel(name)
  if (base === '—') return base
  const moo = mooNo === null || mooNo === undefined || mooNo === '' ? '' : ` หมู่ ${mooNo}`
  const sub = String(subdistrict ?? '').trim()
  return `${base}${moo}${sub ? ` ต.${sub}` : ''}`
}

// เรียงหมู่บ้านตามตำบล (เชียงม่วน → บ้านมาง) แล้วตามหมู่ที่
export function compareVillageOrder(a, b) {
  const subA = String(a?.subdistrict ?? '').trim()
  const subB = String(b?.subdistrict ?? '').trim()
  const subIndexA = VILLAGE_SUBDISTRICTS.indexOf(subA)
  const subIndexB = VILLAGE_SUBDISTRICTS.indexOf(subB)
  const subOrder =
    (subIndexA === -1 ? VILLAGE_SUBDISTRICTS.length : subIndexA) -
    (subIndexB === -1 ? VILLAGE_SUBDISTRICTS.length : subIndexB)
  if (subOrder !== 0) return subOrder

  const mooA = Number(a?.mooNo ?? a?.moo_no ?? a?.no ?? 999)
  const mooB = Number(b?.mooNo ?? b?.moo_no ?? b?.no ?? 999)
  const safeA = Number.isFinite(mooA) ? mooA : 999
  const safeB = Number.isFinite(mooB) ? mooB : 999
  if (safeA !== safeB) return safeA - safeB

  const nameA = String(a?.name ?? a?.village_name ?? '').trim()
  const nameB = String(b?.name ?? b?.village_name ?? '').trim()
  return villageLabel(nameA).localeCompare(villageLabel(nameB), 'th')
}

// เก็บชื่อแบบไม่มีคำว่า "บ้าน" นำหน้า เพื่อให้ unique (ชื่อ + หมู่ที่) ตรวจได้จริง
// (กันเคส "หลวง" กับ "บ้านหลวง" ถูกมองเป็นคนละหมู่บ้าน)
export function normalizeVillageName(name) {
  return String(name ?? '')
    .trim()
    .replace(/^บ้าน\s*/, '')
    .trim()
}
