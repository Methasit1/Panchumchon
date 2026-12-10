<script setup>
import { computed, ref } from 'vue'
import { formatNumber, formatMillion } from '@/shared/utils/format'

const props = defineProps({
  items: { type: Array, default: () => [] }, // { label, value, count? }
  valueLabel: { type: String, default: 'บาท' },
  color: { type: String, default: 'var(--brand-accent)' },
  emptyText: { type: String, default: 'ไม่มีข้อมูลในช่วงเวลาที่เลือก' },
})

const hoverIndex = ref(-1)
const max = computed(() => Math.max(0, ...props.items.map((i) => Number(i.value) || 0)))

const ticks = computed(() => {
  const m = max.value
  if (m <= 0) return [0]
  const rough = m / 4
  const pow = Math.pow(10, Math.floor(Math.log10(rough)))
  const step = Math.ceil(rough / pow) * pow || 1
  const top = Math.ceil(m / step) * step
  const out = []
  for (let v = 0; v <= top + step * 0.001; v += step) out.push(Math.round(v))
  return out
})
const topTick = computed(() => ticks.value[ticks.value.length - 1] || 1)

const chartW = 760
const chartH = 320
const left = 64
const right = 20
const topPad = 16
const bottomPad = 40
const plotW = computed(() => chartW - left - right)
const plotH = computed(() => chartH - topPad - bottomPad)

const barSlot = computed(() => (props.items.length ? plotW.value / props.items.length : plotW.value))
const barW = computed(() => Math.max(18, Math.min(72, barSlot.value * 0.55)))

function yFor(value) {
  const v = Number(value) || 0
  if (topTick.value <= 0) return topPad + plotH.value
  return topPad + plotH.value - (v / topTick.value) * plotH.value
}
function hFor(value) {
  return topPad + plotH.value - yFor(value)
}
function xFor(i) {
  return left + i * barSlot.value + (barSlot.value - barW.value) / 2
}
</script>

<template>
  <div>
    <div v-if="!items.length" class="flex h-[260px] items-center justify-center rounded-[10px] border border-dashed border-[#BFC9C3] bg-[#FAFCFB] text-[14px] text-[#707974]">
      {{ emptyText }}
    </div>
    <div v-else class="overflow-x-auto">
      <div class="min-w-[420px]">
        <svg :viewBox="`0 0 ${chartW} ${chartH}`" class="block w-full" style="height: 320px">
          <!-- y grid -->
          <g v-for="t in ticks" :key="'t-' + t">
            <line
              :x1="left"
              :y1="yFor(t)"
              :x2="chartW - right"
              :y2="yFor(t)"
              :stroke="t === 0 ? 'var(--border)' : 'var(--border-soft)'"
              stroke-width="1"
            />
            <text :x="left - 8" :y="yFor(t) + 4" text-anchor="end" font-size="11" fill="var(--text-muted)">
              {{ formatMillion(t) }}
            </text>
          </g>

          <!-- bars -->
          <g v-for="(item, i) in items" :key="i" @mouseenter="hoverIndex = i" @mouseleave="hoverIndex = -1">
            <rect
              :x="xFor(i)"
              :y="yFor(item.value)"
              :width="barW"
              :height="Math.max(0, hFor(item.value))"
              rx="5"
              :fill="color"
              :opacity="hoverIndex === -1 || hoverIndex === i ? 1 : 0.35"
              class="transition-all duration-150"
            />
            <!-- value on top -->
            <text
              v-if="Number(item.value) > 0"
              :x="xFor(i) + barW / 2"
              :y="yFor(item.value) - 6"
              text-anchor="middle"
              font-size="11"
              :fill="hoverIndex === i ? 'var(--text-primary)' : 'var(--text-secondary)'"
            >{{ formatMillion(item.value) }}</text>
            <!-- x label -->
            <text
              :x="xFor(i) + barW / 2"
              :y="chartH - 10"
              text-anchor="middle"
              font-size="12"
              :fill="hoverIndex === i ? 'var(--text-primary)' : 'var(--text-secondary)'"
              :font-weight="hoverIndex === i ? '600' : '400'"
            >{{ item.label }}</text>
          </g>
        </svg>

        <div v-if="hoverIndex >= 0 && items[hoverIndex]" class="mt-2 rounded-[8px] border border-[#BFC9C3]/70 bg-[#F8FAF9] px-3 py-2 text-[12px] text-[#181C1B]">
          <span class="font-medium">ปีงบประมาณ {{ items[hoverIndex].label }}</span>
          <span class="text-[#707974]"> — </span>
          <span class="font-semibold text-[#1D5C48]">{{ formatNumber(items[hoverIndex].value) }}</span>
          <span class="text-[#505F76]"> {{ valueLabel }}</span>
          <span v-if="items[hoverIndex].count != null" class="text-[#707974]"> ({{ formatNumber(items[hoverIndex].count) }} โครงการ)</span>
        </div>
      </div>
    </div>
  </div>
</template>
