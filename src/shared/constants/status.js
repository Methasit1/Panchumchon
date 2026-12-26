// ค่าเก็บใน DB (progress_status) ตาม supabase_tables.sql
// อ้างอิงกฎการเปลี่ยนสถานะ
export const PROJECT_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  PENDING_APPROVAL: 'PENDING_APPROVAL',
  BUDGET_APPROVED: 'BUDGET_APPROVED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
})

// ป้ายภาษาไทยสำหรับแสดงผล
export const STATUS_LABEL = Object.freeze({
  [PROJECT_STATUS.DRAFT]: 'ฉบับร่าง',
  [PROJECT_STATUS.PENDING_APPROVAL]: 'บรรจุแผนพัฒนาท้องถิ่น',
  [PROJECT_STATUS.BUDGET_APPROVED]: 'อนุมัติงบประมาณ',
  [PROJECT_STATUS.IN_PROGRESS]: 'กำลังดำเนินการ',
  [PROJECT_STATUS.COMPLETED]: 'ดำเนินการเสร็จสิ้น',
  [PROJECT_STATUS.CANCELLED]: 'ยกเลิก',
})

// ป้ายแบบสั้น ใช้กับตัวกรองสถานะบนแดชบอร์ด
export const STATUS_SHORT_LABEL = Object.freeze({
  [PROJECT_STATUS.DRAFT]: 'ฉบับร่าง',
  [PROJECT_STATUS.PENDING_APPROVAL]: 'บรรจุแผนพัฒนาท้องถิ่น',
  [PROJECT_STATUS.BUDGET_APPROVED]: 'อนุมัติงบประมาณ',
  [PROJECT_STATUS.IN_PROGRESS]: 'กำลังดำเนินการ',
  [PROJECT_STATUS.COMPLETED]: 'ดำเนินการเสร็จสิ้น',
  [PROJECT_STATUS.CANCELLED]: 'ยกเลิก',
})

// % ความคืบหน้าตามสถานะ และต้องไม่ลดลง
export const PROGRESS_RANGE = Object.freeze({
  [PROJECT_STATUS.DRAFT]: Object.freeze({ min: 0, max: 0 }),
  [PROJECT_STATUS.PENDING_APPROVAL]: Object.freeze({ min: 0, max: 0 }),
  [PROJECT_STATUS.BUDGET_APPROVED]: Object.freeze({ min: 0, max: 0 }),
  [PROJECT_STATUS.IN_PROGRESS]: Object.freeze({ min: 1, max: 99 }),
  [PROJECT_STATUS.COMPLETED]: Object.freeze({ min: 100, max: 100 }),
})

// ลำดับสถานะ เดินหน้าได้เท่านั้น
export const STATUS_ORDER = Object.freeze([
  PROJECT_STATUS.DRAFT,
  PROJECT_STATUS.PENDING_APPROVAL,
  PROJECT_STATUS.BUDGET_APPROVED,
  PROJECT_STATUS.IN_PROGRESS,
  PROJECT_STATUS.COMPLETED,
])

// โครงการยกเลิกคง % ไว้ที่ค่าสุดท้ายก่อนยกเลิก (ไม่บังคับ 0% หรือ 100%)
