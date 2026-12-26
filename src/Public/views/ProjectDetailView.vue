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
  return { name: 'public-villages' }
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

const objectiveEl = ref(null)
const objectiveExpanded = ref(false)
const objectiveOverflow = ref(false)

function measureObjective() {
  const el = objectiveEl.value
  if (!el || objectiveExpanded.value) return

  const clampedHeight = el.clientHeight

  // วัดจากข้อความเต็มจริง ๆ แล้วค่อยกลับมา clamp เหมือนเดิม
  el.classList.remove('line-clamp-3')
  el.style.setProperty('-webkit-line-clamp', 'unset')
  const fullHeight = el.scrollHeight
  el.classList.add('line-clamp-3')
  el.style.removeProperty('-webkit-line-clamp')

  objectiveOverflow.value = fullHeight > clampedHeight + 1
}

async function scheduleObjectiveMeasure() {
  if (objectiveExpanded.value) return
  await nextTick()
  // วัดหลัง DOM อัปเดตทันที ไม่พึ่ง requestAnimationFrame
  // เพราะ rAF อาจถูก throttle/ไม่ทำงานเมื่อแท็บไม่ถูกโฟกัส ทำให้ปุ่ม "อ่านเพิ่มเติม" หาย
  measureObjective()
}

watch(project, () => {
  objectiveExpanded.value = false
})

watch([project, objectiveExpanded, loading], () => {
  if (!loading.value) scheduleObjectiveMeasure()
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
  window.addEventListener('resize', measureObjective)
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('resize', measureObjective)
  window.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAF9] text-[#181C1B]">
    <!-- <PublicNavbar /> -->

    <main class="mx-auto w-full max-w-3xl px-4 py-5 sm:py-6">
      <button
        type="button"
        class="inline-flex items-center gap-2 rounded-md text-[15px] font-medium text-[#004432] transition hover:text-[#1D5C48] focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20"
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
        <div class="h-36 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
        <div class="h-96 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
      </div>

      <p
        v-else-if="!project"
        class="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-10 text-center text-[14px] text-[#505F76]"
      >
        ไม่พบข้อมูลโครงการ
      </p>

      <template v-else>
        <section class="px-5 pb-4 pt-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <h2 class="min-w-0 flex-1 text-[18px] font-bold leading-tight text-[#181C1B] sm:text-[20px]">
              {{ project.name }}
            </h2>
          </div>

          <!-- <div class="py-1.5">
            <span
                class="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium leading-none"
                :class="statusStyle(project.status).chip"
              >
                <span
                  class="h-1.5 w-1.5 shrink-0 rounded-full"
                  :class="statusStyle(project.status).dot"
                  aria-hidden="true"
                />
                {{ statusLabel(project.status) }}
              </span>
          </div> -->

          <p class="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-snug text-[#505F76]">
            <span class="font-medium text-[#181C1B]">{{ project.infraType || '-' }}</span>
            <span class="text-[#BFC9C3]" aria-hidden="true">•</span>
            <span class="font-medium text-[#181C1B]">{{ project.strategyName || '-' }}</span>
          </p>

          <div class="mt-1.5">
            <span
                class="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium leading-none"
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
          <!-- <div class="my-4 border-t border-[#E2E8F0]" /> -->

          <!-- <nav class="flex items-center gap-4 text-[13px]" aria-label="แท็บรายละเอียดโครงการ">
            <span class="font-medium text-[#181C1B]">ข้อมูลทั่วไป</span>
            <span class="text-[#94A3B8]" aria-hidden="true">•</span>
            <span class="cursor-not-allowed text-[#94A3B8]" aria-disabled="true" title="ยังไม่เปิดใช้งานในเวอร์ชันนี้">ประเมินความพึงพอใจ</span>
          </nav> -->
        </section>

        <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div class="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <p class="text-[12px] text-[#707974]">งบประมาณ</p>
            <p class="mt-1 text-[15px] font-semibold text-[#181C1B]">{{ budgetLabel }}</p>
          </div>
          <div class="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <p class="text-[12px] text-[#707974]">ช่วงปีแผน</p>
            <p class="mt-1 text-[15px] font-semibold text-[#181C1B]">
              {{ planRange || 'ยังไม่ระบุช่วงปีแผน' }}
            </p>
          </div>
          <div class="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <p class="text-[12px] text-[#707974]">ปีงบประมาณที่อนุมัติ</p>
            <p class="mt-1 text-[15px] font-semibold text-[#181C1B]">
              {{ project.budgetYears?.length ? project.budgetYears.join(', ') : 'ยังไม่ระบุปีงบประมาณที่อนุมัติ' }}
            </p>
          </div>
        </div>

        <section class="mt-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-3.5 text-[14px]">
            <!-- <div>
              <span class="font-semibold text-[#181C1B]">ประเภทโครงสร้างพื้นฐาน: </span>
              <span class="text-[#505F76]">{{ project.infraType || '-' }}</span>
            </div>
            
            <div>
              <span class="font-semibold text-[#181C1B]">ประเภทยุทธศาสตร์: </span>
              <span class="text-[#505F76]">{{ project.strategyName || '-' }}</span>
            </div> -->

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <div class="min-w-0 flex-1">
                <p
                  ref="objectiveEl"
                  class="leading-relaxed text-[#505F76]"
                  :class="objectiveExpanded ? '' : 'line-clamp-3'"
                >
                  <span class="font-semibold text-[#181C1B]">ปัญหา/ความต้องการ: </span>{{ project.objective || '-' }}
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
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M3 21h18M5 21V7l8-4 6 3v15M9 10h.01M9 14h.01M9 18h.01M15 10h.01M15 14h.01M15 18h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p><span class="font-semibold text-[#181C1B]">หน่วยงานผู้รับผิดชอบ: </span><span class="text-[#505F76]">{{ project.agencies?.length ? project.agencies.join(', ') : 'ยังไม่ระบุหน่วยงาน' }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p>
                <span class="font-semibold text-[#181C1B]">แหล่งเงิน: </span>
                <span class="text-[#505F76]">{{ project.fundingSources?.length ? project.fundingSources.join(' / ') : 'ยังไม่ระบุแหล่งเงิน' }}</span>
              </p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                <circle cx="12" cy="10" r="2.5" stroke="currentColor" stroke-width="1.8" />
              </svg>
              <div class="min-w-0 flex-1">
                <p>
                  <span class="font-semibold text-[#181C1B]">ที่ตั้ง: </span>
                  <span v-if="!hasLocation(project)" class="text-[#505F76]">{{ project.locationText || 'ยังไม่ระบุตำแหน่งที่ตั้ง' }}</span>
                </p>
                <div v-if="hasLocation(project)" class="mt-2 overflow-hidden rounded-xl border border-[#E2E8F0]">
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
                    class="block border-t border-[#E2E8F0] px-3 py-2 text-[12px] text-[#004432] hover:bg-[#F8FAF9]"
                  >
                    เปิดใน Google Maps
                  </a>
                </div>
              </div>
            </div>

            <div v-if="project.note?.trim() || project.status === PROJECT_STATUS.CANCELLED" class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M6 3h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                <path d="M15 3v5h5M9 12h7M9 16h5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <div class="min-w-0 flex-1">
                <p>
                  <span class="font-semibold text-[#181C1B]">หมายเหตุ: </span>
                  <span class="text-[#505F76]">{{ project.note?.trim() || '-' }}</span>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section class="mt-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <h3 class="text-[14px] font-semibold text-[#181C1B]">ก่อนปรับปรุง</h3>
              <div v-if="project.beforeImages?.length" class="mt-3 grid grid-cols-1 gap-3">
                <button
                  v-for="(img, i) in project.beforeImages"
                  :key="img.path + i"
                  type="button"
                  class="group relative block overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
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
              <div v-else class="mt-3 flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAF9] px-4 py-6 text-center">
                <svg viewBox="0 0 24 24" class="h-8 w-8 text-[#94A3B8]" fill="none" aria-hidden="true">
                  <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M8.5 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM20 15l-4.5-4.5L6 20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span class="text-[13px] text-[#505F76]">ยังไม่มีรูปภาพ</span>
              </div>
            </div>

            <div>
              <h3 class="text-[14px] font-semibold text-[#181C1B]">หลังปรับปรุง</h3>
              <div v-if="project.afterImages?.length" class="mt-3 grid grid-cols-1 gap-3">
                <button
                  v-for="(img, i) in project.afterImages"
                  :key="img.path + i"
                  type="button"
                  class="group relative block overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAF9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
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
              <div v-else class="mt-3 flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAF9] px-4 py-6 text-center">
                <svg viewBox="0 0 24 24" class="h-8 w-8 text-[#94A3B8]" fill="none" aria-hidden="true">
                  <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                  <path d="M8.5 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM20 15l-4.5-4.5L6 20" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span class="text-[13px] text-[#505F76]">ยังไม่มีรูปภาพ</span>
              </div>
            </div>
          </div>
        </section>
      </template>
    </main>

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
