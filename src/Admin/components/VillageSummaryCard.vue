<script setup>
import { computed } from 'vue'
import { PROJECT_STATUS } from '@/shared/constants/status'
import { STATUS_DOT } from '@/shared/constants/colors'
import { formatNumber } from '@/shared/utils/format'
import { villageFullLabel, villageLabel } from '@/shared/utils/village'
import AdminIcon from './icons/AdminIcon.vue'

const props = defineProps({
  village: { type: Object, required: true },
})

const emit = defineEmits(['select'])

const cancelledCount = computed(() => props.village.statusCounts[PROJECT_STATUS.CANCELLED] ?? 0)

// จำนวนโครงการทั้งหมด (รวมที่ยกเลิก) — ใช้ตัดสินว่าการ์ดมีข้อมูลให้กดดูหรือไม่
const hasProjects = computed(() => (props.village.projectCount ?? 0) > 0)

// จำนวนโครงการที่ไม่นับสถานะยกเลิก (ใช้เป็นฐานของการ์ดและ progress)
const activeCount = computed(() => props.village.projectCount - cancelledCount.value)

// ปุ่ม "ดู N โครงการ" — ถ้ามีแต่โครงการที่ยกเลิก ให้นับทั้งหมดเพื่อให้กดเข้าไปดูได้
const viewCount = computed(() =>
  activeCount.value > 0 ? activeCount.value : props.village.projectCount,
)

const completedCount = computed(() => props.village.statusCounts[PROJECT_STATUS.COMPLETED] ?? 0)

const completedPercent = computed(() => {
  if (!activeCount.value) return 0
  return Math.round((completedCount.value / activeCount.value) * 100)
})

// สรุปจำนวนและงบประมาณของแต่ละสถานะ (รวมยกเลิกแล้ว)
const statusItems = computed(() => [
  {
    status: PROJECT_STATUS.PENDING_APPROVAL,
    label: 'บรรจุแผนพัฒนาท้องถิ่น',
    count: props.village.statusCounts[PROJECT_STATUS.PENDING_APPROVAL] ?? 0,
    budget: props.village.statusBudgets?.[PROJECT_STATUS.PENDING_APPROVAL] ?? 0,
  },
  {
    status: PROJECT_STATUS.BUDGET_APPROVED,
    label: 'อนุมัติงบประมาณ',
    count: props.village.statusCounts[PROJECT_STATUS.BUDGET_APPROVED] ?? 0,
    budget: props.village.statusBudgets?.[PROJECT_STATUS.BUDGET_APPROVED] ?? 0,
  },
  {
    status: PROJECT_STATUS.IN_PROGRESS,
    label: 'กำลังดำเนินการ',
    count: props.village.statusCounts[PROJECT_STATUS.IN_PROGRESS] ?? 0,
    budget: props.village.statusBudgets?.[PROJECT_STATUS.IN_PROGRESS] ?? 0,
  },
  {
    status: PROJECT_STATUS.COMPLETED,
    label: 'ดำเนินการเสร็จสิ้น',
    count: completedCount.value,
    budget: props.village.statusBudgets?.[PROJECT_STATUS.COMPLETED] ?? 0,
  },
  {
    status: PROJECT_STATUS.CANCELLED,
    label: 'ยกเลิก',
    count: cancelledCount.value,
    budget: props.village.statusBudgets?.[PROJECT_STATUS.CANCELLED] ?? 0,
  },
])

function selectVillage() {
  if (!hasProjects.value) return
  emit('select', props.village.id)
}
</script>

<template>
  <article
    :class="[
      'group flex h-full flex-col rounded-[14px] border bg-white p-4 transition',
      hasProjects
        ? 'cursor-pointer border-[#BFC9C3]/70 hover:border-[#1D5C48]/40 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30'
        : 'border-dashed border-[#BFC9C3]',
    ]"
    :role="hasProjects ? 'button' : undefined"
    :tabindex="hasProjects ? 0 : undefined"
    :aria-label="
      hasProjects
        ? `เปิดหน้าจัดการโครงการของ${villageFullLabel(village.name, village.mooNo, village.subdistrict)}`
        : undefined
    "
    @click="selectVillage"
    @keydown.enter="selectVillage"
    @keydown.space.prevent="selectVillage"
  >
    <div class="flex items-start justify-between gap-2">
      <span class="rounded-[6px] bg-[#F1F4F2] px-2 py-[3px] text-[12px] leading-none text-[#505F76]">
        หมู่ที่ {{ village.mooNo }}
        <template v-if="village.subdistrict"> · ต.{{ village.subdistrict }}</template>
      </span>
      <div class="text-right">
        <span class="whitespace-nowrap text-[28px] font-semibold leading-none tracking-tight">
          {{ activeCount }}
          <span class="text-[13px] font-normal text-[#505F76]">โครงการ</span>
        </span>
      </div>
    </div>

    <h3 class="mt-2 text-[19px] font-semibold leading-[24px] text-[#181C1B]">
      {{ villageLabel(village.name) }}
    </h3>

    <div class="mt-3 border-t border-[#E3E8E5] pt-2">
      <div class="flex items-baseline justify-between gap-2 text-[13px] leading-[18px]">
        <span class="text-[#505F76]">งบประมาณรวม:</span>
        <span class="text-[14px] font-semibold text-[#181C1B]">
          {{ Number(village.budget) > 0 ? `${formatNumber(village.budget)} บาท` : '-' }}
        </span>
      </div>

      <div class="mt-2 space-y-[3px] text-[12px] leading-[16px]">
        <template v-if="hasProjects">
          <div
            v-for="item in statusItems"
            :key="item.status"
            class="flex items-center gap-[5px]"
          >
            <span class="h-2 w-2 shrink-0 rounded-full" :class="STATUS_DOT[item.status]" />
            <span class="min-w-0 truncate text-[#505F76]">
              {{ item.label }} {{ item.count }}
            </span>
            <span class="ml-auto shrink-0 text-[11px] tabular-nums text-[#9AA5A0]">
              {{ formatNumber(item.budget) }} บาท
            </span>
          </div>
        </template>
        <span v-else class="text-[12px] italic text-[#707974]">
          ยังไม่มีโครงการในแผน/ปีที่เลือก
        </span>
      </div>

      <div v-if="activeCount > 0" class="mt-3">
        <div class="flex items-baseline justify-between gap-2 text-[11px] leading-[15px] text-[#505F76]">
          <span>ความคืบหน้า (เสร็จสิ้น)</span>
          <span class="font-medium text-[#181C1B]">
            {{ completedCount }}/{{ activeCount }} · {{ completedPercent }}%
          </span>
        </div>
        <div class="mt-1 h-[6px] w-full overflow-hidden rounded-full bg-[#EAF2EE]">
          <div
            class="h-full rounded-full bg-[#22C55E] transition-[width] duration-300"
            :style="{ width: `${completedPercent}%` }"
          />
        </div>
      </div>
    </div>

    <div class="mt-auto pt-4">
      <template v-if="hasProjects">
        <div
          class="flex w-full items-center justify-center gap-2 rounded-[8px] bg-[#EAF2EE] px-3 py-[9px] text-[12px] font-medium leading-none text-[#1D5C48] transition group-hover:bg-[#DCEBE3]"
        >
          <AdminIcon name="eye" class="h-4 w-4" />
          ดู {{ viewCount }} โครงการ
        </div>
      </template>

      <template v-else>
        <div
          class="mb-2 flex items-center gap-[6px] rounded-[6px] bg-[#F1F4F2] px-2 py-[6px] text-[10px] leading-[14px] text-[#505F76]"
        >
          <AdminIcon name="info" class="h-3.5 w-3.5 shrink-0" />
          <span>สามารถเสนอก่อการใหม่ให้หมู่บ้านนี้</span>
        </div>
        <div
          class="flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-[8px] border border-[#1D5C48] bg-white px-3 py-[8px] text-[12px] font-medium leading-none text-[#1D5C48]"
          title="ยังไม่เปิดใช้งานในระบบ (อยู่นอกขอบเขต Proposal ข้อ 15)"
        >
          <AdminIcon name="plus" class="h-4 w-4" />
          เสนอก่อการใหม่ให้หมู่บ้านนี้
        </div>
      </template>
    </div>
  </article>
</template>
