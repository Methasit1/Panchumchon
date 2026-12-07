export function formatNumber(value) {
  return new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 }).format(Number(value) || 0)
}

export function formatPercent(value) {
  return `${(Number(value) || 0).toFixed(1)}%`
}

// ย่อหน่วยล้านสำหรับแกนกราฟ (เช่น 10,500,000 -> "10.5 ล้าน")
export function formatMillion(value) {
  const n = Number(value) || 0
  if (n === 0) return '0'
  const millions = n / 1000000
  // แสดงทศนิยมเฉพาะเมื่อจำเป็น (ไม่เกิน 1 ตำแหน่ง)
  const label = Number.isInteger(millions)
    ? String(millions)
    : millions.toFixed(1).replace(/\.0$/, '')
  return `${label} ล้าน`
}
