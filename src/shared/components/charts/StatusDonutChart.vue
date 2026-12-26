<script setup>
import { computed, ref } from 'vue'
import { formatNumber } from '@/shared/utils/format'
import { PROJECT_STATUS, STATUS_SHORT_LABEL } from '@/shared/constants/status'

const props = defineProps({
  counts: { type: Object, default: () => ({}) },
  // เปอร์เซ็นต์เสร็จสิ้นที่แสดงตรงกลางวง (ตามสเปก)
  completionPercent: { type: Number, default: null },
})

const STATUS_COLOR = {
  [PROJECT_STATUS.PENDING_APPROVAL]: '#F59E0B',
  [PROJECT_STATUS.BUDGET_APPROVED]: '#8B5CF6',
  [PROJECT_STATUS.IN_PROGRESS]: '#3B82F6',
  [PROJECT_STATUS.COMPLETED]: '#22C55E',
}

const items = computed(() =>
  [
    PROJECT_STATUS.PENDING_APPROVAL,
    PROJECT_STATUS.BUDGET_APPROVED,
    PROJECT_STATUS.IN_PROGRESS,
    PROJECT_STATUS.COMPLETED,
  ].map((s) => ({
    key: s,
    label: STATUS_SHORT_LABEL[s],
    value: Number(props.counts[s] ?? 0),
    color: STATUS_COLOR[s],
  })),
)

const total = computed(() => items.value.reduce((sum, i) => sum + i.value, 0))

const size = 200
const cx = size / 2
const cy = size / 2
const r = 74
const stroke = 28
const C = 2 * Math.PI * r

const segments = computed(() => {
  let offset = 0
  return items.value.map((i) => {
    const pct = total.value ? i.value / total.value : 0
    const dash = pct * C
    const seg = { ...i, pct, dash, gap: C - dash, offset: -offset }
    offset += dash
    return seg
  })
})

const hover = ref(null)
const centerMain = computed(() => {
  if (hover.value) return formatNumber(hover.value.value)
  if (props.completionPercent != null) return `${props.completionPercent}%`
  return '0%'
})
const centerLabel = computed(() => {
  if (hover.value) return hover.value.label
  return 'ดำเนินการเสร็จสิ้น'
})
</script>

<template>
  <div v-if="total <= 0" class="flex h-[260px] items-center justify-center rounded-[10px] border border-dashed border-[#BFC9C3] bg-[#FAFCFB] text-[14px] text-[#707974]">
    ไม่มีข้อมูลในช่วงเวลาที่เลือก
  </div>
  <div v-else class="flex flex-col items-center gap-5">
    <div class="relative shrink-0" :style="{ width: size + 'px', height: size + 'px' }">
      <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`" class="block">
        <circle :cx="cx" :cy="cy" :r="r" fill="none" stroke="var(--border-soft)" :stroke-width="stroke" />
        <g>
          <circle
            v-for="seg in segments"
            :key="seg.key"
            :cx="cx"
            :cy="cy"
            :r="r"
            fill="none"
            :stroke="seg.color"
            :stroke-width="hover && hover.key === seg.key ? stroke + 4 : stroke"
            :stroke-dasharray="`${seg.dash} ${seg.gap}`"
            :stroke-dashoffset="seg.offset"
            :transform="`rotate(-90 ${cx} ${cy})`"
            class="transition-all duration-200"
            @mouseenter="hover = seg"
            @mouseleave="hover = null"
          />
        </g>
      </svg>
      <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span class="text-[30px] font-semibold leading-none text-[#181C1B]">{{ centerMain }}</span>
        <span class="mt-1 max-w-[100px] text-[12px] leading-[15px] text-[#505F76]">{{ centerLabel }}</span>
      </div>
    </div>

    <ul class="w-full max-w-[320px] space-y-2">
      <li
        v-for="seg in segments"
        :key="seg.key"
        class="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[13px] transition"
        :class="hover && hover.key === seg.key ? 'bg-[#F1F4F2]' : ''"
        @mouseenter="hover = seg"
        @mouseleave="hover = null"
      >
        <span class="h-[10px] w-[10px] shrink-0 rounded-full" :style="{ backgroundColor: seg.color }" />
        <span class="flex-1 text-[#181C1B]">{{ seg.label }}</span>
        <span class="font-medium text-[#181C1B]">{{ formatNumber(seg.value) }}</span>
        <span class="w-11 text-right text-[12px] text-[#707974]">
          {{ total ? Math.round(seg.pct * 100) : 0 }}%
        </span>
      </li>
    </ul>
  </div>
</template>
