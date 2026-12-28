<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import VillageArt from '@/Public/components/VillageArt.vue'
import PublicMap from '@/Public/components/PublicMap.vue'
import PublicProjectTable from '@/Public/components/PublicProjectTable.vue'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'
import { getVillageLocation } from '@/shared/constants/villageLocations'
import { ALL_PLANS, planPeriodLabel } from '@/services/planPeriods'
import { formatNumber } from '@/shared/utils/format'
import { compareByRankingThenStatus } from '@/shared/utils/ranking'
import { compareVillageOrder, villageLabel } from '@/shared/utils/village'
import {
  getCachedProjects,
  getCachedVillage,
  getCachedVillages,
  getVillage,
  listProjectsByVillage,
  listVillages,
} from '@/services/public'

const route = useRoute()
const router = useRouter()
const villageId = computed(() => String(route.params.villageId ?? ''))

const STATUS_DOT = {
  [PROJECT_STATUS.PENDING_APPROVAL]: 'bg-[#F2B705]',
  [PROJECT_STATUS.BUDGET_APPROVED]: 'bg-[#8B5CF6]',
  [PROJECT_STATUS.IN_PROGRESS]: 'bg-[#3B82F6]',
  [PROJECT_STATUS.COMPLETED]: 'bg-[#2E9E5B]',
  [PROJECT_STATUS.CANCELLED]: 'bg-[#F87171]',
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

const PAGE_SIZE = 10

const activeFilter = ref(parseStatusQuery(route.query.status))
const village = ref(null)
const villages = ref(getCachedVillages() ?? [])
const projects = ref([])
const loading = ref(true)
const errorMessage = ref('')
const page = ref(1)

const selectedPlan = ref(route.query.plan ? String(route.query.plan) : ALL_PLANS)
const searchQuery = ref(String(route.query.q ?? ''))

// รายชื่อหมู่บ้านสำหรับ dropdown (เรียงตามตำบล/หมู่ที่)
const villageOptions = computed(() => {
  const list = [...villages.value].sort(compareVillageOrder)
  const current = village.value
  if (current && current.id && !list.some((item) => String(item.id) === String(current.id))) {
    list.unshift({ ...current, id: String(current.id) })
  }
  return list
})

function onVillageChange(event) {
  const nextId = String(event.target?.value ?? '')
  if (!nextId || nextId === villageId.value) return
  router.push({ name: 'public-projects', params: { villageId: nextId } })
}

async function loadVillages() {
  try {
    const list = await listVillages()
    if (Array.isArray(list) && list.length) villages.value = list
  } catch (error) {
    console.warn('Failed to load villages for selector', error)
  }
}

const villageHeading = computed(() => {
  const current = village.value
  if (!current) return 'หมู่บ้าน'
  return current.rawName ? villageLabel(current.rawName) : current.name || 'หมู่บ้าน'
})

const villageMeta = computed(() => {
  const current = village.value
  if (!current) return ''
  const parts = []
  if (current.mooNo != null) parts.push(`หมู่ที่ ${current.mooNo}`)
  if (current.subdistrict) parts.push(`ต.${current.subdistrict}`)
  return parts.join(' · ')
})

// ใช้ตำแหน่งหมู่บ้านเป็นจุดศูนย์กลางสำรองเมื่อยังไม่มีโครงการที่มีพิกัด
// (ไม่ปักหมุดตำแหน่งหมู่บ้านบนแผนที่แล้ว)
const villageCenter = computed(() => {
  const location = getVillageLocation(village.value)
  if (!location) return null
  return [location.latitude, location.longitude]
})

const selectedPlanRange = computed(() => {
  if (selectedPlan.value === ALL_PLANS) return null
  const [start, end] = String(selectedPlan.value).split('-').map((value) => Number(value))
  if (!Number.isFinite(start) || start <= 0) return null
  return { start, end: Number.isFinite(end) && end >= start ? end : start }
})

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

// หมุดแผนที่ = โครงการที่ผ่านตัวกรองและมีพิกัดเท่านั้น (ไม่มีพิกัด = ข้าม)
const mapMarkers = computed(() => {
  const markers = []
  for (const project of visibleProjects.value) {
    if (project.latitude == null || project.longitude == null) continue
    const latitude = Number(project.latitude)
    const longitude = Number(project.longitude)
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) continue
    if (latitude === 0 && longitude === 0) continue
    markers.push({
      id: project.id,
      latitude,
      longitude,
      label: project.name,
    })
  }
  return markers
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
    PROJECT_STATUS.PENDING_APPROVAL,
    PROJECT_STATUS.BUDGET_APPROVED,
    PROJECT_STATUS.IN_PROGRESS,
    PROJECT_STATUS.COMPLETED,
    PROJECT_STATUS.CANCELLED,
  ].map((status) => ({
    status,
    label: STATUS_LABEL[status],
    dot: STATUS_DOT[status],
    count: statusCount(status),
  }))

  return { budgetTotal, count, statusItems }
})

// เรียงตาม ranking ก่อน (เหมือนหน้าฝั่งเจ้าหน้าที่) โครงการที่ไม่มี ranking ไปท้ายสุด
const orderedProjects = computed(() =>
  [...visibleProjects.value].sort(compareByRankingThenStatus),
)

const lastPage = computed(() => Math.max(1, Math.ceil(orderedProjects.value.length / PAGE_SIZE)))

const emptyText = computed(() =>
  hasActiveFilters.value ? 'ไม่พบโครงการตามเงื่อนไขที่เลือก' : 'ยังไม่มีโครงการในหมู่บ้านนี้',
)

function formatSummaryBudget(value) {
  const amount = Number(value) || 0
  if (amount <= 0) return '-'
  return `${formatNumber(amount)} บาท`
}

const currentFiltersQuery = computed(() => {
  const query = {}
  if (searchQuery.value.trim()) query.q = searchQuery.value.trim()
  if (selectedPlan.value !== ALL_PLANS) query.plan = selectedPlan.value
  if (activeFilter.value !== 'ALL') query.status = activeFilter.value
  return query
})

const hasActiveFilters = computed(
  () =>
    !!searchQuery.value.trim() ||
    selectedPlan.value !== ALL_PLANS ||
    activeFilter.value !== 'ALL',
)

function resetFilters() {
  searchQuery.value = ''
  selectedPlan.value = ALL_PLANS
  activeFilter.value = 'ALL'
}

function syncFiltersQuery() {
  const next = currentFiltersQuery.value
  const same = ['q', 'plan', 'status', 'year'].every(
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
  const cachedProjects = getCachedProjects(id)
  if (cachedVillage) village.value = cachedVillage
  if (cachedProjects) projects.value = cachedProjects

  const hasData = Boolean(cachedVillage) || projects.value.length > 0
  if (!hasData) loading.value = true
  errorMessage.value = ''

  try {
    const [villageResult, projectsResult] = await Promise.allSettled([
      getVillage(id, { force }),
      listProjectsByVillage(id, { force }),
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
  projects.value = getCachedProjects(villageId.value) ?? []
  loadData()
})

watch([searchQuery, selectedPlan, activeFilter], () => {
  page.value = 1
  syncFiltersQuery()
})

watch(lastPage, (total) => {
  if (page.value > total) page.value = total
})

onMounted(() => {
  loadData()
  loadVillages()
})
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAF9] text-[#181C1B]">
    <div class="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:px-6 sm:pt-7 lg:px-8">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <RouterLink
          :to="{ name: 'public-home' }"
          class="inline-flex items-center gap-2 self-start rounded-md text-[15px] font-medium text-[#1D5C48] transition hover:text-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/20 sm:self-auto"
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
          <span>กลับไปหน้าแรก</span>
        </RouterLink>

        <label class="flex w-full min-w-0 flex-col gap-1 sm:w-auto sm:max-w-[380px] sm:min-w-[260px]">
          <span class="text-[12px] font-medium text-[#5F6B68]">เลือกหมู่บ้าน</span>
          <div class="relative">
            <select
              :value="villageId"
              class="h-[42px] w-full appearance-none rounded-[12px] border border-[#D3DDDA] bg-white pl-3 pr-9 text-[13px] text-[#1F2937] outline-none transition focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              @change="onVillageChange"
            >
              <option v-if="!villageOptions.length" :value="villageId">{{ villageHeading }}</option>
              <option v-for="item in villageOptions" :key="item.id" :value="item.id">
                {{ item.name }}
              </option>
            </select>
            <svg
              viewBox="0 0 24 24"
              class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#505F76]"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="m6 9 6 6 6-6"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </div>
        </label>
      </div>

      <header class="mt-3 flex items-end justify-between gap-4">
        <div class="min-w-0">
          <p class="text-[12px] font-semibold tracking-[0.08em] text-[#1D5C48]">
            โครงการแผนชุมชน
          </p>
          <h1 class="mt-1 text-[25px] font-bold leading-tight text-[#181C1B] sm:text-[32px]">
            {{ villageHeading }}
          </h1>
          <p v-if="villageMeta" class="mt-1.5 text-[13px] font-medium text-[#505F76] sm:text-[14px]">
            {{ villageMeta }}
          </p>
          <p class="mt-1 text-[13px] leading-6 text-[#505F76] sm:text-[14px]">
            รายการโครงการและความคืบหน้าการดำเนินงานของหมู่บ้าน
          </p>
        </div>
        <VillageArt
          v-if="village"
          :moo="village.mooNo || 1"
          :variant="village.id || 1"
          class="hidden h-[74px] w-[110px] sm:block"
        />
      </header>

      <!-- 1) สรุปตัวเลข -->
      <div class="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div
          class="rounded-[20px] border border-[#DCE5E1] bg-white p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
        >
          <p class="text-[12px] font-medium text-[#4f685f]">งบประมาณรวม (บาท)</p>
          <p class="mt-2 text-[28px] font-bold leading-none tracking-[-0.02em] text-[#163a33]">
            {{ formatSummaryBudget(summary.budgetTotal) }}
          </p>
          <p class="mt-2 text-[12px] text-[#4f685f]">คำนวณเฉพาะโครงการที่ไม่ถูกยกเลิก</p>
        </div>

        <div
          class="rounded-[20px] border border-[#DCE5E1] bg-white p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
        >
          <p class="text-[12px] font-medium text-[#4f685f]">จำนวนโครงการทั้งหมด</p>
          <p class="mt-2 text-[28px] font-bold leading-none tracking-[-0.02em] text-[#163a33]">
            {{ formatNumber(summary.count) }}
            <span class="ml-1 text-[14px] font-medium text-[#4f685f]">โครงการ</span>
          </p>
          <p class="mt-2 text-[12px] text-[#4f685f]">
            {{ activeFilter === PROJECT_STATUS.CANCELLED ? 'แสดงตามตัวกรองที่เลือก' : 'ไม่นับโครงการที่ยกเลิก' }}
          </p>
        </div>

        <div
          class="rounded-[20px] border border-[#DCE5E1] bg-white p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
        >
          <p class="text-[12px] font-medium text-[#4f685f]">สัดส่วนความคืบหน้า</p>
          <div class="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            <div
              v-for="item in summary.statusItems"
              :key="item.status"
              class="inline-flex items-center gap-2 text-[13px] text-[#354f47]"
            >
              <span class="h-2.5 w-2.5 rounded-full" :class="item.dot"></span>
              <span class="text-[#4f685f]">{{ item.label }}</span>
              <span class="font-semibold text-[#163a33]">{{ formatNumber(item.count) }}</span>
            </div>
          </div>
          <p class="mt-3 text-[12px] text-[#4f685f]">อัปเดตตามตัวกรองที่เลือก</p>
        </div>
      </div>

      <!-- 2) แถบตัวกรอง -->
      <div
        class="mt-4 rounded-[22px] border border-[#DCE5E1] bg-white p-4 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-5"
      >
        <div class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-3">
            <span class="text-[12px] font-medium text-[#6B7280]">ตัวกรองโครงการ</span>
            <button
              v-if="hasActiveFilters"
              type="button"
              class="rounded text-[12px] font-medium text-[#1D5C48] transition hover:text-[#174C3B] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/20"
              @click="resetFilters"
            >
              ล้างตัวกรอง
            </button>
          </div>

          <div class="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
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

      <!-- 3) ตารางโครงการ -->
      <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-[18px] font-semibold text-[#163a33]">รายการโครงการ</h2>
          <p class="mt-0.5 text-[12px] text-[#4f685f]">
            เรียงตามลำดับความสำคัญ (ranking) คลิกที่แถวเพื่อดูรายละเอียดโครงการ
          </p>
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

      <div
        v-else-if="loading"
        class="mt-4 overflow-hidden rounded-[20px] border border-[#DCE5E1] bg-white p-4 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
        aria-hidden="true"
      >
        <div v-for="n in 4" :key="n" class="h-[58px] animate-pulse border-b border-[#E3E8E5] bg-[#F1F4F2] last:border-b-0" />
      </div>

      <div
        v-else
        class="mt-4 overflow-hidden rounded-[20px] border border-[#DCE5E1] bg-white shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
      >
        <PublicProjectTable
          :projects="orderedProjects"
          :page="page"
          :page-size="PAGE_SIZE"
          :empty-text="emptyText"
          @update:page="page = $event"
        />
      </div>

      <!-- 4) แผนที่ตำแหน่งโครงการ -->
      <section class="mt-6" aria-labelledby="village-map-heading">
        <div
          class="rounded-[22px] border border-[#DCE5E1] bg-white p-2 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-3"
        >
          <div class="flex items-center justify-between gap-3 px-2 pb-2 pt-1 sm:px-1">
            <div class="min-w-0">
              <h2 id="village-map-heading" class="text-[16px] font-semibold text-[#163a33]">
                แผนที่ตำแหน่งโครงการ
              </h2>
              <p class="mt-0.5 text-[12px] text-[#4f685f]">
                แสดงหมุดของโครงการที่มีพิกัดในแผนที่
              </p>
            </div>
            <span v-if="villageMeta" class="hidden truncate text-[12px] text-[#4f685f] sm:block">
              {{ villageMeta }}
            </span>
          </div>
          <PublicMap
            :markers="mapMarkers"
            :fit="true"
            :center="villageCenter"
            :zoom="14"
            interactive
            height-class="h-[230px] sm:h-[290px]"
            :label="`แผนที่แสดงตำแหน่งโครงการใน${villageHeading}`"
            :empty-text="loading ? 'กำลังโหลดตำแหน่งโครงการ...' : 'ยังไม่มีข้อมูลพิกัดของโครงการในหมู่บ้านนี้'"
          />
        </div>
      </section>
    </div>
  </div>
</template>
