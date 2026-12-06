<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import PublicNavbar from '@/Public/components/PublicNavbar.vue'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'
import {
  UNAPPROVED_YEAR,
  getCachedAllProjects,
  listAllProjects,
  listBudgetYears,
} from '@/services/public'

const route = useRoute()
const router = useRouter()

function yearFromQuery() {
  const raw = route.query.year
  if (raw === undefined || raw === '') return ''
  const text = String(raw)
  if (text === UNAPPROVED_YEAR || text === 'none') return UNAPPROVED_YEAR
  const value = Number(text)
  return Number.isFinite(value) && value > 0 ? value : ''
}

const STATUS_STYLE = {
  [PROJECT_STATUS.PENDING_APPROVAL]: {
    chip: 'bg-[#FEF3C7] text-[#92400E]',
    dot: 'bg-[#F2B705]',
    top: 'bg-[#F2B705]',
    bar: 'bg-[#F2B705]',
  },
  [PROJECT_STATUS.IN_PROGRESS]: {
    chip: 'bg-[#DBEAFE] text-[#1D4ED8]',
    dot: 'bg-[#3B82F6]',
    top: 'bg-[#3B82F6]',
    bar: 'bg-[#3B82F6]',
  },
  [PROJECT_STATUS.COMPLETED]: {
    chip: 'bg-[#DCFCE7] text-[#166534]',
    dot: 'bg-[#2E9E5B]',
    top: 'bg-[#2E9E5B]',
    bar: 'bg-[#2E9E5B]',
  },
  [PROJECT_STATUS.CANCELLED]: {
    chip: 'bg-[#FEE2E2] text-[#991B1B]',
    dot: 'bg-[#F87171]',
    top: 'bg-[#F87171]',
    bar: 'bg-[#F87171]',
  },
}

const FILTERS = [
  { id: 'ALL', label: 'ทั้งหมด' },
  { id: PROJECT_STATUS.PENDING_APPROVAL, label: STATUS_LABEL[PROJECT_STATUS.PENDING_APPROVAL] },
  { id: PROJECT_STATUS.IN_PROGRESS, label: STATUS_LABEL[PROJECT_STATUS.IN_PROGRESS] },
  { id: PROJECT_STATUS.COMPLETED, label: STATUS_LABEL[PROJECT_STATUS.COMPLETED] },
  { id: PROJECT_STATUS.CANCELLED, label: STATUS_LABEL[PROJECT_STATUS.CANCELLED] },
]

const activeFilter = ref('ALL')
const projects = ref([])
const loading = ref(true)
const errorMessage = ref('')
const page = ref(1)
const PAGE_SIZE = 6

const years = ref([])
const selectedYear = ref(yearFromQuery())

const activeYear = computed(() => {
  const value = selectedYear.value
  if (value === '' || value == null) return null
  if (value === UNAPPROVED_YEAR) return UNAPPROVED_YEAR
  return Number(value)
})

const yearOptions = computed(() => {
  const fromQuery = yearFromQuery()
  const merged = [
    ...years.value,
    ...(Number.isFinite(fromQuery) && fromQuery > 0 ? [fromQuery] : []),
    ...(Number.isFinite(Number(selectedYear.value)) && Number(selectedYear.value) > 0
      ? [Number(selectedYear.value)]
      : []),
  ]
  return [...new Set(merged.map(Number).filter((y) => Number.isFinite(y) && y > 0))].sort((a, b) => b - a)
})

const filterCounts = computed(() => {
  const counts = { ALL: projects.value.length }
  for (const p of projects.value) {
    counts[p.status] = (counts[p.status] || 0) + 1
  }
  return counts
})

const visibleProjects = computed(() => {
  if (activeFilter.value === 'ALL') return projects.value
  return projects.value.filter((project) => project.status === activeFilter.value)
})

const totalPages = computed(() => Math.max(1, Math.ceil(visibleProjects.value.length / PAGE_SIZE)))
const pagedProjects = computed(() => {
  const start = (page.value - 1) * PAGE_SIZE
  return visibleProjects.value.slice(start, start + PAGE_SIZE)
})
const pageItems = computed(() => {
  const total = totalPages.value
  const current = page.value
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const items = [1]
  let left = Math.max(2, current - 1)
  let right = Math.min(total - 1, current + 1)
  if (current <= 3) right = 4
  if (current >= total - 2) left = total - 3
  if (left > 2) items.push('...')
  for (let i = left; i <= right; i += 1) items.push(i)
  if (right < total - 1) items.push('...')
  items.push(total)
  return items
})

watch(visibleProjects, () => {
  if (page.value > totalPages.value) page.value = totalPages.value
})

function formatBudget(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return 'ยังไม่ได้รับอนุมัติ'
  return `${amount.toLocaleString('th-TH')} บาท`
}

function planRange(project) {
  const start = project.planYear
  const end = project.planEndYear ?? project.planYear
  if (!start && !end) return ''
  if (start && end) return start === end ? String(start) : `${start} - ${end}`
  return String(start ?? end)
}

function statusStyle(status) {
  return STATUS_STYLE[status] ?? {
    chip: 'bg-[#F1F5F9] text-[#475569]',
    dot: 'bg-[#94A3B8]',
    top: 'bg-[#94A3B8]',
    bar: 'bg-[#94A3B8]',
  }
}

function statusLabel(status) {
  return STATUS_LABEL[status] || status || '-'
}

async function loadYears() {
  try {
    years.value = await listBudgetYears()
  } catch (error) {
    console.error(error)
    years.value = []
  }
}

function syncYearQuery() {
  const next = selectedYear.value === '' ? undefined : String(selectedYear.value)
  const current = route.query.year == null || route.query.year === '' ? undefined : String(route.query.year)
  if (next === current) return
  router.replace({ query: { ...route.query, year: next } })
}

async function loadData({ force = false } = {}) {
  const hasData = projects.value.length > 0
  if (!hasData) loading.value = true
  errorMessage.value = ''
  try {
    projects.value = await listAllProjects({ force, year: activeYear.value })
  } catch (error) {
    errorMessage.value = error?.message || 'ไม่สามารถโหลดรายการโครงการได้'
    if (!hasData) projects.value = []
  } finally {
    loading.value = false
  }
}

watch(
  () => route.query.year,
  () => {
    const next = yearFromQuery()
    if (next !== selectedYear.value) selectedYear.value = next
  },
)

watch(selectedYear, () => {
  page.value = 1
  syncYearQuery()
  projects.value = getCachedAllProjects(activeYear.value) ?? []
  loadData()
})

watch(activeFilter, () => {
  page.value = 1
})

watch(totalPages, (total) => {
  if (page.value > total) page.value = total
})

onMounted(async () => {
  await loadYears()
  await loadData()
})
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAFC] text-[#181C1B]">
    <!-- <PublicNavbar /> -->

    <main class="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <div class="flex flex-col items-start gap-4">
        <RouterLink
          to="/public/villages"
          class="inline-flex items-center gap-2 rounded-md text-[15px] font-medium text-[#004432] transition hover:text-[#1D5C48] focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20"
        >
          <svg viewBox="0 0 24 24" class="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
            <path
              d="M19 12H5m0 0l6 6m-6-6l6-6"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span>กลับไปหน้าหมู่บ้าน</span>
        </RouterLink>

        <h1 class="w-full truncate text-[24px] font-semibold leading-tight text-[#181C1B] sm:text-[30px]">
          ทุกหมู่บ้าน
        </h1>
      </div>

      <div class="mt-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div class="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
          <button
            v-for="filter in FILTERS"
            :key="filter.id"
            type="button"
            class="shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20 sm:text-[13px]"
            :class="
              activeFilter === filter.id
                ? 'border-[#1D5C48] bg-[#E8F0EA] text-[#1D5C48]'
                : 'border-[#BFC9C3] bg-white text-[#505F76] hover:border-[#1D5C48]/40 hover:text-[#1D5C48]'
            "
            @click="activeFilter = filter.id"
          >
            {{ filter.label }} ({{ filterCounts[filter.id] ?? 0 }})
          </button>
        </div>

        <div class="flex shrink-0 items-center gap-2">
          <label
            for="approved-year-filter"
            class="whitespace-nowrap text-[12px] font-medium text-[#505F76] sm:text-[13px]"
          >
            ปีที่อนุมัติ
          </label>
          <select
            id="approved-year-filter"
            v-model="selectedYear"
            class="max-w-[200px] rounded-full border border-[#BFC9C3] bg-white px-3 py-1.5 text-[12px] font-medium text-[#1D5C48] focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20 sm:text-[13px]"
          >
            <option value="">ทุกปี</option>
            <option v-for="year in yearOptions" :key="year" :value="year">{{ year }}</option>
            <option :value="UNAPPROVED_YEAR">ยังไม่ได้รับอนุมัติ</option>
          </select>
        </div>
      </div>

      <div class="mt-4 flex items-center justify-between gap-3">
        <p class="text-[13px] text-[#505F76]">
          <span v-if="loading">กำลังโหลดโครงการ...</span>
          <span v-else>พบ {{ visibleProjects.length }} โครงการ</span>
        </p>
        <button
          v-if="!loading"
          type="button"
          class="text-[13px] font-medium text-[#1D5C48] hover:underline"
          @click="loadData({ force: true })"
        >
          รีเฟรช
        </button>
      </div>

      <div
        v-if="errorMessage"
        class="mt-4 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
        role="alert"
      >
        <p>{{ errorMessage }}</p>
        <button
          type="button"
          class="mt-2 rounded border border-red-300 px-3 py-1 text-[12px] font-medium text-red-700 hover:bg-red-100"
          @click="loadData({ force: true })"
        >
          ลองใหม่
        </button>
      </div>

      <div v-else-if="loading" class="mt-4 grid gap-4 lg:grid-cols-2" aria-hidden="true">
        <div v-for="n in 4" :key="n" class="h-[220px] animate-pulse rounded-[12px] border border-[#BFC9C3]/70 bg-white" />
      </div>

      <p
        v-else-if="visibleProjects.length === 0"
        class="mt-4 rounded-[12px] border border-[#BFC9C3] bg-white px-4 py-8 text-center text-[14px] text-[#505F76]"
      >
        <span v-if="projects.length === 0 && activeYear === UNAPPROVED_YEAR">ไม่พบโครงการที่ยังไม่ได้รับอนุมัติ</span>
        <span v-else-if="projects.length === 0 && activeYear">ไม่พบโครงการในปีที่เลือก</span>
        <span v-else-if="projects.length === 0">ยังไม่มีโครงการ</span>
        <span v-else>ไม่พบโครงการในสถานะที่เลือก</span>
      </p>

      <div v-else class="mt-4 grid gap-4 lg:grid-cols-2">
        <article
          v-for="project in pagedProjects"
          :key="project.id"
          :class="project.status === PROJECT_STATUS.CANCELLED ? 'opacity-70' : ''"
          class="overflow-hidden rounded-[12px] border border-[#BFC9C3] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
        >
          <div class="h-1 w-full" :class="statusStyle(project.status).top" aria-hidden="true" />

          <div class="p-4 sm:p-5">
            <div class="flex items-start justify-between gap-3 border-b border-[#E5E7EB] pb-4">
              <div class="min-w-0">
                <p class="text-[12px] font-medium text-[#1D5C48]">{{ project.villageName || 'ไม่ระบุหมู่บ้าน' }}</p>
                <h2 class="mt-1 text-[16px] font-semibold leading-snug text-[#181C1B]">
                  {{ project.name }}
                </h2>

                <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-snug text-[#505F76]">
                  <span>
                    <span class="font-medium text-[#181C1B]">{{ project.infraType || '-' }}</span>
                  </span>
                  <span class="text-[#BFC9C3]" aria-hidden="true">•</span>
                  <span>
                    <span class="font-medium text-[#181C1B]">{{ project.strategyName || '-' }}</span>
                  </span>
                </p>

                <div class="mt-1.5">
                  <span
                    class="mt-1 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium leading-none"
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
            </div>

            <dl class="mt-3 flex flex-col gap-1.5 text-[13px]">
              <div class="flex items-baseline gap-2">
                <dt class="shrink-0 text-[#707974]">งบประมาณ:</dt>
                <dd class="font-semibold tabular-nums text-[#004432]">
                  {{ project.status === PROJECT_STATUS.CANCELLED ? '-' : formatBudget(project.budgetAmount) }}
                </dd>
              </div>
              <div class="flex items-baseline gap-2">
                <dt class="shrink-0 text-[#707974]">ช่วงปีแผน:</dt>
                <dd class="min-w-0 font-medium leading-snug text-[#181C1B]">
                  {{ planRange(project) || 'ยังไม่ระบุช่วงปีแผน' }}
                </dd>
              </div>
              <div class="flex items-baseline gap-2">
                <dt class="shrink-0 text-[#707974]">หน่วยงานที่รับผิดชอบ:</dt>
                <dd class="min-w-0 font-medium leading-snug text-[#181C1B]">
                  {{ project.agencies?.length ? project.agencies.join(', ') : 'ยังไม่ระบุหน่วยงาน' }}
                </dd>
              </div>
            </dl>

            <div class="mt-4 flex justify-end border-t border-[#E5E7EB] pt-3">
              <RouterLink
                :to="{ name: 'public-project-detail', params: { projectId: project.id } }"
                class="inline-flex items-center gap-1 text-[14px] font-medium text-[#1D5C48] transition hover:text-[#174C3B] focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20 rounded"
              >
                ดูรายละเอียด
                <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </RouterLink>
            </div>
          </div>
        </article>
      </div>

      <nav
        v-if="!loading && !errorMessage && visibleProjects.length > 0"
        class="mt-8 flex items-center justify-center gap-1.5"
        aria-label="แบ่งหน้ารายการโครงการ"
      >
        <button
          type="button"
          class="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border text-[13px] transition focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20"
          :class="page <= 1 ? 'cursor-not-allowed border-[#E5E7EB] bg-[#F8FAFC] text-[#BFC9C3]' : 'border-[#BFC9C3] bg-white text-[#505F76] hover:border-[#1D5C48]/40 hover:text-[#1D5C48]'"
          :disabled="page <= 1"
          aria-label="หน้าก่อนหน้า"
          @click="page = Math.max(1, page - 1)"
        >
          &lt;
        </button>

        <template v-for="(item, index) in pageItems" :key="`${item}-${index}`">
          <span
            v-if="item === '...'"
            class="inline-flex h-8 min-w-8 items-center justify-center px-1 text-[13px] text-[#707974]"
            aria-hidden="true"
          >
            ...
          </span>
          <button
            v-else
            type="button"
            class="inline-flex h-8 min-w-8 items-center justify-center rounded-[6px] border px-2 text-[13px] font-medium transition focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20"
            :class="item === page ? 'border-[#1D5C48] bg-[#1D5C48] text-white' : 'border-[#BFC9C3] bg-white text-[#505F76] hover:border-[#1D5C48]/40 hover:text-[#1D5C48]'"
            :aria-current="item === page ? 'page' : undefined"
            @click="page = item"
          >
            {{ item }}
          </button>
        </template>

        <button
          type="button"
          class="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border text-[13px] transition focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20"
          :class="page >= totalPages ? 'cursor-not-allowed border-[#E5E7EB] bg-[#F8FAFC] text-[#BFC9C3]' : 'border-[#BFC9C3] bg-white text-[#505F76] hover:border-[#1D5C48]/40 hover:text-[#1D5C48]'"
          :disabled="page >= totalPages"
          aria-label="หน้าถัดไป"
          @click="page = Math.min(totalPages, page + 1)"
        >
          &gt;
        </button>
      </nav>
    </main>
  </div>
</template>
