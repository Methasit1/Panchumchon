<script setup>
import { computed } from 'vue'

const props = defineProps({
  moo: { type: [Number, String], default: 1 },
  // ใช้สลับฉากภาพวาดให้หมู่บ้านแต่ละแห่งไม่ซ้ำกัน (ค่าเริ่มต้นใช้หมู่ที่)
  variant: { type: [Number, String], default: null },
})

// รูปวาดจากต้นฉบับดีไซน์ community-plan.html (วาดเส้นแบบมือ) — ใช้ซ้ำได้ทุกการ์ด
const SHAPES = {
  birds:
    '<path d="M0 5Q6 4 10 10Q13 2 21 1M26 16Q31 15 34 20Q38 14 43 14" fill="none" stroke="#285b51" stroke-width="2.2" stroke-linecap="round"/>',
  tree:
    '<path fill="currentColor" d="M0-69C-19-68-26-14-1-15C30-15 14-69 0-69Z"/><path fill="#124a422b" d="M-7-66Q-11-25 13-25Q2-7-13-22Q-23-43-7-66"/><path d="M0 0V-48M0-30L8-39M0-24L-10-37" stroke="#205649" stroke-width="3" stroke-linecap="round" fill="none"/>',
  oak:
    '<path fill="currentColor" d="M-16-12C-37-13-32-40-21-42C-20-66 10-72 17-46C38-45 36-14 15-12Z"/><path fill="#113f3629" d="M-19-49Q-14-17 28-21Q20-7-16-12Q-42-17-19-49"/><path d="M0 0v-39M0-19l-13-11M0-26l11-11" stroke="#254d3d" stroke-width="3.5" stroke-linecap="round" fill="none"/>',
  house:
    '<path d="M-43 0v-35l20-22 20 24V0" fill="#fff4cb"/><path d="M-3-33H44V0H-3" fill="#e6b979"/><path d="M-49-29l26-35 28 35h-11l-17-22-17 22Z" fill="#873f2c"/><path d="M-23-64q27 5 48 1Q40-34 52-29H3Z" fill="currentColor"/><path d="M-23-64Q4-60 25-63M-48-29l25-35L3-29h49" stroke="#7f4131" stroke-width="2.5" fill="none"/><path fill="#674431" d="M-30 0v-22h14V0M7-22h9v13H7zm19 0h9v13h-9z"/><path stroke="#874f2f" d="M-43 0H44" stroke-width="4"/><circle cx="-23" cy="-36" r="3.3" fill="#ac673f"/>',
  rice:
    '<path d="M0 0l-4-7m4 7 1-10m-1 10 5-5M13 2l-3-5m3 5 4-7" fill="none" stroke="#59883d" stroke-width="2" stroke-linecap="round"/>',
}

// ฉากหมู่บ้าน 7 แบบตามต้นฉบับดีไซน์
const SCENES = [
  { house: [[94, 69, 0.47, '#b65d39'], [60, 70, 0.69]], tree: [[33, 69, 0.64]], oak: [[120, 73, 0.48]] },
  { house: [[97, 71, 0.61, '#b75639']], tree: [[65, 68, 0.54]], oak: [[42, 70, 0.83, '#619a43'], [20, 74, 0.4]] },
  { house: [[74, 70, 0.62, '#37746d'], [34, 72, 0.4]], tree: [[107, 70, 0.91], [126, 73, 0.58, '#78a242']], oak: [] },
  { house: [[43, 70, 0.55], [83, 74, 0.43, '#ab5737']], tree: [[15, 73, 0.45]], oak: [[109, 69, 0.86, '#3a8157']] },
  { house: [[71, 69, 0.72, '#b55031']], tree: [[29, 66, 0.56]], oak: [[114, 69, 0.74], [35, 75, 0.38, '#80a242']] },
  { house: [[93, 71, 0.61, '#ce8632']], tree: [[54, 68, 0.76, '#63953b'], [35, 70, 0.99]], oak: [[17, 73, 0.38]] },
  { house: [[35, 71, 0.47, '#c35434'], [102, 69, 0.55, '#407772']], tree: [[129, 72, 0.41]], oak: [[72, 66, 0.77]] },
]

const SUN_X = [98, 82, 33, 72, 108, 87, 44]

function icon(name, x, y, size, color = '') {
  const style = color ? ` style="color:${color}"` : ''
  return `<g transform="translate(${x} ${y}) scale(${size})"${style}>${SHAPES[name]}</g>`
}

const artMarkup = computed(() => {
  const raw = Number(props.variant ?? props.moo) || 1
  const sceneNo = ((Math.abs(Math.trunc(raw)) - 1) % 7) + 1
  const scene = SCENES[sceneNo - 1]
  const isRiver = [2, 5, 7].includes(sceneNo)
  const sunX = SUN_X[sceneNo - 1]

  const pieces = [
    ...scene.tree.map(([x, y, s, c]) => icon('tree', x, y, s, c || '#2e795d')),
    ...scene.house.map(([x, y, s, c]) => icon('house', x, y, s, c || '#d87441')),
    ...scene.oak.map(([x, y, s, c]) => icon('oak', x, y, s, c || '#43844b')),
  ].join('')

  return `
    <path d="M12 76a60 60 0 0 1 120 0" fill="${sceneNo % 2 ? '#e7f3ef' : '#fceac2'}"/>
    <circle cx="${sunX}" cy="31" r="12" fill="#ffbb42"/>
    <path d="M8 71Q22 57 40 48L53 36Q59 30 65 36L80 48Q103 39 136 73Z" fill="#91bfa5"/>
    <path d="M12 73Q37 46 61 56Q87 36 104 46L134 72Z" fill="#5ba07d"/>
    <path d="M2 76Q20 60 60 65Q89 59 142 75Q81 103 2 76" fill="#97be4d"/>
    ${pieces}
    <path d="M0 76Q40 64 99 80Q67 97 0 76" fill="#e6bd51"/>
    <path d="M18 82Q72 85 113 71Q132 70 144 77Q83 101 18 82" fill="#64a345"/>
    <path d="M29 86Q69 87 91 78Q112 71 142 77Q99 97 29 86" fill="${isRiver ? '#68babc' : '#a8c950'}"/>
    <path d="M80 73Q49 77 73 82T45 89" stroke="#fff0bd" stroke-width="3" fill="none"/>
    <path d="M24 78l20-2m49 7 16-2m-9-3 20-2" stroke="#fff8d6" stroke-width="1.5"/>
    ${icon('birds', sunX > 70 ? 35 : 75, 15, 0.46)}
  `
})
</script>

<template>
  <svg viewBox="0 0 144 98" aria-hidden="true" class="block h-auto max-w-full shrink-0" v-html="artMarkup" />
</template>
