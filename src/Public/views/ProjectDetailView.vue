<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PublicNavbar from '@/Public/components/PublicNavbar.vue'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'
import {
  getCachedProjectDetail,
  getPublicAttachmentUrl,
  getPublicProjectById,
} from '@/services/public'
import { formatNumber } from '@/shared/utils/format'
import { formatThaiDate } from '@/shared/utils/thaiDate'

const route = useRoute()
const router = useRouter()
const projectId = computed(() => String(route.params.projectId ?? ''))

const STATUS_STYLE = {
  [PROJECT_STATUS.PENDING_APPROVAL]: {
    chip: 'bg-[#FEF3C7] text-[#92400E]',
    dot: 'bg-[#F2B705]',
  },
  [PROJECT_STATUS.BUDGET_APPROVED]: {
    chip: 'bg-[#EDE9FE] text-[#5B21B6]',
    dot: 'bg-[#8B5CF6]',
  },
  [PROJECT_STATUS.IN_PROGRESS]: {
    chip: 'bg-[#DBEAFE] text-[#1D4ED8]',
    dot: 'bg-[#3B82F6]',
  },
  [PROJECT_STATUS.COMPLETED]: {
    chip: 'bg-[#DCFCE7] text-[#166534]',
    dot: 'bg-[#22C55E]',
  },
  [PROJECT_STATUS.CANCELLED]: {
    chip: 'bg-[#FEE2E2] text-[#991B1B]',
    dot: 'bg-[#F87171]',
  },
}

const project = ref(null)
const loading = ref(true)
const errorMessage = ref('')

const lightbox = ref(null)
const lightboxLoading = ref(false)

const villageBackTo = computed(() => {
  const villageId = project.value?.villageId
  if (villageId) return { name: 'public-projects', params: { villageId } }
  return { name: 'public-home' }
})

function goBack() {
  const hasBack = window.history.length > 1 && !!router.options?.history?.state?.back
  if (hasBack) {
    router.back()
    return
  }
  router.push(villageBackTo.value)
}

// plan_end_year จะมีก็ต่อเมื่อรัน migration ฝั่ง DB แล้ว
// ถ้ายังไม่มีให้ใช้ปีเริ่มแผนเป็นปีสิ้นสุดไปก่อน → แสดงเป็น "ช่วงปีแผน <ปี>" เสมอ
const planRange = computed(() => {
  const start = project.value?.planYear
  if (start == null) return ''
  const end = project.value?.planEndYear ?? start
  return start === end ? String(start) : `${start}–${end}`
})

// 0/null ให้แสดงว่ารอจัดสรร ไม่ใช่ 0 บาท (กันเข้าใจผิดว่าโครงการไม่ใช้งบ)
// ยกเลิกแล้วให้โชว์ - ไม่ใช่รอจัดสรร
const budgetLabel = computed(() => {
  if (project.value?.status === PROJECT_STATUS.CANCELLED) return '-'
  const n = Number(project.value?.budgetAmount)
  return Number.isFinite(n) && n > 0 ? formatBudget(n) : 'รอจัดสรรงบประมาณ'
})

const budgetYearAmountRows = computed(() => {
  const entries = Object.entries(project.value?.budgetYearAmounts ?? {})
    .map(([year, amount]) => ({ year: Number(year), amount: Number(amount) || 0 }))
    .filter((item) => Number.isFinite(item.year))
    .sort((a, b) => b.year - a.year)
  return entries
})

function formatDate(value) {
  return formatThaiDate(value) || 'ยังไม่ระบุ'
}

const objectiveEl = ref(null)
const objectiveExpanded = ref(false)
const objectiveOverflow = ref(false)
const purposeEl = ref(null)
const purposeExpanded = ref(false)
const purposeOverflow = ref(false)

function measureClampedText(el, expanded) {
  if (!el || expanded) return false

  const clampedHeight = el.clientHeight

  // วัดจากข้อความเต็มจริง ๆ แล้วค่อยกลับมา clamp เหมือนเดิม
  el.classList.remove('line-clamp-3')
  el.style.setProperty('-webkit-line-clamp', 'unset')
  const fullHeight = el.scrollHeight
  el.classList.add('line-clamp-3')
  el.style.removeProperty('-webkit-line-clamp')

  return fullHeight > clampedHeight + 1
}

function measureObjective() {
  objectiveOverflow.value = measureClampedText(objectiveEl.value, objectiveExpanded.value)
}

function measurePurpose() {
  purposeOverflow.value = measureClampedText(purposeEl.value, purposeExpanded.value)
}

async function scheduleTextMeasure() {
  await nextTick()
  // วัดหลัง DOM อัปเดตทันที ไม่พึ่ง requestAnimationFrame
  // เพราะ rAF อาจถูก throttle/ไม่ทำงานเมื่อแท็บไม่ถูกโฟกัส ทำให้ปุ่ม "อ่านเพิ่มเติม" หาย
  if (!objectiveExpanded.value) measureObjective()
  if (!purposeExpanded.value) measurePurpose()
}

function measureAllText() {
  measureObjective()
  measurePurpose()
}

watch(project, () => {
  objectiveExpanded.value = false
  purposeExpanded.value = false
})

watch([project, objectiveExpanded, purposeExpanded, loading], () => {
  if (!loading.value) scheduleTextMeasure()
}, { immediate: true })

watch(lightbox, (value) => {
  document.body.style.overflow = value ? 'hidden' : ''
})

function statusStyle(status) {
  return STATUS_STYLE[status] ?? STATUS_STYLE[PROJECT_STATUS.PENDING_APPROVAL]
}

function statusLabel(status) {
  return STATUS_LABEL[status] || 'ไม่ระบุสถานะ'
}

function formatBudget(value) {
  if (value == null || value === '') return '0 บาท'
  const num = Number(value)
  if (!Number.isFinite(num)) return '0 บาท'
  return `${num.toLocaleString('th-TH', { maximumFractionDigits: 2 })} บาท`
}

function hasLocation(p) {
  return Number.isFinite(p?.latitude) && Number.isFinite(p?.longitude)
}

function osmEmbedUrl(lat, lng) {
  const delta = 0.005
  const left = lng - delta
  const right = lng + delta
  const top = lat + delta
  const bottom = lat - delta
  const bbox = [left, bottom, right, top].map((n) => n.toFixed(6)).join('%2C')
  const marker = `${lat.toFixed(6)}%2C${lng.toFixed(6)}`
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${marker}`
}

function googleMapsLink(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`
}

async function refreshImageUrl(img) {
  if (!img?.path) return img?.url || ''
  const url = await getPublicAttachmentUrl(img.path)
  if (url) img.url = url
  return url
}

async function openImage(img, title) {
  if (!img) return
  lightboxLoading.value = true
  const url = await refreshImageUrl(img)
  lightboxLoading.value = false
  lightbox.value = { url: url || img.url || '', name: img.name || '', title }
}

function closeImage() {
  lightbox.value = null
  lightboxLoading.value = false
}

function handleKeydown(event) {
  if (event.key === 'Escape' && lightbox.value) closeImage()
}

async function loadProject({ force = false } = {}) {
  const id = projectId.value
  if (!id) {
    project.value = null
    loading.value = false
    return
  }

  const cached = getCachedProjectDetail(id)
  if (cached) project.value = cached
  const hasData = Boolean(project.value)
  if (!hasData) loading.value = true
  errorMessage.value = ''

  try {
    const data = await getPublicProjectById(id, { force })
    project.value = data
  } catch (error) {
    errorMessage.value = error?.message || 'ไม่สามารถโหลดรายละเอียดโครงการได้'
    if (!hasData) project.value = null
  } finally {
    loading.value = false
  }
}

watch(projectId, () => {
  project.value = getCachedProjectDetail(projectId.value)
  loadProject()
})

onMounted(() => {
  loadProject()
  window.addEventListener('resize', measureAllText)
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('resize', measureAllText)
  window.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAF9] text-[#163a33]">
    <!-- <PublicNavbar /> -->

    <div class="mx-auto w-full max-w-5xl px-4 pb-12 pt-5 sm:px-6 sm:pt-7 lg:px-8">
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-md text-[14px] font-medium text-[#1D5C48] transition hover:text-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/20"
        @click="goBack"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <path d="M19 12H5m0 0l6 6m-6-6l6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>ย้อนกลับ</span>
      </button>

      <div
        v-if="errorMessage"
        class="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
        role="alert"
      >
        <p>{{ errorMessage }}</p>
        <button
          type="button"
          class="mt-2 rounded border border-red-300 px-3 py-1 text-[12px] font-medium text-red-700 hover:bg-red-100"
          @click="loadProject({ force: true })"
        >
          ลองใหม่
        </button>
      </div>

      <div v-else-if="loading" class="space-y-4" aria-hidden="true">
        <div class="mt-4 h-44 animate-pulse rounded-[28px] border border-[#DCE5E1] bg-white" />
        <div class="mt-4 h-96 animate-pulse rounded-[22px] border border-[#DCE5E1] bg-white" />
      </div>

      <p
        v-else-if="!project"
        class="mt-4 rounded-[22px] border border-[#DCE5E1] bg-white px-4 py-10 text-center text-[14px] text-[#4f685f]"
      >
        ไม่พบข้อมูลโครงการ
      </p>

      <template v-else>
        <section
          class="public-page-hero relative isolate mt-4 overflow-hidden rounded-[28px] border border-[#DCE5E1] px-5 py-6 sm:px-8 sm:py-8"
        >
          <span
            class="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-[#FFCD65]/35 blur-2xl"
            aria-hidden="true"
          />
          <span
            class="pointer-events-none absolute -bottom-16 left-1/3 h-40 w-40 rounded-full bg-[#78B7A0]/25 blur-2xl"
            aria-hidden="true"
          />
          <div class="relative z-10">
            <p class="flex items-center gap-2 text-[12px] font-semibold tracking-[0.08em] text-[#086449]">
              <svg
                viewBox="0 0 24 24"
                class="h-4 w-4"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M6 3h9l5 5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
                <path d="M15 3v5h5M9 12h7M9 16h5" />
              </svg>
              รายละเอียดโครงการ
            </p>
            <h1
              class="mt-2.5 max-w-3xl text-[22px] font-bold leading-snug tracking-[-0.01em] text-[#163a33] sm:text-[30px]"
            >
              {{ project.name }}
            </h1>

            <div class="mt-4 flex flex-wrap items-center gap-2">
              <span
                class="inline-flex items-center rounded-full border border-[#DCE5E1] bg-white/80 px-3 py-1.5 text-[12px] font-medium text-[#354f47]"
              >
                {{ project.infraType || '-' }}
              </span>
              <span
                class="inline-flex items-center rounded-full border border-[#DCE5E1] bg-white/80 px-3 py-1.5 text-[12px] font-medium text-[#354f47]"
              >
                {{ project.strategyName || '-' }}
              </span>
              <span
                class="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12px] font-semibold leading-none"
                :class="statusStyle(project.status).chip"
              >
                <span
                  class="h-1.5 w-1.5 shrink-0 rounded-full"
                  :class="statusStyle(project.status).dot"
                  aria-hidden="true"
                />
                {{ statusLabel(project.status) }}
              </span>
            </div>
          </div>
        </section>

        <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div
            class="relative overflow-hidden rounded-[22px] border border-[#B7DCC9] bg-[#EDF6ED] p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
          >
            <span
              class="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-[#FFCD65]/35 blur-2xl"
              aria-hidden="true"
            />
            <p class="relative flex items-center gap-2 text-[12px] font-medium text-[#086449]">
              <span
                class="grid h-7 w-7 place-items-center rounded-full bg-white/70 text-[#1D5C48]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M3 7h18v11H3zM3 11h18M7 15h3" />
                </svg>
              </span>
              งบประมาณ
            </p>
            <p class="relative mt-3 text-[19px] font-bold leading-snug text-[#163a33] sm:text-[21px]">
              {{ budgetLabel }}
            </p>
          </div>
          <div
            class="rounded-[22px] border border-[#DCE5E1] bg-white p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
          >
            <p class="flex items-center gap-2 text-[12px] font-medium text-[#4f685f]">
              <span
                class="grid h-7 w-7 place-items-center rounded-full bg-[#EDF6ED] text-[#1D5C48]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M8 3v4M16 3v4M3 10h18" />
                </svg>
              </span>
              ช่วงปีแผน
            </p>
            <p class="mt-3 text-[19px] font-bold leading-snug text-[#163a33] sm:text-[21px]">
              {{ planRange || 'ยังไม่ระบุช่วงปีแผน' }}
            </p>
          </div>
          <div
            class="rounded-[22px] border border-[#DCE5E1] bg-white p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
          >
            <p class="flex items-center gap-2 text-[12px] font-medium text-[#4f685f]">
              <span
                class="grid h-7 w-7 place-items-center rounded-full bg-[#EDF6ED] text-[#1D5C48]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 20V10M10 20V4M16 20v-7M20 20H4" />
                </svg>
              </span>
              ปีงบประมาณที่อนุมัติ
            </p>
            <p class="mt-3 text-[19px] font-bold leading-snug text-[#163a33] sm:text-[21px]">
              {{ project.budgetYears?.length ? project.budgetYears.join(', ') : 'ยังไม่ระบุปีงบประมาณที่อนุมัติ' }}
            </p>
          </div>
        </div>

        <section
          class="mt-4 rounded-[22px] border border-[#DCE5E1] bg-white p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-7"
        >
          <header class="mb-4 flex items-center gap-2">
            <span class="h-1.5 w-1.5 rounded-full bg-[#086449]" aria-hidden="true" />
            <h2 class="text-[16px] font-bold text-[#163a33] sm:text-[18px]">ข้อมูลโครงการ</h2>
          </header>
          <div class="grid gap-3.5 text-[14px]">
            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <path d="M12 3v3m0 12v3m9-9h-3M6 12H3m14.36 5.36-2.12-2.12M8.76 8.76 6.64 6.64m10.72 0-2.12 2.12M8.76 15.24l-2.12 2.12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                <circle cx="12" cy="12" r="3.5" stroke="currentColor" stroke-width="1.8" />
              </svg>
              <p><span class="font-semibold text-[#163a33]">สถานะโครงการ: </span><span class="text-[#4f685f]">{{ statusLabel(project.status) || '-' }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <path d="M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
              <p><span class="font-semibold text-[#163a33]">ปีที่เสนอแผน: </span><span class="text-[#4f685f]">{{ project.proposedYear || '-' }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <path d="M3 21h18M5 21V7l8-4 6 3v15M9 10h.01M9 14h.01M9 18h.01M15 10h.01M15 14h.01M15 18h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p><span class="font-semibold text-[#163a33]">หน่วยงานผู้รับผิดชอบ: </span><span class="text-[#4f685f]">{{ project.agencies?.length ? project.agencies.join(', ') : 'ยังไม่ระบุหน่วยงาน' }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <path d="M12 3v18M5 7h14M7 7l-2 5h4L7 7zm10 0-2 5h4l-2-5z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p><span class="font-semibold text-[#163a33]">ยุทธศาสตร์: </span><span class="text-[#4f685f]">{{ project.strategyName || '-' }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <path d="M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p>
                <span class="font-semibold text-[#163a33]">แหล่งเงิน: </span>
                <span class="text-[#4f685f]">{{ project.fundingSources?.length ? project.fundingSources.join(' / ') : 'ยังไม่ระบุแหล่งเงิน' }}</span>
              </p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <path d="M4 6h16M4 12h16M4 18h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              </svg>
              <p><span class="font-semibold text-[#163a33]">ประเภทโครงสร้างพื้นฐาน: </span><span class="text-[#4f685f]">{{ project.infraType || '-' }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <div class="min-w-0 flex-1">
                <p
                  ref="objectiveEl"
                  class="leading-relaxed text-[#4f685f]"
                  :class="objectiveExpanded ? '' : 'line-clamp-3'"
                >
                  <span class="font-semibold text-[#163a33]">ปัญหา/ความต้องการ: </span>{{ project.objective || '-' }}
                </p>
                <button
                  v-if="project.objective && objectiveOverflow"
                  type="button"
                  class="mt-1 text-[13px] font-medium text-[#1D5C48] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/20"
                  @click="objectiveExpanded = !objectiveExpanded"
                >
                  {{ objectiveExpanded ? 'ย่อ' : 'อ่านเพิ่มเติม' }}
                </button>
              </div>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.8" />
                <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8" />
                <circle cx="12" cy="12" r="1" fill="currentColor" />
              </svg>
              <div class="min-w-0 flex-1">
                <p
                  ref="purposeEl"
                  class="leading-relaxed text-[#4f685f]"
                  :class="purposeExpanded ? '' : 'line-clamp-3'"
                >
                  <span class="font-semibold text-[#163a33]">วัตถุประสงค์: </span>{{ project.purpose || '-' }}
                </p>
                <button
                  v-if="project.purpose && purposeOverflow"
                  type="button"
                  class="mt-1 text-[13px] font-medium text-[#1D5C48] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/20"
                  @click="purposeExpanded = !purposeExpanded"
                >
                  {{ purposeExpanded ? 'ย่อ' : 'อ่านเพิ่มเติม' }}
                </button>
              </div>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
                <path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                <circle cx="12" cy="10" r="2.5" stroke="currentColor" stroke-width="1.8" />
              </svg>
              <div class="min-w-0 flex-1">
                <p>
                  <span class="font-semibold text-[#163a33]">ที่ตั้ง: </span>
                  <span v-if="!hasLocation(project)" class="text-[#4f685f]">{{ project.locationText || 'ยังไม่ระบุตำแหน่งที่ตั้ง' }}</span>
                </p>
                <div v-if="hasLocation(project)" class="mt-2 overflow-hidden rounded-xl border border-[#DCE5E1]">
                  <iframe
                    :title="`แผนที่โครงการ ${project.name}`"
                    :src="osmEmbedUrl(project.latitude, project.longitude)"
                    class="h-52 w-full sm:h-64"
                    loading="lazy"
                    referrerpolicy="no-referrer-when-downgrade"
                  />
                  <a
                    :href="googleMapsLink(project.latitude, project.longitude)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="block border-t border-[#DCE5E1] px-3 py-2 text-[12px] font-medium text-[#1D5C48] hover:bg-[#F8FAF9]"
                  >
                    เปิดใน Google Maps
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          class="mt-4 rounded-[22px] border border-[#DCE5E1] bg-white p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-7"
        >
              <header class="mb-4 flex items-center gap-2">
                <span class="h-1.5 w-1.5 rounded-full bg-[#086449]" aria-hidden="true" />
                <h2 class="text-[16px] font-bold text-[#163a33] sm:text-[18px]">งบประมาณและแผนการดำเนินงาน</h2>
              </header>

              <div class="grid gap-4 sm:grid-cols-2">
                <div class="rounded-[16px] border border-[#E6EEEA] bg-[#FAFCFB] p-4">
                  <p class="text-[13px] font-semibold text-[#163a33]">งบประมาณรายปี</p>
                  <div v-if="budgetYearAmountRows.length" class="mt-3 space-y-2">
                    <div
                      v-for="row in budgetYearAmountRows"
                      :key="row.year"
                      class="flex items-center justify-between gap-3 text-[13px]"
                    >
                      <span class="text-[#4f685f]">ปี {{ row.year }}</span>
                      <span class="font-medium text-[#163a33]">{{ formatNumber(row.amount) }} บาท</span>
                    </div>
                  </div>
                  <p v-else class="mt-2 text-[13px] text-[#4f685f]">ยังไม่ระบุงบประมาณรายปี</p>
                </div>

                <div class="rounded-[16px] border border-[#E6EEEA] bg-[#FAFCFB] p-4">
                  <p class="text-[13px] font-semibold text-[#163a33]">ระยะเวลาดำเนินงาน</p>
                  <dl class="mt-3 space-y-2 text-[13px]">
                    <div class="flex items-start justify-between gap-3">
                      <dt class="text-[#4f685f]">วันเริ่มตามแผน</dt>
                      <dd class="text-right font-medium text-[#163a33]">{{ formatDate(project.plannedStart) }}</dd>
                    </div>
                    <div class="flex items-start justify-between gap-3">
                      <dt class="text-[#4f685f]">วันสิ้นสุดตามแผน</dt>
                      <dd class="text-right font-medium text-[#163a33]">{{ formatDate(project.plannedEnd) }}</dd>
                    </div>
                    <div class="flex items-start justify-between gap-3">
                      <dt class="text-[#4f685f]">วันเริ่มจริง</dt>
                      <dd class="text-right font-medium text-[#163a33]">{{ formatDate(project.actualStart) }}</dd>
                    </div>
                    <div class="flex items-start justify-between gap-3">
                      <dt class="text-[#4f685f]">วันสิ้นสุดจริง</dt>
                      <dd class="text-right font-medium text-[#163a33]">{{ formatDate(project.actualEnd) }}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            </section>

            <section
              class="mt-4 rounded-[22px] border border-[#DCE5E1] bg-white p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-7"
            >
              <header class="mb-4 flex items-center gap-2">
                <span class="h-1.5 w-1.5 rounded-full bg-[#086449]" aria-hidden="true" />
                <h2 class="text-[16px] font-bold text-[#163a33] sm:text-[18px]">ภาพก่อน–หลังปรับปรุง</h2>
              </header>
          <div class="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <h3 class="flex items-center gap-2 text-[14px] font-semibold text-[#163a33]">
                <span class="inline-flex items-center rounded-full bg-[#FFF4CB] px-2.5 py-1 text-[11.5px] font-semibold text-[#8A5A12]">ก่อนปรับปรุง</span>
              </h3>
              <div v-if="project.beforeImages?.length" class="mt-3 grid grid-cols-1 gap-3">
                <button
                  v-for="(img, i) in project.beforeImages"
                  :key="img.path + i"
                  type="button"
                  class="group relative block overflow-hidden rounded-xl border border-[#DCE5E1] bg-[#F8FAF9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
                  :aria-label="`ขยายรูปก่อนปรับปรุง ${i + 1}`"
                  @click="openImage(img, 'ก่อนปรับปรุง')"
                >
                  <img
                    :src="img.url"
                    :alt="img.name || `รูปก่อนปรับปรุง ${i + 1}`"
                    class="aspect-[4/3] w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                  <span class="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white transition sm:opacity-0 sm:group-hover:opacity-100">
                    <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
                      <circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.8" />
                      <path d="M11 8v6M8 11h6M20 20l-4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                    </svg>
                    แตะเพื่อขยาย
                  </span>
                </button>
              </div>
              <div v-else class="mt-3 flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-[#DCE5E1] bg-[#F8FAF9] px-4 py-6 text-center">
                <svg viewBox="0 0 24 24" class="h-8 w-8 text-[#94A3B8]" fill="none" aria-hidden="true">
                  <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M8.5 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM20 15l-4.5-4.5L6 20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span class="text-[13px] text-[#4f685f]">ยังไม่มีรูปภาพ</span>
              </div>
            </div>

            <div>
              <h3 class="flex items-center gap-2 text-[14px] font-semibold text-[#163a33]">
                <span class="inline-flex items-center rounded-full bg-[#EDF6ED] px-2.5 py-1 text-[11.5px] font-semibold text-[#1D5C48]">หลังปรับปรุง</span>
              </h3>
              <div v-if="project.afterImages?.length" class="mt-3 grid grid-cols-1 gap-3">
                <button
                  v-for="(img, i) in project.afterImages"
                  :key="img.path + i"
                  type="button"
                  class="group relative block overflow-hidden rounded-xl border border-[#DCE5E1] bg-[#F8FAF9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
                  :aria-label="`ขยายรูปหลังปรับปรุง ${i + 1}`"
                  @click="openImage(img, 'หลังปรับปรุง')"
                >
                  <img
                    :src="img.url"
                    :alt="img.name || `รูปหลังปรับปรุง ${i + 1}`"
                    class="aspect-[4/3] w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                    loading="lazy"
                  />
                  <span class="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white transition sm:opacity-0 sm:group-hover:opacity-100">
                    <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
                      <circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="1.8" />
                      <path d="M11 8v6M8 11h6M20 20l-4-4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                    </svg>
                    แตะเพื่อขยาย
                  </span>
                </button>
              </div>
              <div v-else class="mt-3 flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-[#DCE5E1] bg-[#F8FAF9] px-4 py-6 text-center">
                <svg viewBox="0 0 24 24" class="h-8 w-8 text-[#94A3B8]" fill="none" aria-hidden="true">
                  <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M8.5 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM20 15l-4.5-4.5L6 20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span class="text-[13px] text-[#4f685f]">ยังไม่มีรูปภาพ</span>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>

    <Teleport to="body">
      <div
        v-if="lightbox"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 sm:p-8"
        role="dialog"
        aria-modal="true"
        :aria-label="`รูป${lightbox.title}`"
        @click.self="closeImage"
      >
        <button
          type="button"
          class="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="ปิดรูป"
          @click="closeImage"
        >
          <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>

        <figure v-if="lightboxLoading" class="text-center text-[14px] text-white/80">
          กำลังโหลดรูป...
        </figure>
        <figure v-else-if="lightbox.url" class="max-h-full w-full max-w-5xl text-center">
          <img
            :src="lightbox.url"
            :alt="lightbox.name || lightbox.title"
            class="mx-auto max-h-[85vh] w-auto max-w-[95vw] rounded-lg bg-white object-contain shadow-xl"
          />
          <figcaption class="mt-3 text-[13px] text-white/80">
            {{ lightbox.title }} · {{ lightbox.name || 'ไม่ระบุชื่อไฟล์' }}
          </figcaption>
        </figure>
        <figure v-else class="text-center text-[14px] text-white/80">
          ไม่สามารถโหลดรูปได้ กรุณาลองใหม่
        </figure>
      </div>
    </Teleport>
  </div>
</template>
