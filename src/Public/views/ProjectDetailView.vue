<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import PublicNavbar from '@/Public/components/PublicNavbar.vue'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'
import { formatThaiDate } from '@/shared/utils/thaiDate'
import { getCachedProjectDetail, getPublicProjectById } from '@/services/public'

const route = useRoute()
const projectId = computed(() => String(route.params.projectId ?? ''))

const STATUS_STYLE = {
  [PROJECT_STATUS.PENDING_APPROVAL]: {
    chip: 'bg-[#E8EEF3] text-[#475569]',
    dot: 'bg-[#8FA0B2]',
  },
  [PROJECT_STATUS.IN_PROGRESS]: {
    chip: 'bg-[#FEF3C7] text-[#92400E]',
    dot: 'bg-[#F59E0B]',
  },
  [PROJECT_STATUS.COMPLETED]: {
    chip: 'bg-[#D8F8E1] text-[#065F46]',
    dot: 'bg-[#22C55E]',
  },
  [PROJECT_STATUS.CANCELLED]: {
    chip: 'bg-[#EEF1F4] text-[#475569]',
    dot: 'bg-[#8FA0B2]',
  },
}

const project = ref(null)
const loading = ref(true)
const errorMessage = ref('')

const villageBackTo = computed(() => {
  const villageId = project.value?.villageId
  if (villageId) return { name: 'public-projects', params: { villageId } }
  return { name: 'public-villages' }
})

function statusStyle(status) {
  return STATUS_STYLE[status] ?? STATUS_STYLE[PROJECT_STATUS.PENDING_APPROVAL]
}

function statusLabel(status) {
  return STATUS_LABEL[status] || 'ไม่ระบุสถานะ'
}

function formatPlannedDate(value) {
  return formatThaiDate(value) || '-/-/-'
}

function formatBudget(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return '-'
  return `฿${num.toLocaleString('th-TH', { maximumFractionDigits: 2 })}`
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

function osmLink(lat, lng) {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`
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

onMounted(() => loadProject())
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAF9] text-[#181C1B]">
    <!-- <PublicNavbar /> -->

    <main class="mx-auto w-full max-w-3xl px-4 py-5 sm:py-6">
      <RouterLink
        :to="villageBackTo"
        class="mb-4 inline-flex items-center gap-2 rounded-md text-[15px] font-medium text-[#004432] transition hover:text-[#1D5C48] focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <path d="M19 12H5m0 0l6 6m-6-6l6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span>กลับไปหน้ารายการโครงการ</span>
      </RouterLink>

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
        <section class="rounded-2xl border border-[#E2E8F0] bg-white px-5 pb-4 pt-5">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <h1 class="min-w-0 flex-1 text-[20px] font-bold leading-tight text-[#181C1B] sm:text-[24px]">
              {{ project.name }}
            </h1>
            <span
              class="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium"
              :class="statusStyle(project.status).chip"
            >
              <span class="h-2 w-2 shrink-0 rounded-full" :class="statusStyle(project.status).dot" aria-hidden="true" />
              {{ statusLabel(project.status) }}
            </span>
          </div>

          <p class="mt-1.5 text-[13px] text-[#505F76]">
            <span>{{ project.villageName || 'ไม่ระบุหมู่บ้าน' }}</span>
            <span v-if="project.planYear != null"> · ปีแผน {{ project.planYear }}</span>
          </p>

          <!-- <div class="my-4 border-t border-[#E2E8F0]" /> -->

          <!-- <nav class="flex items-center gap-4 text-[13px]" aria-label="แท็บรายละเอียดโครงการ">
            <span class="font-medium text-[#181C1B]">ข้อมูลทั่วไป</span>
            <span class="text-[#94A3B8]" aria-hidden="true">•</span>
            <span class="cursor-not-allowed text-[#94A3B8]" aria-disabled="true" title="ยังไม่เปิดใช้งานในเวอร์ชันนี้">ประเมินความพึงพอใจ</span>
          </nav> -->
        </section>

        <section class="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
          <div class="flex flex-col gap-3.5 text-[14px]">
            <span
              v-if="project.isDelayed"
              class="inline-flex w-fit items-center rounded-full bg-[#B91C1C] px-4 py-1 text-[13px] font-medium text-white"
            >
              เสร็จล่าช้า
            </span>

            <div>
              <span class="font-semibold text-[#181C1B]">ประเภทโครงสร้างพื้นฐาน: </span>
              <span class="text-[#505F76]">{{ project.infraType || '-' }}</span>
            </div>

            <div>
              <p class="font-semibold text-[#181C1B]">วัตถุประสงค์:</p>
              <p class="mt-1 whitespace-pre-line leading-relaxed text-[#505F76]">{{ project.objective || '-' }}</p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M8 2v3m8-3v3M3.5 9h17M5 5h14a1.5 1.5 0 011.5 1.5v13A1.5 1.5 0 0119 21H5a1.5 1.5 0 01-1.5-1.5v-13A1.5 1.5 0 015 5z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p><span class="font-semibold text-[#181C1B]">วันที่คาดว่าจะเริ่ม: </span><span class="text-[#505F76]">{{ formatPlannedDate(project.plannedStart) }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M8 2v3m8-3v3M3.5 9h17M5 5h14a1.5 1.5 0 011.5 1.5v13A1.5 1.5 0 0119 21H5a1.5 1.5 0 01-1.5-1.5v-13A1.5 1.5 0 015 5z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p><span class="font-semibold text-[#181C1B]">วันที่คาดว่าจะสิ้นสุด: </span><span class="text-[#505F76]">{{ formatPlannedDate(project.plannedEnd) }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M3 21h18M5 21V7l8-4 6 3v15M9 10h.01M9 14h.01M9 18h.01M15 10h.01M15 14h.01M15 18h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p><span class="font-semibold text-[#181C1B]">หน่วยงานผู้รับผิดชอบ: </span><span class="text-[#505F76]">{{ project.agencies?.length ? project.agencies.join(', ') : '-' }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M2 7a2 2 0 012-2h16a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V7zm0 3h20M16 15h2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p><span class="font-semibold text-[#181C1B]">งบประมาณ: </span><span class="text-[#505F76]">{{ project.budgetAmount != null ? `${formatBudget(project.budgetAmount)} บาท` : '- บาท' }}</span></p>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                <path d="M8.5 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM20 15l-4.5-4.5L6 20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <div class="min-w-0 flex-1">
                <p><span class="font-semibold text-[#181C1B]">รูปก่อนปรับปรุง: </span><span v-if="!project.beforeImages?.length" class="text-[#505F76]">-</span></p>
                <div v-if="project.beforeImages?.length" class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <a v-for="(img, i) in project.beforeImages" :key="img.url + i" :href="img.url" target="_blank" rel="noopener noreferrer" class="block overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAF9]">
                    <img :src="img.url" :alt="img.name || `รูปก่อนปรับปรุง ${i + 1}`" class="h-28 w-full object-cover" loading="lazy" />
                  </a>
                </div>
              </div>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M4 7a2 2 0 012-2h12a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V7z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                <path d="M8.5 11.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM20 15l-4.5-4.5L6 20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <div class="min-w-0 flex-1">
                <p><span class="font-semibold text-[#181C1B]">รูปหลังปรับปรุง: </span><span v-if="!project.afterImages?.length" class="text-[#505F76]">-</span></p>
                <div v-if="project.afterImages?.length" class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <a v-for="(img, i) in project.afterImages" :key="img.url + i" :href="img.url" target="_blank" rel="noopener noreferrer" class="block overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAF9]">
                    <img :src="img.url" :alt="img.name || `รูปหลังปรับปรุง ${i + 1}`" class="h-28 w-full object-cover" loading="lazy" />
                  </a>
                </div>
              </div>
            </div>

            <div class="flex items-start gap-2.5">
              <svg viewBox="0 0 24 24" class="mt-0.5 h-5 w-5 shrink-0 text-[#004432]" fill="none" aria-hidden="true">
                <path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                <circle cx="12" cy="10" r="2.5" stroke="currentColor" stroke-width="1.8" />
              </svg>
              <div class="min-w-0 flex-1">
                <p>
                  <span class="font-semibold text-[#181C1B]">ที่ตั้ง: </span>
                  <span v-if="!hasLocation(project)" class="text-[#505F76]">{{ project.locationText || '-' }}</span>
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
                    :href="osmLink(project.latitude, project.longitude)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="block border-t border-[#E2E8F0] px-3 py-2 text-[12px] text-[#004432] hover:bg-[#F8FAF9]"
                  >
                    เปิดใน OpenStreetMap
                  </a>
                </div>
              </div>
            </div>

            <div>
              <span class="font-semibold text-[#181C1B]">หมายเหตุ: </span>
              <span class="text-[#505F76]">{{ project.note || '-' }}</span>
            </div>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>
