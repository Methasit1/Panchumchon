<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  getCachedAllProjects,
  getCachedVillages,
  listAllProjects,
  listVillages,
  UNAPPROVED_YEAR,
} from '@/services/public'
import { formatNumber } from '@/shared/utils/format'
import { compareVillageOrder } from '@/shared/utils/village'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'
import { ALL_PLANS, planPeriodLabel } from '@/services/planPeriods'

const STATUS_META = {
  [PROJECT_STATUS.PENDING_APPROVAL]: { label: STATUS_LABEL[PROJECT_STATUS.PENDING_APPROVAL], dot: 'bg-[#F59E0B]' },
  [PROJECT_STATUS.BUDGET_APPROVED]: { label: STATUS_LABEL[PROJECT_STATUS.BUDGET_APPROVED], dot: 'bg-[#8B5CF6]' },
  [PROJECT_STATUS.IN_PROGRESS]: { label: STATUS_LABEL[PROJECT_STATUS.IN_PROGRESS], dot: 'bg-[#3B82F6]' },
  [PROJECT_STATUS.COMPLETED]: { label: STATUS_LABEL[PROJECT_STATUS.COMPLETED], dot: 'bg-[#22A06A]' },
  [PROJECT_STATUS.CANCELLED]: { label: STATUS_LABEL[PROJECT_STATUS.CANCELLED], dot: 'bg-[#9CA3AF]' },
}

const STATUS_ORDER = [
  PROJECT_STATUS.PENDING_APPROVAL,
  PROJECT_STATUS.BUDGET_APPROVED,
  PROJECT_STATUS.IN_PROGRESS,
  PROJECT_STATUS.COMPLETED,
  PROJECT_STATUS.CANCELLED,
]

const STATUS_PILLS = [
  { value: 'ALL', label: 'ทั้งหมด' },
  { value: PROJECT_STATUS.PENDING_APPROVAL, label: STATUS_LABEL[PROJECT_STATUS.PENDING_APPROVAL] },
  { value: PROJECT_STATUS.BUDGET_APPROVED, label: STATUS_LABEL[PROJECT_STATUS.BUDGET_APPROVED] },
  { value: PROJECT_STATUS.IN_PROGRESS, label: STATUS_LABEL[PROJECT_STATUS.IN_PROGRESS] },
  { value: PROJECT_STATUS.COMPLETED, label: STATUS_LABEL[PROJECT_STATUS.COMPLETED] },
  { value: PROJECT_STATUS.CANCELLED, label: STATUS_LABEL[PROJECT_STATUS.CANCELLED] },
]

const route = useRoute()
const router = useRouter()

const cachedVillages = getCachedVillages()
const cachedProjects = getCachedAllProjects()
const villages = ref(cachedVillages ?? [])
const projects = ref(cachedProjects ?? [])
const loading = ref(!villages.value.length && !projects.value.length)
const errorMessage = ref('')

const searchQuery = ref(String(route.query.q ?? ''))
const selectedPlan = ref(route.query.plan ? String(route.query.plan) : ALL_PLANS)
const selectedYear = ref(parseYearQuery(route.query.year))
const selectedStatus = ref(parseStatusQuery(route.query.status))

function parseYearQuery(raw) {
  if (raw === undefined || raw === '' || raw === null) return ''
  const text = String(raw)
  if (text === UNAPPROVED_YEAR || text === 'none') return UNAPPROVED_YEAR
  const value = Number(text)
  return Number.isFinite(value) && value > 0 ? value : ''
}

function parseStatusQuery(raw) {
  const value = String(raw ?? '').trim()
  return STATUS_PILLS.some((item) => item.value === value) ? value : 'ALL'
}

const currentFilterQuery = computed(() => {
  const query = {}
  if (searchQuery.value.trim()) query.q = searchQuery.value.trim()
  if (selectedPlan.value !== ALL_PLANS) query.plan = selectedPlan.value
  if (selectedYear.value !== '') {
    query.year = selectedYear.value === UNAPPROVED_YEAR ? 'none' : String(selectedYear.value)
  }
  if (selectedStatus.value !== 'ALL') query.status = selectedStatus.value
  return query
})

function syncQuery() {
  const next = currentFilterQuery.value
  const same = ['q', 'plan', 'year', 'status'].every(
    (key) => String(route.query[key] ?? '') === String(next[key] ?? ''),
  )
  if (!same) router.replace({ query: next })
}

const hasActiveFilters = computed(
  () =>
    !!searchQuery.value.trim() ||
    selectedPlan.value !== ALL_PLANS ||
    selectedYear.value !== '' ||
    selectedStatus.value !== 'ALL',
)

function resetFilters() {
  searchQuery.value = ''
  selectedPlan.value = ALL_PLANS
  selectedYear.value = ''
  selectedStatus.value = 'ALL'
}

watch(selectedPlan, () => {
  // เปลี่ยนช่วงปีแผน → ปีงบประมาณที่เลือกต้องอยู่ในช่วงใหม่
  if (
    selectedYear.value !== '' &&
    selectedYear.value !== UNAPPROVED_YEAR &&
    !budgetYearOptions.value.includes(Number(selectedYear.value))
  ) {
    selectedYear.value = ''
  }
})

watch([searchQuery, selectedPlan, selectedYear, selectedStatus], syncQuery)

const visibleProjects = computed(() =>
  (projects.value || []).filter((project) => String(project?.status ?? '') !== 'DRAFT'),
)

const planOptions = computed(() => {
  const map = new Map()
  for (const project of visibleProjects.value) {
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
  // ให้ช่วงปีแผนที่กำลังเลือกอยู่ในลิสต์เสมอ (แม้ไม่มีโครงการตรงช่วง)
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

const selectedPlanRange = computed(() => {
  if (selectedPlan.value === ALL_PLANS) return null
  const [start, end] = String(selectedPlan.value).split('-').map((value) => Number(value))
  if (!Number.isFinite(start) || start <= 0) return null
  return { start, end: Number.isFinite(end) && end >= start ? end : start }
})

// เหมือนฝั่งเจ้าหน้าที่: เลือกช่วงปีแผนแล้ว → แสดงทุกปีในช่วงนั้น
// ถ้ายังไม่เลือกแผน ("ทุกแผน") → ไม่แสดงรายการปี
const budgetYearOptions = computed(() => {
  const range = selectedPlanRange.value
  if (!range) return []

  const list = []
  for (let value = range.end; value >= range.start; value -= 1) list.push(value)
  return list
})

function projectInPlan(project) {
  if (selectedPlan.value === ALL_PLANS) return true
  const [start, end] = String(selectedPlan.value).split('-').map((value) => Number(value))
  const projectStart = Number(project.planYear) || 0
  const projectEnd = Number(project.planEndYear) || projectStart
  if (!projectStart || !Number.isFinite(start)) return false
  const planEnd = Number.isFinite(end) ? end : start
  return projectStart <= planEnd && projectEnd >= start
}

function projectInYear(project) {
  if (selectedYear.value === '') return true
  const years = Array.isArray(project.budgetYears) ? project.budgetYears : []
  if (selectedYear.value === UNAPPROVED_YEAR) return years.length === 0
  return years.includes(Number(selectedYear.value))
}

function projectMatchesSearch(project) {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return true
  return String(project.name ?? '').toLowerCase().includes(query)
}

const baseFilteredProjects = computed(() =>
  visibleProjects.value.filter(
    (project) => projectInPlan(project) && projectInYear(project) && projectMatchesSearch(project),
  ),
)

const filteredProjects = computed(() =>
  baseFilteredProjects.value.filter(
    (project) => selectedStatus.value === 'ALL' || project.status === selectedStatus.value,
  ),
)

const totalBudget = computed(() =>
  filteredProjects.value.reduce((sum, project) => {
    if (project.status === PROJECT_STATUS.CANCELLED) return sum
    return sum + (Number(project.budgetAmount) || 0)
  }, 0),
)

const nonCancelledCount = computed(
  () => filteredProjects.value.filter((project) => project.status !== PROJECT_STATUS.CANCELLED).length,
)

// A2: เมื่อเลือก pill "ยกเลิก" ให้ตัวเลขสะท้อนผลกรองจริง
const displayCount = computed(() =>
  selectedStatus.value === PROJECT_STATUS.CANCELLED ? filteredProjects.value.length : nonCancelledCount.value,
)

const statusCounts = computed(() => {
  const counts = {
    [PROJECT_STATUS.PENDING_APPROVAL]: 0,
    [PROJECT_STATUS.BUDGET_APPROVED]: 0,
    [PROJECT_STATUS.IN_PROGRESS]: 0,
    [PROJECT_STATUS.COMPLETED]: 0,
    [PROJECT_STATUS.CANCELLED]: 0,
  }
  for (const project of filteredProjects.value) {
    if (counts[project.status] !== undefined) counts[project.status] += 1
  }
  return counts
})

const overviewStatusItems = computed(() => {
  const items = [
    { status: PROJECT_STATUS.PENDING_APPROVAL },
    { status: PROJECT_STATUS.BUDGET_APPROVED },
    { status: PROJECT_STATUS.IN_PROGRESS },
    { status: PROJECT_STATUS.COMPLETED },
    { status: PROJECT_STATUS.CANCELLED },
  ]
  return items.map((item) => ({
    status: item.status,
    label: STATUS_META[item.status].label,
    dot: STATUS_META[item.status].dot,
    count: statusCounts.value[item.status] || 0,
  }))
})

function formatBudget(value) {
  const amount = Number(value) || 0
  if (amount <= 0) return '-'
  return `${formatNumber(amount)} บาท`
}

function villageTitle(village) {
  const no = village?.no ?? village?.mooNo ?? '-'
  const rawName = String(village?.rawName || '').trim()
  const subdistrict = String(village?.subdistrict || '').trim()
  const sub = subdistrict ? ` ต.${subdistrict}` : ''
  if (rawName) return `หมู่ที่ ${no} ${rawName}${sub}`
  return String(village?.name || '').trim() || `หมู่ที่ ${no}${sub}`
}

function statusItemsFor(list) {
  const counts = {
    [PROJECT_STATUS.PENDING_APPROVAL]: 0,
    [PROJECT_STATUS.BUDGET_APPROVED]: 0,
    [PROJECT_STATUS.IN_PROGRESS]: 0,
    [PROJECT_STATUS.COMPLETED]: 0,
    [PROJECT_STATUS.CANCELLED]: 0,
  }
  for (const project of list) {
    if (counts[project.status] !== undefined) counts[project.status] += 1
  }
  return STATUS_ORDER.map((status) => ({
    status,
    label: STATUS_META[status].label,
    dot: STATUS_META[status].dot,
    count: counts[status],
  }))
}

function villageStats(villageId) {
  const list = filteredProjects.value.filter((project) => String(project.villageId) === String(villageId))
  const budgetTotal = list.reduce((sum, project) => {
    if (project.status === PROJECT_STATUS.CANCELLED) return sum
    return sum + (Number(project.budgetAmount) || 0)
  }, 0)
  const count =
    selectedStatus.value === PROJECT_STATUS.CANCELLED
      ? list.length
      : list.filter((project) => project.status !== PROJECT_STATUS.CANCELLED).length
  return { list, count, budgetTotal, statusItems: statusItemsFor(list) }
}

const villageCards = computed(() =>
  [...(villages.value || [])]
    .map((village) => ({ village, stats: villageStats(village.id) }))
    .sort(
      (a, b) =>
        compareVillageOrder(
          {
            subdistrict: a.village.subdistrict,
            mooNo: a.village.no ?? a.village.mooNo,
            name: a.village.rawName || a.village.name,
          },
          {
            subdistrict: b.village.subdistrict,
            mooNo: b.village.no ?? b.village.mooNo,
            name: b.village.rawName || b.village.name,
          },
        ),
    ),
)

const allVillageCard = computed(() => ({
  count: displayCount.value,
  budgetTotal: totalBudget.value,
  statusItems: statusItemsFor(filteredProjects.value),
}))

const allProjectsLink = computed(() => ({
  name: 'public-all-projects',
  query: currentFilterQuery.value,
}))

const villageProjectsLink = (villageId) => ({
  name: 'public-projects',
  params: { villageId },
  query: currentFilterQuery.value,
})

async function loadData({ force = false } = {}) {
  const hasData = villages.value.length > 0 || projects.value.length > 0
  if (!hasData) loading.value = true
  errorMessage.value = ''
  try {
    const [villageRows, projectRows] = await Promise.all([
      listVillages({ force }),
      listAllProjects({ force }),
    ])
    villages.value = villageRows || []
    projects.value = projectRows || []
  } catch (error) {
    errorMessage.value = error?.message || 'ไม่สามารถโหลดข้อมูลได้'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  // กันเคส URL ใส่ปีที่ไม่มีจริง/อยู่นอกช่วงแผน
  if (
    selectedYear.value !== '' &&
    selectedYear.value !== UNAPPROVED_YEAR &&
    !budgetYearOptions.value.includes(Number(selectedYear.value))
  ) {
    selectedYear.value = ''
  }
  loadData()
})
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAFC] text-[#181C1B]">
    <main class="mx-auto w-full max-w-6xl px-4 py-6 pb-10 sm:px-6 sm:pt-10 lg:px-8">
      <section aria-labelledby="village-heading">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p class="text-[12px] font-semibold tracking-[0.08em] text-[#1D5C48]">โครงการแผนชุมชน</p>
            <h1 id="village-heading" class="mt-1 text-[24px] font-semibold leading-tight text-[#181C1B] sm:text-[30px]">
              ภาพรวมโครงการแผนชุมชน
            </h1>
            <p class="mt-2 max-w-2xl text-[14px] leading-6 text-[#64748B] sm:text-[15px]">
              เลือกหมู่บ้านเพื่อดูรายการโครงการและความคืบหน้าการดำเนินงาน
            </p>
          </div>

          <RouterLink
            to="/public/statistics"
            class="inline-flex h-[40px] w-full shrink-0 items-center justify-center gap-1.5 self-start rounded-[10px] border border-[#1D5C48]/30 bg-white px-4 text-[13px] font-medium text-[#1D5C48] transition hover:bg-[#F1F4F2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:w-auto"
          >
            <svg
              viewBox="0 0 24 24"
              class="h-4 w-4 shrink-0"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path d="M5 20v-6M11 20V6M17 20v-9M3 20h18" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span>ดูสถิติภาพรวม</span>
          </RouterLink>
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
                  <option v-for="year in budgetYearOptions" :key="year" :value="year">{{ year }}</option>
                </select>
              </label>
            </div>

            <div class="flex flex-col gap-2">
              <span class="text-[12px] font-medium text-[#5F6B68]">สถานะโครงการ</span>
              <div class="-mx-1 overflow-x-auto px-1 pb-1">
                <div class="flex min-w-max gap-2">
                  <button
                    v-for="option in STATUS_PILLS"
                    :key="option.value"
                    type="button"
                    class="inline-flex h-[34px] shrink-0 items-center rounded-full border px-3 text-[12px] font-medium transition"
                    :class="
                      selectedStatus === option.value
                        ? 'border-[#1D5C48] bg-[#1D5C48] text-white'
                        : 'border-[#D6E1DC] bg-white text-[#4B5B57] hover:border-[#BFD0C9] hover:bg-[#F7FAF9]'
                    "
                    @click="selectedStatus = option.value"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </div>
            </div>

            <div class="flex items-center justify-between gap-3 sm:hidden">
              <p class="text-[12px] text-[#6B7280]">พบ {{ formatNumber(filteredProjects.length) }} โครงการ</p>
            </div>
          </div>
        </div>

        <!-- สถิติภาพรวม -->
        <div class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div class="rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)]">
            <p class="text-[12px] font-medium text-[#6B7280]">งบประมาณรวม (บาท)</p>
            <p class="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] text-[#111827]">
              {{ formatBudget(totalBudget) }}
            </p>
            <p class="mt-2 text-[12px] text-[#6B7280]">คำนวณเฉพาะโครงการที่ไม่ถูกยกเลิก</p>
          </div>

          <div class="rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)]">
            <p class="text-[12px] font-medium text-[#6B7280]">จำนวนโครงการทั้งหมด</p>
            <p class="mt-2 text-[28px] font-semibold leading-none tracking-[-0.02em] text-[#111827]">
              {{ formatNumber(displayCount) }}
              <span class="ml-1 text-[14px] font-medium text-[#6B7280]">โครงการ</span>
            </p>
            <p class="mt-2 text-[12px] text-[#6B7280]">
              {{ selectedStatus === 'CANCELLED' ? 'แสดงตามตัวกรองที่เลือก' : 'ไม่นับโครงการที่ยกเลิก' }}
            </p>
          </div>

          <div class="rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)]">
            <p class="text-[12px] font-medium text-[#6B7280]">สัดส่วนความคืบหน้า</p>
            <div class="mt-3 flex flex-wrap gap-x-4 gap-y-2">
              <div
                v-for="item in overviewStatusItems"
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

        <div class="mt-6 flex items-center justify-between gap-3">
          <div>
            <h2 class="text-[18px] font-semibold text-[#111827]">เลือกดูรายหมู่บ้าน</h2>
            <p class="mt-0.5 text-[12px] text-[#6B7280]">แสดงข้อมูลตามตัวกรองด้านบน</p>
          </div>
          <p class="hidden text-[12px] text-[#6B7280] sm:block">พบ {{ formatNumber(filteredProjects.length) }} โครงการ</p>
        </div>

        <div v-if="loading" class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2" aria-hidden="true">
          <div
            v-for="n in 6"
            :key="n"
            class="h-[220px] animate-pulse rounded-[14px] border border-[#BFC9C3]/70 bg-white"
          />
        </div>

        <p
          v-else-if="villages.length === 0"
          class="mt-4 rounded-[12px] border border-slate-200 bg-white px-4 py-8 text-center text-[14px] text-[#64748B]"
        >
          ไม่พบข้อมูลหมู่บ้าน
        </p>

        <div v-else class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <!-- ทุกหมู่บ้าน -->
          <RouterLink
            :to="allProjectsLink"
            class="group flex h-full flex-col rounded-[14px] border border-[#BFC9C3]/70 bg-white p-4 transition hover:border-[#1D5C48]/40 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:p-5"
          >
            <div class="flex items-start justify-between gap-3">
              <h3 class="min-w-0 text-[18px] font-semibold leading-snug text-[#181C1B]">ทุกหมู่บ้าน</h3>
              <div class="shrink-0 text-right">
                <span class="whitespace-nowrap text-[24px] font-semibold leading-none tracking-tight text-[#181C1B]">
                  {{ formatNumber(allVillageCard.count) }}
                </span>
                <span class="ml-1 text-[13px] text-[#64748B]">โครงการ</span>
              </div>
            </div>

            <div class="mt-4 flex-1 border-t border-slate-200 pt-3">
              <div class="flex items-baseline justify-between gap-3 text-[14px]">
                <span class="text-[#64748B]">งบประมาณรวม:</span>
                <span class="font-semibold text-[#181C1B]">{{ formatBudget(allVillageCard.budgetTotal) }}</span>
              </div>

              <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[#475569]">
                <template v-if="allVillageCard.statusItems.some((item) => item.count > 0)">
                  <span
                    v-for="item in allVillageCard.statusItems"
                    :key="item.status"
                    class="inline-flex items-center gap-1.5"
                  >
                    <span class="h-2.5 w-2.5 rounded-full" :class="item.dot"></span>
                    <span>{{ item.label }}</span>
                    <span class="font-medium text-[#111827]">{{ formatNumber(item.count) }}</span>
                  </span>
                </template>
                <span v-else class="italic text-[#707974]">ยังไม่มีโครงการในแผน/ปีที่เลือก</span>
              </div>
            </div>

            <div
              class="mt-5 flex items-center justify-end border-t border-slate-200 pt-3 text-[14px] font-medium text-[#1D5C48]"
            >
              <span class="inline-flex items-center gap-1 group-hover:text-[#174C3B]">
                ดูโครงการ
                <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
            </div>
          </RouterLink>

          <!-- รายหมู่บ้าน -->
          <RouterLink
            v-for="entry in villageCards"
            :key="entry.village.id"
            :to="villageProjectsLink(entry.village.id)"
            class="group flex h-full flex-col rounded-[14px] border border-[#BFC9C3]/70 bg-white p-4 transition hover:border-[#1D5C48]/40 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:p-5"
          >
            <div class="flex items-start justify-between gap-3">
              <h3 class="min-w-0 text-[17px] font-semibold leading-snug text-[#181C1B]">
                {{ villageTitle(entry.village) }}
              </h3>
              <div class="shrink-0 text-right">
                <span class="whitespace-nowrap text-[20px] font-semibold leading-none tracking-tight text-[#181C1B]">
                  {{ formatNumber(entry.stats.count) }}
                </span>
                <span class="ml-1 text-[13px] text-[#64748B]">โครงการ</span>
              </div>
            </div>

            <div class="mt-4 flex-1 border-t border-slate-200 pt-3">
              <div class="flex items-baseline justify-between gap-3 text-[14px]">
                <span class="text-[#64748B]">งบประมาณรวม:</span>
                <span class="font-semibold text-[#181C1B]">{{ formatBudget(entry.stats.budgetTotal) }}</span>
              </div>

              <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[#475569]">
                <template v-if="entry.stats.statusItems.some((item) => item.count > 0)">
                  <span v-for="item in entry.stats.statusItems" :key="item.status" class="inline-flex items-center gap-1.5">
                    <span class="h-2.5 w-2.5 rounded-full" :class="item.dot"></span>
                    <span>{{ item.label }}</span>
                    <span class="font-medium text-[#111827]">{{ formatNumber(item.count) }}</span>
                  </span>
                </template>
                <span v-else class="italic text-[#707974]">ยังไม่มีโครงการในแผน/ปีที่เลือก</span>
              </div>
            </div>

            <div
              class="mt-5 flex items-center justify-end border-t border-slate-200 pt-3 text-[14px] font-medium text-[#1D5C48]"
            >
              <span class="inline-flex items-center gap-1 group-hover:text-[#174C3B]">
                ดูโครงการ
                <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
            </div>
          </RouterLink>
        </div>
      </section>
    </main>
  </div>
</template>
