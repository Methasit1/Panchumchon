<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import {
  UNAPPROVED_YEAR,
  getCachedAllProjects,
  listAllProjects,
  summarizePublicStatistics,
} from '@/services/public'
import { ALL_PLANS } from '@/services/planPeriods'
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

const selectedPlan = ref(route.query.plan ? String(route.query.plan) : ALL_PLANS)
const selectedYear = ref(parseYearQuery(route.query.year))

function parseYearQuery(raw) {
  if (raw === undefined || raw === '' || raw === null) return ''
  const text = String(raw)
  if (text === UNAPPROVED_YEAR || text === 'none') return UNAPPROVED_YEAR
  const value = Number(text)
  return Number.isFinite(value) && value > 0 ? value : ''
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

const hasActiveFilters = computed(
  () => selectedPlan.value !== ALL_PLANS || selectedYear.value !== '',
)

const statistics = computed(() =>
  summarizePublicStatistics(projects.value, {
    planStartYear: planRange.value?.start ?? 0,
    planEndYear: planRange.value?.end ?? 0,
    fiscalYear: selectedYear.value,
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
  return query
})

function syncQuery() {
  const next = currentFilterQuery.value
  const same = ['plan', 'year'].every(
    (key) => String(route.query[key] ?? '') === String(next[key] ?? ''),
  )
  if (!same) router.replace({ query: next })
}

watch([selectedPlan, selectedYear], syncQuery)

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
})
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAFC] text-[#181C1B]">
    <main class="mx-auto w-full max-w-6xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8 lg:px-8">
      <section aria-labelledby="statistics-heading">
        <div class="min-w-0">
          <p class="text-[12px] font-semibold tracking-[0.08em] text-[#1D5C48]">
            แผนชุมชนเทศบาลตำบลเชียงม่วน
          </p>
          <h1
            id="statistics-heading"
            class="mt-1 text-[24px] font-semibold leading-tight text-[#181C1B] sm:text-[30px]"
          >
            สถิติและภาพรวมโครงการ
          </h1>
          <p class="mt-2 max-w-2xl text-[14px] leading-6 text-[#64748B] sm:text-[15px]">
            สรุปจำนวนโครงการ งบประมาณ และความคืบหน้าของทุกหมู่บ้าน ไม่รวมโครงการที่ยกเลิก
          </p>
          <p v-if="loadedDateLabel" class="mt-1 text-[12px] text-[#6B7280]">
            ข้อมูล ณ วันที่ {{ loadedDateLabel }}
          </p>
        </div>

        <!-- แถบตัวกรอง -->
        <div class="mt-5 rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)] sm:p-5">
          <div class="flex items-center justify-between gap-3">
            <span class="text-[12px] font-medium text-[#6B7280]">ตัวกรองสถิติ</span>
            <button
              v-if="hasActiveFilters"
              type="button"
              class="rounded text-[12px] font-medium text-[#1D5C48] transition hover:text-[#174C3B] hover:underline focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/20"
              @click="resetFilters"
            >
              ล้างตัวกรอง
            </button>
          </div>

          <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                <option v-for="year in fiscalYearOptions" :key="year" :value="year">
                  {{ year }}
                </option>
              </select>
            </label>
          </div>

          <p class="mt-3 text-[12px] text-[#6B7280]">
            {{ scopeLabel }} · {{ fiscalYearLabel }}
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
              class="h-[112px] animate-pulse rounded-[14px] border border-[#BFC9C3]/70 bg-white"
            />
          </template>
          <template v-else>
            <article
              v-for="card in highlightCards"
              :key="card.label"
              class="rounded-[14px] border bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)]"
              :class="card.accent ? 'border-[#B7DCC9]' : 'border-[#DCE5E1]'"
            >
              <p
                class="text-[12px] font-medium"
                :class="card.accent ? 'text-[#1D5C48]' : 'text-[#6B7280]'"
              >
                {{ card.label }}
              </p>
              <p class="mt-2 flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
                <span class="break-all text-[26px] font-semibold leading-none tracking-[-0.02em] text-[#111827] sm:text-[28px]">
                  {{ card.value }}
                </span>
                <span v-if="card.unit" class="text-[13px] font-medium text-[#6B7280]">
                  {{ card.unit }}
                </span>
              </p>
              <p class="mt-2 text-[12px] leading-5 text-[#6B7280]">{{ card.hint }}</p>
            </article>
          </template>
        </div>

        <!-- กราฟ 2 คอลัมน์ (มือถือเรียงลงมา) -->
        <div class="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <article class="min-w-0 rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)] sm:p-5">
            <header class="mb-3">
              <h2 class="text-[15px] font-semibold leading-[20px] text-[#181C1B]">
                สัดส่วนสถานะโครงการ
              </h2>
              <p class="mt-1 text-[12px] text-[#6B7280]">ไม่รวมโครงการที่ยกเลิก</p>
            </header>
            <div class="py-2">
              <StatusDonutChart
                :counts="statistics.statusCounts"
                :completion-percent="statistics.totals.completionPercent"
              />
            </div>
          </article>

          <article class="min-w-0 rounded-[14px] border border-[#DCE5E1] bg-white p-4 shadow-[0_8px_20px_rgba(17,24,39,0.03)] sm:p-5">
            <header class="mb-3">
              <h2 class="text-[15px] font-semibold leading-[20px] text-[#181C1B]">
                งบประมาณแยกตามปีงบประมาณ (บาท)
              </h2>
              <p class="mt-1 text-[12px] text-[#6B7280]">เรียงตามปี พ.ศ. (แกน Y หน่วยล้าน)</p>
            </header>
            <VerticalBudgetBarChart :items="statistics.budgetByYear" value-label="บาท" />
          </article>
        </div>

        <!-- สรุปงบประมาณและความคืบหน้ารายหมู่บ้าน -->
        <section class="mt-5 rounded-[14px] border border-[#DCE5E1] bg-white shadow-[0_8px_20px_rgba(17,24,39,0.03)]">
          <header class="border-b border-[#E3E8E5] px-4 py-4 sm:px-5">
            <h2 class="text-[15px] font-semibold leading-[20px] text-[#181C1B]">
              สรุปงบประมาณและความคืบหน้า รายหมู่บ้าน
            </h2>
            <p class="mt-1 text-[12px] text-[#6B7280]">
              เรียงตามเลขหมู่ที่ (ไม่รวมโครงการที่ยกเลิก) · แตะชื่อหมู่บ้านเพื่อดูโครงการ
            </p>
          </header>

          <!-- จอใหญ่: ตาราง -->
          <div class="hidden overflow-x-auto md:block">
            <table class="min-w-full border-collapse text-[13px]">
              <thead>
                <tr class="border-b border-[#E3E8E5] bg-[#F8FAF9] text-left text-[#505F76]">
                  <th class="px-5 py-3 font-medium">หมู่บ้าน</th>
                  <th class="px-4 py-3 font-medium text-right">จำนวนโครงการ</th>
                  <th class="px-4 py-3 font-medium text-right">งบประมาณรวม (บาท)</th>
                  <th class="px-5 py-3 font-medium">ความคืบหน้า</th>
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
                  class="border-b border-[#EDF1EF] last:border-b-0 hover:bg-[#FAFCFB]"
                >
                  <td class="px-5 py-3 text-[#181C1B]">
                    <RouterLink
                      v-if="row.id"
                      :to="`/public/villages/${row.id}/projects`"
                      class="rounded font-medium text-[#1D5C48] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
                    >
                      {{ row.label }}
                    </RouterLink>
                    <span v-else>{{ row.label }}</span>
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums text-[#181C1B]">
                    {{ formatNumber(row.total) }}
                  </td>
                  <td class="px-4 py-3 text-right tabular-nums text-[#181C1B]">
                    {{ formatNumber(row.budget) }}
                  </td>
                  <td class="px-5 py-3">
                    <div class="flex min-w-[180px] items-center gap-3">
                      <div class="h-[8px] flex-1 overflow-hidden rounded-full bg-[#E6ECE9]">
                        <div
                          class="h-full rounded-full bg-[#1D5C48] transition-all"
                          :style="{ width: row.percent + '%' }"
                        />
                      </div>
                      <span class="w-[84px] shrink-0 text-[12px] tabular-nums text-[#505F76]">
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
                  <h3 class="min-w-0 text-[15px] font-semibold leading-snug text-[#181C1B]">
                    <RouterLink
                      v-if="row.id"
                      :to="`/public/villages/${row.id}/projects`"
                      class="rounded hover:text-[#1D5C48] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
                    >
                      {{ row.label }}
                    </RouterLink>
                    <span v-else>{{ row.label }}</span>
                  </h3>
                  <span class="shrink-0 whitespace-nowrap text-[13px] text-[#6B7280]">
                    {{ formatNumber(row.total) }} โครงการ
                  </span>
                </div>

                <div class="mt-2 flex items-baseline justify-between gap-3 text-[13px]">
                  <span class="text-[#6B7280]">งบประมาณรวม</span>
                  <span class="font-semibold tabular-nums text-[#181C1B]">
                    {{ formatNumber(row.budget) }} บาท
                  </span>
                </div>

                <div class="mt-3">
                  <div class="flex items-center justify-between text-[12px] text-[#6B7280]">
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
    </main>
  </div>
</template>
