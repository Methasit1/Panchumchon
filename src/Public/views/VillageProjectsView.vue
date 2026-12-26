<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import PublicNavbar from '@/Public/components/PublicNavbar.vue'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'
import { ALL_PLANS, planPeriodLabel } from '@/services/planPeriods'
import { formatNumber } from '@/shared/utils/format'
import { compareByRankingThenStatus } from '@/shared/utils/ranking'
import {
  UNAPPROVED_YEAR,
  getCachedProjects,
  getCachedVillage,
  getVillage,
  listProjectsByVillage,
} from '@/services/public'

const route = useRoute()
const router = useRouter()
const villageId = computed(() => String(route.params.villageId ?? ''))

function yearFromQuery() {
  const raw = route.query.year
  if (raw === undefined || raw === '') return ''
  const text = String(raw)
  if (text === UNAPPROVED_YEAR || text === 'none') return UNAPPROVED_YEAR
  const value = Number(text)
  return Number.isFinite(value) && value > 0 ? value : ''
}

// ปีที่โชว์ใน dropdown: ใช้ปีที่มีการอนุมัติจริงใน DB + ปีจาก URL เพื่อให้ลิงก์ที่แชร์ไว้ไม่พัง

const STATUS_STYLE = {
  [PROJECT_STATUS.PENDING_APPROVAL]: {
    chip: 'bg-[#FEF3C7] text-[#92400E]',
    dot: 'bg-[#F2B705]',
    top: 'bg-[#F2B705]',
    bar: 'bg-[#F2B705]',
  },
  [PROJECT_STATUS.BUDGET_APPROVED]: {
    chip: 'bg-[#EDE9FE] text-[#5B21B6]',
    dot: 'bg-[#8B5CF6]',
    top: 'bg-[#8B5CF6]',
    bar: 'bg-[#8B5CF6]',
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
  { id: PROJECT_STATUS.BUDGET_APPROVED, label: STATUS_LABEL[PROJECT_STATUS.BUDGET_APPROVED] },
  { id: PROJECT_STATUS.IN_PROGRESS, label: STATUS_LABEL[PROJECT_STATUS.IN_PROGRESS] },
  { id: PROJECT_STATUS.COMPLETED, label: STATUS_LABEL[PROJECT_STATUS.COMPLETED] },
  { id: PROJECT_STATUS.CANCELLED, label: STATUS_LABEL[PROJECT_STATUS.CANCELLED] },
]

function parseStatusQuery(raw) {
  const value = String(raw ?? '').trim()
  return FILTERS.some((item) => item.id === value) ? value : 'ALL'
}

const activeFilter = ref(parseStatusQuery(route.query.status))
const village = ref(null)
const projects = ref([])
const loading = ref(true)
const errorMessage = ref('')
const page = ref(1)
const PAGE_SIZE = 6

const selectedYear = ref(yearFromQuery())
const selectedPlan = ref(route.query.plan ? String(route.query.plan) : ALL_PLANS)
const searchQuery = ref(String(route.query.q ?? ''))

const activeYear = computed(() => {
  const value = selectedYear.value
  if (value === '' || value == null) return null
  if (value === UNAPPROVED_YEAR) return UNAPPROVED_YEAR
  return Number(value)
})

const selectedPlanRange = computed(() => {
  if (selectedPlan.value === ALL_PLANS) return null
  const [start, end] = String(selectedPlan.value).split('-').map((value) => Number(value))
  if (!Number.isFinite(start) || start <= 0) return null
  return { start, end: Number.isFinite(end) && end >= start ? end : start }
})

// เหมือนฝั่งเจ้าหน้าที่: เลือกช่วงปีแผนแล้ว → แสดงทุกปีในช่วงนั้น
// ถ้ายังไม่เลือกแผน ("ทุกแผน") → ไม่แสดงรายการปี
const yearOptions = computed(() => {
  const range = selectedPlanRange.value
  if (!range) return []

  const list = []
  for (let value = range.end; value >= range.start; value -= 1) list.push(value)
  return list
})

const villageName = computed(() => village.value?.name || 'หมู่บ้าน')

const planOptions = computed(() => {
  const map = new Map()
  for (const project of projects.value) {
    const start = Number(project.planYear) || 0
    if (!start) continue
    const end = Number(project.planEndYear) || start
    const id = `${start}-${end}`
    if (!map.has(id)) {
      map.set(id, {
        id,
        startYear: start,
        endYear: end,
        label: planPeriodLabel({ startYear: start, endYear: end }),
      })
    }
  }
  // ให้ช่วงปีแผนที่กำลังเลือกอยู่ในลิสต์เสมอ (แม้ปีที่กรองอยู่จะไม่มีโครงการ)
  if (selectedPlan.value !== ALL_PLANS && !map.has(selectedPlan.value)) {
    const range = selectedPlanRange.value
    if (range) {
      map.set(selectedPlan.value, {
        id: selectedPlan.value,
        startYear: range.start,
        endYear: range.end,
        label: planPeriodLabel({ startYear: range.start, endYear: range.end }),
      })
    }
  }

  return [...map.values()].sort((a, b) => b.startYear - a.startYear || b.endYear - a.endYear)
})

const planFilteredProjects = computed(() => {
  if (selectedPlan.value === ALL_PLANS) return projects.value
  const [start, end] = String(selectedPlan.value).split('-').map((value) => Number(value))
  if (!Number.isFinite(start)) return projects.value
  const planEnd = Number.isFinite(end) ? end : start
  return projects.value.filter((project) => {
    const projectStart = Number(project.planYear) || 0
    if (!projectStart) return false
    const projectEnd = Number(project.planEndYear) || projectStart
    return projectStart <= planEnd && projectEnd >= start
  })
})

const searchedProjects = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return planFilteredProjects.value
  return planFilteredProjects.value.filter((project) =>
    String(project.name ?? '').toLowerCase().includes(query),
  )
})

const visibleProjects = computed(() => {
  if (activeFilter.value === 'ALL') return searchedProjects.value
  return searchedProjects.value.filter((project) => project.status === activeFilter.value)
})

// การ์ดสถิติ: ตัวเลขเปลี่ยนตามตัวกรอง (ตัดยกเลิก; ถ้าเลือก "ยกเลิก" นับเฉพาะยกเลิก)
const summary = computed(() => {
  const list = visibleProjects.value
  const budgetTotal = list.reduce((sum, project) => {
    if (project.status === PROJECT_STATUS.CANCELLED) return sum
    return sum + (Number(project.budgetAmount) || 0)
  }, 0)
  const cancelledCount = list.filter((project) => project.status === PROJECT_STATUS.CANCELLED).length
  const nonCancelled = list.length - cancelledCount
  const count = activeFilter.value === PROJECT_STATUS.CANCELLED ? cancelledCount : nonCancelled

  const statusCount = (status) => list.filter((project) => project.status === status).length
  const statusItems = [
    { status: PROJECT_STATUS.PENDING_APPROVAL, label: STATUS_LABEL[PROJECT_STATUS.PENDING_APPROVAL] },
    { status: PROJECT_STATUS.BUDGET_APPROVED, label: STATUS_LABEL[PROJECT_STATUS.BUDGET_APPROVED] },
    { status: PROJECT_STATUS.IN_PROGRESS, label: STATUS_LABEL[PROJECT_STATUS.IN_PROGRESS] },
    { status: PROJECT_STATUS.COMPLETED, label: STATUS_LABEL[PROJECT_STATUS.COMPLETED] },
  ].map((item) => ({ ...item, dot: statusStyle(item.status).dot, count: statusCount(item.status) }))

  statusItems.push({
    status: PROJECT_STATUS.CANCELLED,
    label: STATUS_LABEL[PROJECT_STATUS.CANCELLED],
    dot: statusStyle(PROJECT_STATUS.CANCELLED).dot,
    count: cancelledCount,
  })

  return { budgetTotal, count, statusItems }
})

// เรียงการ์ด: โครงการที่มี Ranking ขึ้นก่อน (หมู่ 1 ครบก่อน → หมู่ 2)
// โครงการที่ไม่มี Ranking ไปท้ายสุด แล้วเรียงตามสถานะ
const orderedProjects = computed(() =>
  [...visibleProjects.value].sort(compareByRankingThenStatus),
)

const totalPages = computed(() => Math.max(1, Math.ceil(orderedProjects.value.length / PAGE_SIZE)))

const pagedProjects = computed(() => {
  const safePage = Math.min(Math.max(1, page.value), totalPages.value)
  const start = (safePage - 1) * PAGE_SIZE
  return orderedProjects.value.slice(start, start + PAGE_SIZE)
})

const pageItems = computed(() => {
  const total = totalPages.value
  const current = Math.min(Math.max(1, page.value), total)
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  const items = []
  const add = (value) => {
    if (items[items.length - 1] !== value) items.push(value)
  }

  add(1)
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) add('...')
  for (let i = start; i <= end; i += 1) add(i)
  if (end < total - 1) add('...')
  add(total)
  return items
})

function statusStyle(status) {
  return STATUS_STYLE[status] ?? STATUS_STYLE[PROJECT_STATUS.PENDING_APPROVAL]
}

function statusLabel(status) {
  return STATUS_LABEL[status] || 'ไม่ระบุสถานะ'
}

function formatBudget(value) {
  if (value == null || value === '') return 'รอจัดสรรงบประมาณ'
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return 'รอจัดสรรงบประมาณ'
  return `${num.toLocaleString('th-TH', { maximumFractionDigits: 2 })} บาท`
}

// ใช้ในการ์ดสถิติ: ไม่มีข้อมูลแสดง '-' แบบหน้าหมู่บ้าน
function formatSummaryBudget(value) {
  const amount = Number(value) || 0
  if (amount <= 0) return '-'
  return `${formatNumber(amount)} บาท`
}

function planRange(project) {
  const start = project?.planYear
  if (start == null) return ''
  const end = project?.planEndYear ?? start
  return start === end ? String(start) : `${start}–${end}`
}

function isValidYearSelection(value) {
  if (value === '' || value == null) return true
  if (value === UNAPPROVED_YEAR) return true
  return yearOptions.value.includes(Number(value))
}

function sanitizeYearSelection() {
  // กันเคส URL ใส่ปีที่ไม่มีจริง/อยู่นอกช่วงแผน; แต่ “ยังไม่ได้รับอนุมัติ” ต้องรอดแม้ query ปีพัง
  if (!isValidYearSelection(selectedYear.value)) selectedYear.value = ''
}

const currentFiltersQuery = computed(() => {
  const query = {}
  if (searchQuery.value.trim()) query.q = searchQuery.value.trim()
  if (selectedPlan.value !== ALL_PLANS) query.plan = selectedPlan.value
  if (selectedYear.value !== '') {
    query.year = selectedYear.value === UNAPPROVED_YEAR ? 'none' : String(selectedYear.value)
  }
  if (activeFilter.value !== 'ALL') query.status = activeFilter.value
  return query
})

const backLink = computed(() => ({ name: 'public-villages', query: currentFiltersQuery.value }))

const hasActiveFilters = computed(
  () =>
    !!searchQuery.value.trim() ||
    selectedPlan.value !== ALL_PLANS ||
    selectedYear.value !== '' ||
    activeFilter.value !== 'ALL',
)

function resetFilters() {
  searchQuery.value = ''
  selectedPlan.value = ALL_PLANS
  selectedYear.value = ''
  activeFilter.value = 'ALL'
}

function syncFiltersQuery() {
  const next = currentFiltersQuery.value
  const same = ['q', 'plan', 'year', 'status'].every(
    (key) => String(route.query[key] ?? '') === String(next[key] ?? ''),
  )
  if (!same) router.replace({ query: next })
}

async function loadData({ force = false } = {}) {
  const id = villageId.value
  if (!id) {
    village.value = null
    projects.value = []
    loading.value = false
    return
  }

  const cachedVillage = getCachedVillage(id)
  const cachedProjects = getCachedProjects(id, activeYear.value)
  if (cachedVillage) village.value = cachedVillage
  if (cachedProjects) projects.value = cachedProjects

  const hasData = Boolean(village.value) || projects.value.length > 0
  if (!hasData) loading.value = true
  errorMessage.value = ''

  try {
    const [villageResult, projectsResult] = await Promise.allSettled([
      getVillage(id, { force }),
      listProjectsByVillage(id, { force, year: activeYear.value }),
    ])

    if (villageResult.status === 'fulfilled') {
      village.value = villageResult.value
    }

    if (projectsResult.status === 'fulfilled') {
      projects.value = projectsResult.value
    } else {
      throw projectsResult.reason
    }

    if (villageResult.status === 'rejected' && !village.value) {
      // Village name is helpful but not required to show projects.
      console.warn('Failed to load village', villageResult.reason)
    }
  } catch (error) {
    errorMessage.value = error?.message || 'ไม่สามารถโหลดรายการโครงการได้'
    if (!hasData) projects.value = []
  } finally {
    loading.value = false
    // กัน URL ที่ใส่ช่วงปีแผนไม่มีจริง
    if (
      selectedPlan.value !== ALL_PLANS &&
      !planOptions.value.some((plan) => plan.id === selectedPlan.value)
    ) {
      selectedPlan.value = ALL_PLANS
    }
  }
}

watch(villageId, () => {
  activeFilter.value = 'ALL'
  selectedPlan.value = ALL_PLANS
  searchQuery.value = ''
  page.value = 1
  village.value = getCachedVillage(villageId.value)
  projects.value = getCachedProjects(villageId.value, activeYear.value) ?? []
  loadData()
})

watch(selectedYear, () => {
  page.value = 1
  syncFiltersQuery()
  projects.value = getCachedProjects(villageId.value, activeYear.value) ?? []
  loadData()
})

watch(selectedPlan, () => {
  page.value = 1
  // เปลี่ยนช่วงปีแผน → ปีงบประมาณที่เลือกต้องอยู่ในช่วงใหม่
  if (
    selectedYear.value !== '' &&
    selectedYear.value !== UNAPPROVED_YEAR &&
    !yearOptions.value.includes(Number(selectedYear.value))
  ) {
    selectedYear.value = ''
  }
  syncFiltersQuery()
})

watch(searchQuery, () => {
  page.value = 1
  syncFiltersQuery()
})

watch(activeFilter, () => {
  page.value = 1
  syncFiltersQuery()
})

watch(totalPages, (total) => {
  if (page.value > total) page.value = total
})

onMounted(() => {
  sanitizeYearSelection()
  loadData()
})
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAFC] text-[#181C1B]">
    <!-- <PublicNavbar /> -->

    <main class="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <RouterLink
        :to="backLink"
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

      <div class="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div class="min-w-0">
          <h1 class="mt-1 truncate text-[24px] font-semibold leading-tight text-[#181C1B] sm:text-[30px]">
            {{ villageName }}
          </h1>
          <p class="mt-2 max-w-2xl text-[14px] leading-6 text-[#64748B] sm:text-[15px]">
            รายการโครงการและความคืบหน้าการดำเนินงานของหมู่บ้าน
          </p>
        </div>
      </div>

      <!-- แถบตัวกรอง -->
      <div class="mt-5 rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)] sm:p-5">
        <div class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-3">
            <span class="text-[12px] font-medium text-[#6B7280]">ตัวกรองโครงการ</span>
            <button
              v-if="hasActiveFilters"
              type="button"
              class="rounded text-[12px] font-medium text-[#1D5C48] transition hover:text-[#174C3B] hover:underline focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20"
              @click="resetFilters"
            >
              ล้างตัวกรอง
            </button>
          </div>

          <div class="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <label class="flex flex-col gap-1.5">
              <span class="text-[12px] font-medium text-[#5F6B68]">ค้นหาชื่อโครงการ</span>
              <div class="relative">
                <svg
                  class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A9692]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" stroke-linecap="round" />
                </svg>
                <input
                  v-model="searchQuery"
                  type="search"
                  placeholder="พิมพ์ชื่อโครงการ..."
                  class="h-[42px] w-full rounded-[10px] border border-[#D3DDDA] bg-[#FCFDFD] py-2 pl-9 pr-3 text-[13px] text-[#1F2937] outline-none transition placeholder:text-[#9AA5A1] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                />
              </div>
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="text-[12px] font-medium text-[#5F6B68]">ช่วงปีแผน</span>
              <select
                v-model="selectedPlan"
                class="h-[42px] w-full rounded-[10px] border border-[#D3DDDA] bg-[#FCFDFD] px-3 text-[13px] text-[#1F2937] outline-none transition focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              >
                <option :value="ALL_PLANS">ทุกแผน</option>
                <option v-for="plan in planOptions" :key="plan.id" :value="plan.id">
                  {{ plan.label }}
                </option>
              </select>
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="text-[12px] font-medium text-[#5F6B68]">ปีงบประมาณ</span>
              <select
                v-model="selectedYear"
                class="h-[42px] w-full rounded-[10px] border border-[#D3DDDA] bg-[#FCFDFD] px-3 text-[13px] text-[#1F2937] outline-none transition focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              >
                <option value="">ทุกปีงบประมาณ</option>
                <option :value="UNAPPROVED_YEAR">ยังไม่ได้รับอนุมัติงบประมาณ</option>
                <option v-for="year in yearOptions" :key="year" :value="year">{{ year }}</option>
              </select>
            </label>
          </div>

          <div class="flex flex-col gap-2">
            <span class="text-[12px] font-medium text-[#5F6B68]">สถานะโครงการ</span>
            <div class="-mx-1 overflow-x-auto px-1 pb-1">
              <div class="flex min-w-max gap-2">
                <button
                  v-for="filter in FILTERS"
                  :key="filter.id"
                  type="button"
                  class="inline-flex h-[34px] shrink-0 items-center rounded-full border px-3 text-[12px] font-medium transition"
                  :class="
                    activeFilter === filter.id
                      ? 'border-[#1D5C48] bg-[#1D5C48] text-white'
                      : 'border-[#D6E1DC] bg-white text-[#4B5B57] hover:border-[#BFD0C9] hover:bg-[#F7FAF9]'
                  "
                  @click="activeFilter = filter.id"
                >
                  {{ filter.label }}
                </button>
              </div>
            </div>
          </div>

          <div class="flex items-center justify-between gap-3 sm:hidden">
            <p class="text-[12px] text-[#6B7280]">พบ {{ formatNumber(visibleProjects.length) }} โครงการ</p>
          </div>
        </div>
      </div>

      <!-- สถิติภาพรวม -->
      <div class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div class="rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)]">
          <p class="text-[12px] font-medium text-[#6B7280]">งบประมาณรวม (บาท)</p>
          <p class="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] text-[#111827]">
            {{ formatSummaryBudget(summary.budgetTotal) }}
          </p>
          <p class="mt-2 text-[12px] text-[#6B7280]">คำนวณเฉพาะโครงการที่ไม่ถูกยกเลิก</p>
        </div>

        <div class="rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)]">
          <p class="text-[12px] font-medium text-[#6B7280]">จำนวนโครงการทั้งหมด</p>
          <p class="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] text-[#111827]">
            {{ formatNumber(summary.count) }}
            <span class="ml-1 text-[14px] font-medium text-[#6B7280]">โครงการ</span>
          </p>
          <p class="mt-2 text-[12px] text-[#6B7280]">
            {{ activeFilter === PROJECT_STATUS.CANCELLED ? 'แสดงตามตัวกรองที่เลือก' : 'ไม่นับโครงการที่ยกเลิก' }}
          </p>
        </div>

        <div class="rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)]">
          <p class="text-[12px] font-medium text-[#6B7280]">สัดส่วนความคืบหน้า</p>
          <div class="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            <div
              v-for="item in summary.statusItems"
              :key="item.status"
              class="inline-flex items-center gap-2 text-[13px] text-[#374151]"
            >
              <span class="h-2.5 w-2.5 rounded-full" :class="item.dot"></span>
              <span class="text-[#6B7280]">{{ item.label }}</span>
              <span class="font-semibold text-[#111827]">{{ formatNumber(item.count) }}</span>
            </div>
          </div>
          <p class="mt-3 text-[12px] text-[#6B7280]">อัปเดตตามตัวกรองที่เลือก</p>
        </div>
      </div>

      <div class="mt-6 flex items-center justify-between gap-3">
        <div>
          <h2 class="text-[18px] font-semibold text-[#111827]">รายการโครงการ</h2>
          <p class="mt-0.5 text-[12px] text-[#6B7280]">แสดงข้อมูลตามตัวกรองด้านบน</p>
        </div>
        <div class="flex items-center gap-3">
          <p class="text-[12px] text-[#6B7280]">
            <span v-if="loading">กำลังโหลดโครงการ...</span>
            <span v-else>พบ {{ formatNumber(visibleProjects.length) }} โครงการ</span>
          </p>
          <button
            v-if="!loading"
            type="button"
            class="rounded-[8px] border border-[#D8E2DD] px-3 py-1.5 text-[12px] font-medium text-[#4B5563] hover:bg-[#F8FAFC]"
            @click="loadData({ force: true })"
          >
            รีเฟรช
          </button>
        </div>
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
        <span v-if="projects.length === 0 && activeYear === UNAPPROVED_YEAR">ไม่พบโครงการที่ยังไม่ได้รับอนุมัติงบประมาณ</span>
        <span v-else-if="projects.length === 0 && activeYear">ไม่พบโครงการในปีที่เลือก</span>
        <span v-else-if="projects.length === 0">ยังไม่มีโครงการในหมู่บ้านนี้</span>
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
                <span
                  v-if="project.ranking != null"
                  class="mb-1 inline-flex items-center rounded-full bg-[#EAF2EE] px-2 py-[3px] text-[11px] font-medium leading-none text-[#1D5C48]"
                >
                  ลำดับที่ {{ project.ranking }}
                </span>
                <h2 class="text-[16px] font-semibold leading-snug text-[#181C1B]">
                  {{ project.name }}
                </h2>
                
                <p class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-snug text-[#505F76]">
                  <span>
                    <!-- <span class="text-[#707974]">ประเภทโครงสร้าง: </span> -->
                    <span class="font-medium text-[#181C1B]">{{ project.infraType || '-' }}</span>
                  </span>
                  <span class="text-[#BFC9C3]" aria-hidden="true">•</span>
                  <span>
                    <!-- <span class="text-[#707974]">ประเภทยุทธศาสตร์: </span> -->
                    <span class="font-medium text-[#181C1B]">{{ project.strategyName || '-' }}</span>
                  </span>
                </p>

                <div class="mt-1.5">
                  <span
                  class=" mt-1 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium leading-none"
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
              <!-- <span
                class="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium leading-none"
                :class="statusStyle(project.status).chip"
              >
                <span
                  class="h-1.5 w-1.5 shrink-0 rounded-full"
                  :class="statusStyle(project.status).dot"
                  aria-hidden="true"
                />
                {{ statusLabel(project.status) }}
              </span> -->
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
            :aria-label="`หน้า ${item}`"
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
