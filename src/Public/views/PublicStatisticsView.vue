<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  UNAPPROVED_YEAR,
  getCachedAllProjects,
  getCachedVillages,
  listAllProjects,
  listVillages,
  summarizePublicStatistics,
} from '@/services/public'
import { ALL_PLANS } from '@/services/planPeriods'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'
import { formatNumber } from '@/shared/utils/format'
import StatusDonutChart from '@/shared/components/charts/StatusDonutChart.vue'
import VerticalBudgetBarChart from '@/shared/components/charts/VerticalBudgetBarChart.vue'

const route = useRoute()
const router = useRouter()

const cachedProjects = getCachedAllProjects()
const projects = ref(cachedProjects ?? [])
const loading = ref(!projects.value.length)
const errorMessage = ref('')
const loadedAt = ref(new Date())

const STATUS_FILTERS = [
  { id: '', label: 'ทุกสถานะ' },
  { id: PROJECT_STATUS.PENDING_APPROVAL, label: STATUS_LABEL[PROJECT_STATUS.PENDING_APPROVAL] },
  { id: PROJECT_STATUS.BUDGET_APPROVED, label: STATUS_LABEL[PROJECT_STATUS.BUDGET_APPROVED] },
  { id: PROJECT_STATUS.IN_PROGRESS, label: STATUS_LABEL[PROJECT_STATUS.IN_PROGRESS] },
  { id: PROJECT_STATUS.COMPLETED, label: STATUS_LABEL[PROJECT_STATUS.COMPLETED] },
]

const villages = ref(getCachedVillages() ?? [])

const selectedPlan = ref(route.query.plan ? String(route.query.plan) : ALL_PLANS)
const selectedYear = ref(parseYearQuery(route.query.year))
const selectedVillage = ref(route.query.village ? String(route.query.village) : '')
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
  return STATUS_FILTERS.some((item) => item.id === value && value !== '') ? value : ''
}

const planRange = computed(() => {
  if (selectedPlan.value === ALL_PLANS) return null
  const [start, end] = String(selectedPlan.value).split('-').map((value) => Number(value))
  if (!Number.isFinite(start) || start <= 0) return null
  return { start, end: Number.isFinite(end) && end >= start ? end : start }
})

// ตัวเลือกช่วงปีแผน: ดึงจากปีของโครงการ (เหมือนหน้าหลักฝั่งประชาชน)
const planOptions = computed(() => {
  const map = new Map()
  for (const project of projects.value) {
    const start = Number(project.planYear) || 0
    if (!start) continue
    const end = Number(project.planEndYear) || start
    const id = `${start}-${end}`
    if (!map.has(id)) {
      map.set(id, { id, startYear: start, endYear: end, label: `${start}–${end}` })
    }
  }
  if (selectedPlan.value !== ALL_PLANS && !map.has(selectedPlan.value)) {
    const range = planRange.value
    if (range) {
      map.set(selectedPlan.value, {
        id: selectedPlan.value,
        startYear: range.start,
        endYear: range.end,
        label: `${range.start}–${range.end}`,
      })
    }
  }
  return [...map.values()].sort(
    (a, b) => b.startYear - a.startYear || b.endYear - a.endYear,
  )
})

// เลือกช่วงปีแผนแล้ว → แสดงทุกปีในช่วงนั้น; ยังไม่เลือกแผน → แสดงปีที่มีข้อมูลจริง
const fiscalYearOptions = computed(() => {
  const range = planRange.value
  if (range) {
    const list = []
    for (let value = range.end; value >= range.start; value -= 1) list.push(value)
    return list
  }
  const years = new Set()
  for (const project of projects.value) {
    for (const item of project.budgetYears ?? []) {
      const year = Number(item)
      if (Number.isFinite(year) && year > 0) years.add(year)
    }
  }
  return [...years].sort((a, b) => b - a)
})

watch(
  planOptions,
  (options) => {
    if (selectedPlan.value !== ALL_PLANS && !options.some((item) => item.id === selectedPlan.value)) {
      selectedPlan.value = ALL_PLANS
    }
  },
  { immediate: true },
)

watch(
  fiscalYearOptions,
  (options) => {
    if (
      selectedYear.value !== '' &&
      selectedYear.value !== UNAPPROVED_YEAR &&
      options.length > 0 &&
      !options.includes(Number(selectedYear.value))
    ) {
      selectedYear.value = ''
    }
  },
  { immediate: true },
)

watch(
  villages,
  (list) => {
    if (selectedVillage.value && !list.some((village) => village.id === selectedVillage.value)) {
      selectedVillage.value = ''
    }
  },
  { immediate: true },
)

const hasActiveFilters = computed(
  () =>
    selectedPlan.value !== ALL_PLANS ||
    selectedYear.value !== '' ||
    selectedVillage.value !== '' ||
    selectedStatus.value !== '',
)

const statistics = computed(() =>
  summarizePublicStatistics(projects.value, {
    planStartYear: planRange.value?.start ?? 0,
    planEndYear: planRange.value?.end ?? 0,
    fiscalYear: selectedYear.value,
    villageId: selectedVillage.value,
    status: selectedStatus.value,
  }),
)

const scopeLabel = computed(() => {
  const range = planRange.value
  if (!range) return 'ทุกแผน'
  return `ช่วงปีแผน ${range.start}–${range.end}`
})

const fiscalYearLabel = computed(() => {
  if (selectedYear.value === UNAPPROVED_YEAR) return 'ยังไม่ได้รับอนุมัติงบประมาณ'
  if (selectedYear.value !== '') return `ปีงบประมาณ ${selectedYear.value}`
  return 'ทุกปีงบประมาณ'
})

const villageScopeLabel = computed(() => {
  if (!selectedVillage.value) return 'ทุกหมู่บ้าน'
  return villages.value.find((village) => village.id === selectedVillage.value)?.name ?? 'ทุกหมู่บ้าน'
})

const statusScopeLabel = computed(() => {
  if (!selectedStatus.value) return 'ทุกสถานะ'
  return STATUS_FILTERS.find((item) => item.id === selectedStatus.value)?.label ?? 'ทุกสถานะ'
})

const highlightCards = computed(() => {
  const totals = statistics.value.totals
  return [
    {
      label: 'โครงการทั้งหมด',
      value: formatNumber(totals.projects),
      unit: 'โครงการ',
      hint: 'ไม่รวมโครงการที่ยกเลิก',
    },
    {
      label: 'งบประมาณรวม',
      value: formatNumber(totals.budget),
      unit: 'บาท',
      hint: fiscalYearLabel.value,
      accent: true,
    },
    {
      label: 'ดำเนินการเสร็จสิ้น',
      value: `${totals.completionPercent}%`,
      unit: '',
      hint: `ดำเนินการเสร็จสิ้น ${formatNumber(totals.completed)} จาก ${formatNumber(totals.projects)} โครงการ`,
    },
  ]
})

const loadedDateLabel = computed(() => {
  try {
    return new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(loadedAt.value)
  } catch {
    return ''
  }
})

const currentFilterQuery = computed(() => {
  const query = {}
  if (selectedPlan.value !== ALL_PLANS) query.plan = selectedPlan.value
  if (selectedYear.value !== '') {
    query.year = selectedYear.value === UNAPPROVED_YEAR ? 'none' : String(selectedYear.value)
  }
  if (selectedVillage.value) query.village = selectedVillage.value
  if (selectedStatus.value) query.status = selectedStatus.value
  return query
})

function syncQuery() {
  const next = currentFilterQuery.value
  const same = ['plan', 'year', 'village', 'status'].every(
    (key) => String(route.query[key] ?? '') === String(next[key] ?? ''),
  )
  if (!same) router.replace({ query: next })
}

watch([selectedPlan, selectedYear, selectedVillage, selectedStatus], syncQuery)

watch(selectedPlan, (value, oldValue) => {
  if (value === oldValue) return
  if (
    selectedYear.value !== '' &&
    selectedYear.value !== UNAPPROVED_YEAR &&
    !fiscalYearOptions.value.includes(Number(selectedYear.value))
  ) {
    selectedYear.value = ''
  }
})

function resetFilters() {
  selectedPlan.value = ALL_PLANS
  selectedYear.value = ''
  selectedVillage.value = ''
  selectedStatus.value = ''
}

async function loadVillages() {
  try {
    const list = await listVillages()
    if (Array.isArray(list)) villages.value = list
  } catch {
    // ถ้าโหลดรายชื่อหมู่บ้านไม่ได้ ให้ใช้ตัวเลือกเท่าที่มี (ทุกหมู่บ้าน)
  }
}

async function load({ force = false } = {}) {
  loading.value = true
  errorMessage.value = ''
  try {
    const data = await listAllProjects({ force })
    projects.value = data
    loadedAt.value = new Date()
  } catch (err) {
    errorMessage.value = err.message || String(err)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  syncQuery()
  load()
  loadVillages()
})
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAF9] text-[#163a33]">
    <div class="mx-auto w-full max-w-6xl px-4 pb-12 pt-5 sm:px-6 sm:pt-7 lg:px-8">
      <section aria-labelledby="statistics-heading">
        <!-- ส่วนหัวโทนเดียวกับหน้าแรก -->
        <div
          class="public-page-hero relative isolate overflow-hidden rounded-[28px] border border-[#DCE5E1] px-5 py-7 sm:px-8 sm:py-9"
        >
          <span
            class="pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full bg-[#FFCD65]/35 blur-2xl"
            aria-hidden="true"
          />
          <span
            class="pointer-events-none absolute -bottom-16 left-1/3 h-44 w-44 rounded-full bg-[#78B7A0]/25 blur-2xl"
            aria-hidden="true"
          />
          <div class="relative z-10 min-w-0">
            <span
              class="inline-flex items-center gap-2 rounded-full border border-[#DCE5E1] bg-white/80 px-3 py-1.5 text-[11.5px] font-semibold leading-none text-[#086449] shadow-[0_1px_2px_#153c2c08] sm:text-[12.5px]"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-[#086449]" aria-hidden="true" />
              แผนชุมชนเทศบาลตำบลเชียงม่วน
            </span>
            <h1
              id="statistics-heading"
              class="mt-4 text-[26px] font-bold leading-tight tracking-[-0.02em] text-[#163a33] sm:text-[36px]"
            >
              สถิติและภาพรวมโครงการ
            </h1>
            <p class="mt-3 max-w-2xl text-[14px] leading-7 text-[#354f47] sm:text-[16px]">
              สรุปจำนวนโครงการ งบประมาณ และความคืบหน้าของทุกหมู่บ้าน ไม่รวมโครงการที่ยกเลิก
            </p>
            <div class="mt-4 flex flex-wrap items-center gap-2">
              <p
                v-if="loadedDateLabel"
                class="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5E1] bg-white/70 px-3 py-1.5 text-[12px] text-[#4f685f]"
              >
                <svg
                  viewBox="0 0 24 24"
                  class="h-3.5 w-3.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M8 3v4M16 3v4M3 10h18" />
                </svg>
                ข้อมูล ณ วันที่ {{ loadedDateLabel }}
              </p>
            </div>
          </div>
        </div>

        <!-- แถบตัวกรอง -->
        <div
          class="mt-4 rounded-[22px] border border-[#DCE5E1] bg-white p-4 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-5"
        >
          <div class="flex items-center justify-between gap-3">
            <span class="text-[12px] font-medium text-[#4f685f]">ตัวกรองสถิติ</span>
            <button
              v-if="hasActiveFilters"
              type="button"
              class="rounded text-[12px] font-semibold text-[#1D5C48] transition hover:text-[#174C3B] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/20"
              @click="resetFilters"
            >
              ล้างตัวกรอง
            </button>
          </div>

          <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label class="flex flex-col gap-1.5">
              <span class="text-[12px] font-medium text-[#5F6B68]">ช่วงปีแผน</span>
              <select
                v-model="selectedPlan"
                class="h-[42px] w-full rounded-[12px] border border-[#D3DDDA] bg-[#FCFDFD] px-3 text-[13px] text-[#1F2937] outline-none transition focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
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
                class="h-[42px] w-full rounded-[12px] border border-[#D3DDDA] bg-[#FCFDFD] px-3 text-[13px] text-[#1F2937] outline-none transition focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              >
                <option value="">ทุกปีงบประมาณ</option>
                <option :value="UNAPPROVED_YEAR">ยังไม่ได้รับอนุมัติงบประมาณ</option>
                <option v-for="year in fiscalYearOptions" :key="year" :value="year">
                  {{ year }}
                </option>
              </select>
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="text-[12px] font-medium text-[#5F6B68]">หมู่บ้าน</span>
              <select
                v-model="selectedVillage"
                class="h-[42px] w-full rounded-[12px] border border-[#D3DDDA] bg-[#FCFDFD] px-3 text-[13px] text-[#1F2937] outline-none transition focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              >
                <option value="">ทุกหมู่บ้าน</option>
                <option v-for="village in villages" :key="village.id" :value="village.id">
                  {{ village.name }}
                </option>
              </select>
            </label>

            <label class="flex flex-col gap-1.5">
              <span class="text-[12px] font-medium text-[#5F6B68]">สถานะ</span>
              <select
                v-model="selectedStatus"
                class="h-[42px] w-full rounded-[12px] border border-[#D3DDDA] bg-[#FCFDFD] px-3 text-[13px] text-[#1F2937] outline-none transition focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              >
                <option v-for="item in STATUS_FILTERS" :key="item.id || 'all'" :value="item.id">
                  {{ item.label }}
                </option>
              </select>
            </label>
          </div>

          <p class="mt-3 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-[#EDF6ED] px-3 py-1.5 text-[12px] font-medium text-[#1D5C48]">
            <span class="h-1.5 w-1.5 rounded-full bg-[#086449]" aria-hidden="true" />
            {{ scopeLabel }} · {{ fiscalYearLabel }} · {{ villageScopeLabel }} · {{ statusScopeLabel }}
          </p>
        </div>

        <div
          v-if="errorMessage"
          role="alert"
          class="mt-4 flex flex-col items-start gap-2 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>โหลดข้อมูลไม่สำเร็จ: {{ errorMessage }}</span>
          <button
            type="button"
            class="rounded border border-red-300 px-3 py-1 text-[12px] font-medium hover:bg-red-100"
            @click="load({ force: true })"
          >
            ลองอีกครั้ง
          </button>
        </div>

        <!-- การ์ดสรุป 3 ใบ -->
        <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <template v-if="loading && !projects.length">
            <div
              v-for="i in 3"
              :key="i"
              class="h-[124px] animate-pulse rounded-[22px] border border-[#DCE5E1] bg-white"
            />
          </template>
          <template v-else>
            <article
              v-for="card in highlightCards"
              :key="card.label"
              class="relative overflow-hidden rounded-[22px] border p-5 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
              :class="card.accent ? 'border-[#B7DCC9] bg-[#EDF6ED]' : 'border-[#DCE5E1] bg-white'"
            >
              <span
                v-if="card.accent"
                class="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full bg-[#FFCD65]/35 blur-2xl"
                aria-hidden="true"
              />
              <p
                class="relative text-[12px] font-medium"
                :class="card.accent ? 'text-[#086449]' : 'text-[#4f685f]'"
              >
                {{ card.label }}
              </p>
              <p class="relative mt-2 flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
                <span
                  class="break-all text-[26px] font-bold leading-none tracking-[-0.02em] text-[#163a33] sm:text-[30px]"
                >
                  {{ card.value }}
                </span>
                <span v-if="card.unit" class="text-[13px] font-medium text-[#4f685f]">
                  {{ card.unit }}
                </span>
              </p>
              <p class="relative mt-2.5 text-[12px] leading-5 text-[#4f685f]">{{ card.hint }}</p>
            </article>
          </template>
        </div>

        <!-- กราฟ 2 คอลัมน์ (มือถือเรียงลงมา) -->
        <div class="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <article
            class="min-w-0 rounded-[22px] border border-[#DCE5E1] bg-white p-4 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-6"
          >
            <header class="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 class="text-[16px] font-bold leading-[22px] text-[#163a33] sm:text-[18px]">
                  สัดส่วนสถานะโครงการ
                </h2>
                <p class="mt-1 text-[12px] text-[#4f685f]">ไม่รวมโครงการที่ยกเลิก</p>
              </div>
              <span
                class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#EDF6ED] text-[#1D5C48]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M12 3a9 9 0 1 0 9 9h-9V3Z" />
                  <path d="M15 3.5A9 9 0 0 1 20.5 9H15V3.5Z" />
                </svg>
              </span>
            </header>
            <div class="rounded-[18px] bg-[#F8FAF9] py-3">
              <StatusDonutChart
                :counts="statistics.statusCounts"
                :completion-percent="statistics.totals.completionPercent"
              />
            </div>
          </article>

          <article
            class="min-w-0 rounded-[22px] border border-[#DCE5E1] bg-white p-4 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-6"
          >
            <header class="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 class="text-[16px] font-bold leading-[22px] text-[#163a33] sm:text-[18px]">
                  งบประมาณแยกตามปีงบประมาณ (บาท)
                </h2>
                <p class="mt-1 text-[12px] text-[#4f685f]">เรียงตามปี พ.ศ. (แกน Y หน่วยล้าน)</p>
              </div>
              <span
                class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#EDF6ED] text-[#1D5C48]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 20V10M10 20V4M16 20v-7M20 20H4" />
                </svg>
              </span>
            </header>
            <div class="rounded-[18px] bg-[#F8FAF9] p-3">
              <VerticalBudgetBarChart :items="statistics.budgetByYear" value-label="บาท" />
            </div>
          </article>
        </div>

        <!-- สรุปงบประมาณและความคืบหน้ารายหมู่บ้าน -->
        <section
          class="mt-4 overflow-hidden rounded-[22px] border border-[#DCE5E1] bg-white shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08]"
        >
          <header class="flex flex-wrap items-end justify-between gap-3 border-b border-[#E3E8E5] px-4 py-4 sm:px-6 sm:py-5">
            <div>
              <p class="text-[12px] font-semibold tracking-[0.08em] text-[#086449]">รายหมู่บ้าน</p>
              <h2 class="mt-1 text-[17px] font-bold leading-snug text-[#163a33] sm:text-[19px]">
                สรุปงบประมาณและความคืบหน้า รายหมู่บ้าน
              </h2>
              <p class="mt-1 text-[12px] text-[#4f685f]">
                เรียงตามเลขหมู่ที่ (ไม่รวมโครงการที่ยกเลิก) · แตะชื่อหมู่บ้านเพื่อดูโครงการ
              </p>
            </div>
            <span
              class="inline-flex items-center gap-1.5 rounded-full bg-[#EDF6ED] px-3 py-1.5 text-[12px] font-semibold text-[#1D5C48]"
            >
              {{ statistics.villages.length }} หมู่บ้าน
            </span>
          </header>

          <!-- จอใหญ่: ตาราง -->
          <div class="hidden overflow-x-auto md:block">
            <table class="min-w-full border-collapse text-[13px]">
              <thead>
                <tr class="border-b border-[#E3E8E5] bg-[#F8FAF9] text-left text-[12.5px] text-[#4f685f]">
                  <th class="px-6 py-3.5 font-semibold">หมู่บ้าน</th>
                  <th class="px-4 py-3.5 text-right font-semibold">จำนวนโครงการ</th>
                  <th class="px-4 py-3.5 text-right font-semibold">งบประมาณรวม (บาท)</th>
                  <th class="px-6 py-3.5 font-semibold">ความคืบหน้า</th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="loading && !projects.length">
                  <td colspan="4" class="px-4 py-10 text-center text-[13px] text-[#6B7280]">
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>
                <tr v-else-if="statistics.villages.length === 0">
                  <td colspan="4" class="px-4 py-10 text-center text-[13px] text-[#6B7280]">
                    ไม่มีข้อมูลในช่วงเวลาที่เลือก
                  </td>
                </tr>
                <tr
                  v-for="row in statistics.villages"
                  :key="row.id || row.label"
                  class="border-b border-[#EDF1EF] transition last:border-b-0 hover:bg-[#FAFCFB]"
                >
                  <td class="px-6 py-3.5 text-[#163a33]">
                    <RouterLink
                      v-if="row.id"
                      :to="`/public/villages/${row.id}/projects`"
                      class="rounded font-semibold text-[#1D5C48] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
                    >
                      {{ row.label }}
                    </RouterLink>
                    <span v-else>{{ row.label }}</span>
                  </td>
                  <td class="px-4 py-3.5 text-right tabular-nums text-[#163a33]">
                    {{ formatNumber(row.total) }}
                  </td>
                  <td class="px-4 py-3.5 text-right tabular-nums font-medium text-[#163a33]">
                    {{ formatNumber(row.budget) }}
                  </td>
                  <td class="px-6 py-3.5">
                    <div class="flex min-w-[180px] items-center gap-3">
                      <div class="h-[8px] flex-1 overflow-hidden rounded-full bg-[#E6ECE9]">
                        <div
                          class="h-full rounded-full bg-[#1D5C48] transition-all"
                          :style="{ width: row.percent + '%' }"
                        />
                      </div>
                      <span class="w-[84px] shrink-0 text-[12px] tabular-nums text-[#4f685f]">
                        {{ row.percent }}% ({{ row.completed }}/{{ row.total }})
                      </span>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- มือถือ: การ์ด -->
          <div class="md:hidden">
            <p
              v-if="loading && !projects.length"
              class="px-4 py-10 text-center text-[13px] text-[#6B7280]"
            >
              กำลังโหลดข้อมูล...
            </p>
            <p
              v-else-if="statistics.villages.length === 0"
              class="px-4 py-10 text-center text-[13px] text-[#6B7280]"
            >
              ไม่มีข้อมูลในช่วงเวลาที่เลือก
            </p>
            <div v-else class="divide-y divide-[#E3E8E5]">
              <article
                v-for="row in statistics.villages"
                :key="row.id || row.label"
                class="px-4 py-4"
              >
                <div class="flex items-start justify-between gap-3">
                  <h3 class="min-w-0 text-[15px] font-semibold leading-snug text-[#163a33]">
                    <RouterLink
                      v-if="row.id"
                      :to="`/public/villages/${row.id}/projects`"
                      class="rounded hover:text-[#1D5C48] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
                    >
                      {{ row.label }}
                    </RouterLink>
                    <span v-else>{{ row.label }}</span>
                  </h3>
                  <span class="shrink-0 whitespace-nowrap rounded-full bg-[#EDF6ED] px-2.5 py-1 text-[12px] font-medium text-[#1D5C48]">
                    {{ formatNumber(row.total) }} โครงการ
                  </span>
                </div>

                <div class="mt-2 flex items-baseline justify-between gap-3 text-[13px]">
                  <span class="text-[#4f685f]">งบประมาณรวม</span>
                  <span class="font-semibold tabular-nums text-[#163a33]">
                    {{ formatNumber(row.budget) }} บาท
                  </span>
                </div>

                <div class="mt-3">
                  <div class="flex items-center justify-between text-[12px] text-[#4f685f]">
                    <span>ความคืบหน้า</span>
                    <span class="tabular-nums">
                      {{ row.percent }}% ({{ row.completed }}/{{ row.total }})
                    </span>
                  </div>
                  <div class="mt-1.5 h-[8px] overflow-hidden rounded-full bg-[#E6ECE9]">
                    <div
                      class="h-full rounded-full bg-[#1D5C48] transition-all"
                      :style="{ width: row.percent + '%' }"
                    />
                  </div>
                </div>

                <RouterLink
                  v-if="row.id"
                  :to="`/public/villages/${row.id}/projects`"
                  class="mt-3 inline-flex items-center gap-1 rounded text-[13px] font-medium text-[#1D5C48] transition hover:text-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
                >
                  ดูโครงการของหมู่บ้าน
                  <svg
                    viewBox="0 0 24 24"
                    class="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    aria-hidden="true"
                  >
                    <path d="m9 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
                  </svg>
                </RouterLink>
              </article>
            </div>
          </div>
        </section>
      </section>
    </div>
  </div>
</template>
