<script setup>
import { computed, onMounted, ref } from 'vue'
import { STATUS_LABEL } from '@/shared/constants/status'
import {
  AUDIT_FIELD_LABEL,
  AUDIT_NOTE_TYPE_LABEL,
  AUDIT_TABLE_LABEL,
} from '@/shared/constants/auditLabels'
import { formatNumber } from '@/shared/utils/format'
import { formatThaiDate } from '@/shared/utils/thaiDate'
import {
  fetchAgencyOptions,
  fetchFundingSourceOptions,
  fetchInfraTypeOptions,
  fetchStrategyOptions,
} from '@/services/lookups'

const props = defineProps({
  entries: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
})

const lookups = ref({
  strategy: new Map(),
  infra: new Map(),
  funding: new Map(),
  agency: new Map(),
})

onMounted(async () => {
  try {
    const [strategies, infraTypes, fundingSources, agencies] = await Promise.all([
      fetchStrategyOptions(),
      fetchInfraTypeOptions(),
      fetchFundingSourceOptions(),
      fetchAgencyOptions(),
    ])
    lookups.value = {
      strategy: new Map(strategies.map((item) => [item.strategy_id, item.strategy_name])),
      infra: new Map(infraTypes.map((item) => [item.infra_type_id, item.type_name])),
      funding: new Map(fundingSources.map((item) => [item.funding_source_id, item.source_name])),
      agency: new Map(agencies.map((item) => [item.agency_id, item.agency_name])),
    }
  } catch (err) {
    // โหลด lookup ไม่ได้ก็ยังแสดงค่า raw ได้
  }
})

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
]

function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  const day = date.getDate()
  const month = THAI_MONTHS_SHORT[date.getMonth()]
  const year = date.getFullYear() + 543
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${day} ${month} ${year} ${hours}:${minutes}`
}

// รวมรายการที่เกิดใน transaction เดียวกัน (เวลาเดียวกัน + ตารางเดียวกัน) เป็นการ์ดเดียว
const groups = computed(() => {
  const result = []
  for (const entry of props.entries) {
    const key = `${entry.tableName}|${entry.changedAt}`
    const last = result[result.length - 1]
    if (last && last.key === key) {
      last.items.push(entry)
    } else {
      result.push({
        key,
        tableName: entry.tableName,
        changedAt: entry.changedAt,
        actorName: entry.actorName,
        items: [entry],
      })
    }
  }
  return result
})

function tableLabel(tableName) {
  return AUDIT_TABLE_LABEL[tableName] ?? tableName
}

function fieldLabel(fieldName) {
  return AUDIT_FIELD_LABEL[fieldName] ?? fieldName
}

function parseJson(text) {
  try {
    return JSON.parse(text)
  } catch (err) {
    return null
  }
}

function formatValue(field, raw) {
  if (raw === null || raw === undefined || raw === '') return '—'
  const value = String(raw)

  if (field === 'progress_status') return STATUS_LABEL[value] ?? value
  if (field === 'is_deleted') return value === 'true' ? 'ลบแล้ว' : 'ใช้งาน'
  if (field === 'agency_role') return value === 'MAIN' ? 'หน่วยงานหลัก' : 'หน่วยงานรอง'
  if (field === 'note_type') return AUDIT_NOTE_TYPE_LABEL[value] ?? value
  if (field === 'strategy_id') return lookups.value.strategy.get(Number(value)) ?? value
  if (field === 'infra_type_id') return lookups.value.infra.get(Number(value)) ?? value
  if (field === 'funding_source_id') return lookups.value.funding.get(Number(value)) ?? value
  if (['planned_start', 'planned_end', 'actual_start', 'actual_end'].includes(field)) {
    return formatThaiDate(value) || value
  }
  if (['budget_amount', 'amount'].includes(field)) return `${formatNumber(value)} บาท`

  return value
}

function summarize(entry) {
  const data = parseJson(entry.action === 'DELETE' ? entry.oldValue : entry.newValue) ?? {}
  const verb = entry.action === 'DELETE' ? 'ลบ' : 'เพิ่ม'

  if (entry.tableName === 'project') {
    return entry.action === 'DELETE' ? 'ลบโครงการ' : 'สร้างโครงการ'
  }
  if (entry.tableName === 'project_attachment') {
    return `${verb}ไฟล์แนบ${data.file_name ? ': ' + data.file_name : ''}`
  }
  if (entry.tableName === 'project_note') {
    return `${verb}หมายเหตุ`
  }
  if (entry.tableName === 'project_budget_year') {
    return `${verb}ปีงบประมาณ${data.fiscal_year ? ' ' + data.fiscal_year : ''}`
  }
  if (entry.tableName === 'project_agency') {
    const name = lookups.value.agency.get(Number(data.agency_id)) ?? data.agency_id ?? ''
    return `${verb}หน่วยงาน${name ? ': ' + name : ''}`
  }
  return `${verb}${tableLabel(entry.tableName)}`
}

function describe(entry) {
  if (entry.fieldName === '*') return summarize(entry)

  const label = fieldLabel(entry.fieldName)
  const before = formatValue(entry.fieldName, entry.oldValue)
  const after = formatValue(entry.fieldName, entry.newValue)

  if (before === '—' && after !== '—') return `กำหนด${label}: ${after}`
  if (after === '—' && before !== '—') return `ล้าง${label} (เดิม ${before})`
  return `${label}: ${before} → ${after}`
}
</script>

<template>
  <div>
    <p v-if="loading" class="mt-2 text-[12px] text-[#707974]">กำลังโหลดประวัติ…</p>

    <p
      v-else-if="!entries.length"
      class="mt-2 rounded-[8px] border border-dashed border-[#BFC9C3] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#707974]"
    >
      ยังไม่มีประวัติการเปลี่ยนแปลง
    </p>

    <ol v-else class="relative mt-2 space-y-3 border-l border-[#E3E8E5] pl-4">
      <li v-for="group in groups" :key="group.key" class="relative">
        <span
          class="absolute -left-[21px] top-[6px] h-[9px] w-[9px] rounded-full border-2 border-white bg-[#1D5C48]"
        />
        <p class="text-[11px] leading-[16px] text-[#707974]">
          {{ formatDateTime(group.changedAt) }} · {{ group.actorName || 'ระบบ' }}
        </p>
        <div class="mt-1 rounded-[8px] border border-[#E3E8E5] bg-[#F8FAFC] px-3 py-2">
          <p class="text-[12px] font-medium text-[#181C1B]">{{ tableLabel(group.tableName) }}</p>
          <ul class="mt-1 space-y-0.5 text-[12px] leading-[19px] text-[#505F76]">
            <li v-for="(item, index) in group.items" :key="item.id ?? index">
              {{ describe(item) }}
            </li>
          </ul>
        </div>
      </li>
    </ol>
  </div>
</template>
