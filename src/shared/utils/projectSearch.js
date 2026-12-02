import { STATUS_LABEL } from '@/shared/constants/status'
import { villageLabel } from './village'

// เตรียมข้อความค้นหาให้เทียบกันได้: ตัดช่องว่างหัวท้าย, ตัวพิมพ์เล็ก, ยุบช่องว่างซ้ำ
function normalize(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

// ข้อความที่ใช้ค้นหาโครงการ: ชื่อโครงการ + ชื่อหมู่บ้าน (มี/ไม่มี "บ้าน") + ชื่อสถานะ
export function projectSearchText(project) {
  if (!project) return ''

  const village = String(project.villageName ?? '').trim()
  const parts = [
    project.name,
    village,
    village ? villageLabel(village) : '',
    STATUS_LABEL[project.status],
  ]

  return normalize(parts.filter(Boolean).join(' '))
}

// ค้นแบบมีคำใดคำหนึ่งอยู่ในข้อความ (รองรับทั้ง "ไชยสถาน", "บ้านไชยสถาน", "กำลัง", "เสร็จสิ้น", "ยกเลิก")
export function matchesProjectSearch(project, keyword) {
  const needle = normalize(keyword)
  if (!needle) return true

  const haystack = projectSearchText(project)
  if (haystack.includes(needle)) return true

  // เผื่อผู้ใช้พิมพ์เว้นวรรค เช่น "บ้าน ไชยสถาน"
  const compactNeedle = needle.replace(/\s+/g, '')
  return haystack.replace(/\s+/g, '').includes(compactNeedle)
}
