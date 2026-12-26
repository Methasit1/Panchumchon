<script setup>
import { computed } from 'vue'
import { FISCAL_YEAR_FILTER } from '@/shared/constants/project'
import { PROJECT_STATUS, STATUS_SHORT_LABEL } from '@/shared/constants/status'
import { ALL_PLANS } from '@/services/planPeriods'
import { villageFullLabel } from '@/shared/utils/village'
import AdminIcon from './icons/AdminIcon.vue'

const props = defineProps({
  villages: { type: Array, default: () => [] },
  counts: { type: Object, default: () => ({}) },
  planPeriods: { type: Array, default: () => [] },
  // ปีที่ต้องแสดงใน dropdown (ถูกคำนวณจากช่วงปีแผนที่เลือกในหน้าแดชบอร์ด)
  fiscalYears: { type: Array, default: () => [] },
  // หน้าจัดการโครงการต้องเห็น/กรองฉบับร่างได้ ส่วนแดชบอร์ดไม่นับฉบับร่าง
  includeDraft: { type: Boolean, default: false },
})

// ตัวกรองเป็นของหน้าแดชบอร์ด/จัดการโครงการ จึงเก็บ state ไว้ใน View
const villageId = defineModel('villageId', { default: '' })
const status = defineModel('status', { default: '' })
const search = defineModel('search', { default: '' })
const planPeriodId = defineModel('planPeriodId', { default: ALL_PLANS })
const fiscalYear = defineModel('fiscalYear', { default: FISCAL_YEAR_FILTER.ALL })

// เรียงตามลำดับสถานะจริง ไม่รวมตัวเลือก "ทั้งหมด"
const statusChips = computed(() => {
  const values = props.includeDraft
    ? [
        PROJECT_STATUS.DRAFT,
        PROJECT_STATUS.PENDING_APPROVAL,
        PROJECT_STATUS.BUDGET_APPROVED,
        PROJECT_STATUS.IN_PROGRESS,
        PROJECT_STATUS.COMPLETED,
        PROJECT_STATUS.CANCELLED,
      ]
    : [
        PROJECT_STATUS.PENDING_APPROVAL,
        PROJECT_STATUS.BUDGET_APPROVED,
        PROJECT_STATUS.IN_PROGRESS,
        PROJECT_STATUS.COMPLETED,
        PROJECT_STATUS.CANCELLED,
      ]

  return [
    { value: '', label: 'ทั้งหมด', count: null },
    ...values.map((value) => ({
      value,
      label: STATUS_SHORT_LABEL[value],
      count: props.counts[value] ?? 0,
    })),
  ]
})
</script>

<template>
  <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white px-4 py-3">
    <div class="flex flex-wrap items-center gap-x-2 gap-y-2">
      <span class="text-[13px] font-medium leading-none text-[#181C1B]">ตัวกรอง:</span>

      <!-- ยุบปุ่ม "ทั้งหมด" + dropdown หมู่บ้านให้เป็น dropdown เดียว -->
      <div class="relative">
        <select
          v-model="villageId"
          class="h-8 min-w-[128px] appearance-none rounded-[7px] border border-[#BFC9C3] bg-white pl-[10px] pr-7 text-[13px] leading-none text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
        >
          <option value="">ทุกหมู่บ้าน</option>
          <option v-for="village in villages" :key="village.village_id" :value="village.village_id">
            {{ villageFullLabel(village.village_name, village.moo_no, village.subdistrict) }}
          </option>
        </select>
        <AdminIcon
          name="chevron-down"
          class="pointer-events-none absolute right-[6px] top-[6px] h-4 w-4 text-[#505F76]"
        />
      </div>

      <div class="relative">
        <select
          v-model="planPeriodId"
          class="h-8 min-w-[124px] appearance-none rounded-[7px] border border-[#BFC9C3] bg-white pl-[10px] pr-7 text-[13px] leading-none text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
        >
          <option :value="ALL_PLANS">ทุกแผน</option>
          <option v-for="period in planPeriods" :key="period.id" :value="period.id">
            {{ period.label }}
          </option>
        </select>
        <AdminIcon
          name="chevron-down"
          class="pointer-events-none absolute right-[6px] top-[6px] h-4 w-4 text-[#505F76]"
        />
      </div>

      <div class="relative">
        <select
          v-model="fiscalYear"
          class="h-8 min-w-[190px] appearance-none rounded-[7px] border border-[#BFC9C3] bg-white pl-[10px] pr-7 text-[13px] leading-none text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
        >
          <option :value="FISCAL_YEAR_FILTER.ALL">ทุกปีงบประมาณ</option>
          <option :value="FISCAL_YEAR_FILTER.UNAPPROVED">ยังไม่ได้รับอนุมัติงบประมาณ</option>
          <option v-for="year in fiscalYears" :key="year" :value="year">
            {{ year }}
          </option>
        </select>
        <AdminIcon
          name="chevron-down"
          class="pointer-events-none absolute right-[6px] top-[6px] h-4 w-4 text-[#505F76]"
        />
      </div>

      <div class="relative ml-auto w-full sm:w-auto">
        <AdminIcon
          name="search"
          class="pointer-events-none absolute left-[9px] top-[9px] h-[14px] w-[14px] text-[#707974]"
        />
        <input
          v-model="search"
          type="search"
          placeholder="ค้นหาชื่อโครงการ หรือหมู่บ้าน..."
          class="h-8 w-full rounded-[7px] border border-[#BFC9C3] bg-white pl-[30px] pr-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 sm:w-[260px]"
        />
      </div>
    </div>

    <div
      class="mt-[10px] flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#E3E8E5] pt-[10px]"
    >
      <span class="text-[13px] leading-none text-[#505F76]">สถานะ:</span>
      <button
        v-for="chip in statusChips"
        :key="chip.value"
        type="button"
        :class="[
          'rounded-[6px] px-2 py-[4px] text-[12px] leading-none transition',
          status === chip.value
            ? 'border border-[#1D5C48]/35 bg-[#EAF2EE] font-medium text-[#1D5C48]'
            : 'border border-transparent text-[#505F76] hover:bg-[#F1F4F2]',
        ]"
        :aria-pressed="status === chip.value"
        @click="status = chip.value"
      >
        {{ chip.label
        }}<template v-if="chip.value"> ({{ chip.count }})</template>
      </button>
    </div>
  </div>
</template>
