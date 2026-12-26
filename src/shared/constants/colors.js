import { PROJECT_STATUS } from './status'

// สีได้จากสถานะความคืบหน้าโดยตรง ไม่ใช่ข้อมูลที่กรอกเอง
export const STATUS_COLOR = Object.freeze({
  [PROJECT_STATUS.DRAFT]: 'bg-status-draft',
  [PROJECT_STATUS.PENDING_APPROVAL]: 'bg-status-pending',
  [PROJECT_STATUS.BUDGET_APPROVED]: 'bg-status-approved',
  [PROJECT_STATUS.IN_PROGRESS]: 'bg-status-progress',
  [PROJECT_STATUS.COMPLETED]: 'bg-status-done',
})

// สีป้ายสถานะ (pill) บนแดชบอร์ด — อ้างอิงจากดีไซน์ Figma
// หมายเหตุ: เอกสารยังไม่ระบุสีของสถานะ "ยกเลิก" (ข้อ 18.2) — ดีไซน์ใช้สีเทา
export const STATUS_BADGE = Object.freeze({
  [PROJECT_STATUS.DRAFT]: {
    pill: 'bg-[#EDF1EF] text-[#4B5A54]',
    dot: 'bg-[#9AA5A0]',
  },
  [PROJECT_STATUS.PENDING_APPROVAL]: {
    pill: 'bg-[#FEF3C7] text-[#92400E]',
    dot: 'bg-[#F59E0B]',
  },
  [PROJECT_STATUS.BUDGET_APPROVED]: {
    pill: 'bg-[#EDE9FE] text-[#5B21B6]',
    dot: 'bg-[#8B5CF6]',
  },
  [PROJECT_STATUS.IN_PROGRESS]: {
    pill: 'bg-[#DBEAFE] text-[#1D4ED8]',
    dot: 'bg-[#3B82F6]',
  },
  [PROJECT_STATUS.COMPLETED]: {
    pill: 'bg-[#DCFCE7] text-[#166534]',
    dot: 'bg-[#22C55E]',
  },
  [PROJECT_STATUS.CANCELLED]: {
    pill: 'bg-[#FEE2E2] text-[#991B1B]',
    dot: 'bg-[#EF4444]',
  },
})

// สีจุดบนการ์ด KPI ตามสถานะ
export const STATUS_DOT = Object.freeze({
  [PROJECT_STATUS.DRAFT]: 'bg-[#9AA5A0]',
  [PROJECT_STATUS.PENDING_APPROVAL]: 'bg-[#F59E0B]',
  [PROJECT_STATUS.BUDGET_APPROVED]: 'bg-[#8B5CF6]',
  [PROJECT_STATUS.IN_PROGRESS]: 'bg-[#3B82F6]',
  [PROJECT_STATUS.COMPLETED]: 'bg-[#22C55E]',
  [PROJECT_STATUS.CANCELLED]: 'bg-[#EF4444]',
})
