import { STATUS_LABEL } from '@/shared/constants/status'
import { villageFullLabel, villageLabel } from './village'

// เตรียมข้อความค้นหาให้เทียบกันได้: ตัดช่องว่างหัวท้าย, ตัวพิมพ์เล็ก, ยุบช่องว่างซ้ำ
function normalize(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/หมู่/g, 'หมู่') // รองรับการพิมพ์สลับวรรณยุกต์
    .replace(/\s+/g, ' ')
}

function mooNumberOf(project) {
  const moo = Number(project?.mooNo)
  return Number.isFinite(moo) && moo > 0 ? moo : null
}

// ข้อความทั่วไปที่ใช้ค้นหา: ชื่อโครงการ + ชื่อหมู่บ้าน (มี/ไม่มี "บ้าน") + ชื่อสถานะ
export function projectSearchText(project) {
  if (!project) return ''

  const village = String(project.villageName ?? '').trim()
  const subdistrict = String(project.subdistrict ?? '').trim()
  const parts = [
    project.name,
    village,
    village ? villageLabel(village) : '',
    village ? villageFullLabel(village, project.mooNo, subdistrict) : '',
    subdistrict,
    subdistrict ? `ต.${subdistrict}` : '',
    STATUS_LABEL[project.status],
  ]

  return normalize(parts.filter(Boolean).join(' '))
}

// ค้นหาโครงการ: รองรับเลขหมู่แบบตรงตัว + ชื่อโครงการ/หมู่บ้าน/สถานะ
export function matchesProjectSearch(project, keyword) {
  const needle = normalize(keyword)
  if (!needle) return true

  const moo = mooNumberOf(project)

  // เลขล้วน เช่น "1" → ต้องเป็นหมู่ 1 เท่านั้น (ไม่ให้ไปโดนหมู่ 10/14)
  if (/^\d+$/.test(needle)) return moo !== null && moo === Number(needle)

  // "หมู่ 1", "หมู่ที่ 1", "หมู่1", "ม.1", "ม 1"
  const mooMatch = needle.match(/^(?:หมู่(?:ที่)?|ม\.?)\s*(\d+)$/)
  if (mooMatch) return moo !== null && moo === Number(mooMatch[1])

  const haystack = projectSearchText(project)
  if (haystack.includes(needle)) return true

  // เผื่อผู้ใช้พิมพ์เว้นวรรค เช่น "บ้าน ไชยสถาน"
  const compactNeedle = needle.replace(/\s+/g, '')
  return haystack.replace(/\s+/g, '').includes(compactNeedle)
}
