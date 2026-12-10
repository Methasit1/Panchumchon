<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { fetchDashboardData, summarize } from '@/services/dashboard'
import { ALL_PLANS, fetchPlanPeriods, planPeriodLabel } from '@/services/planPeriods'
import { FISCAL_YEAR_FILTER, STATUS_SORT_ORDER } from '@/shared/constants/project'
import { formatNumber } from '@/shared/utils/format'
import { matchesProjectSearch } from '@/shared/utils/projectSearch'
import { compareByVillage, compareByVillageRanking } from '@/shared/utils/ranking'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'
import { STATUS_DOT } from '@/shared/constants/colors'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import FilterBar from '@/Admin/components/FilterBar.vue'
import ProjectTable from '@/Admin/components/ProjectTable.vue'
import StatCard from '@/Admin/components/StatCard.vue'
import VillageSummaryCard from '@/Admin/components/VillageSummaryCard.vue'

const PAGE_SIZE = 10
const INFRA_STRATEGY = 'พัฒนาโครงสร้างพื้นฐาน'

const planPeriods = ref([])
const selectedPlanId = ref(ALL_PLANS)
const selectedFiscalYear = ref(FISCAL_YEAR_FILTER.ALL)

const projects = ref([])
const villages = ref([])
const loading = ref(true)
const error = ref('')

// ตัวกรอง (client-side) — KPI/ตาราง/การ์ดรายหมู่บ้านอิงชุดข้อมูลที่กรองแล้วทั้งหมด
const villageId = ref('')
const status = ref('')
const search = ref('')
const page = ref(1)

const sortMode = ref('default')
const sortOptions = [
  { value: 'default', label: 'ค่าเริ่มต้น (ยุทธศาสตร์)' },
  { value: 'ranking', label: 'ลำดับ Ranking (ตามหมู่บ้าน)' },
  { value: 'village', label: 'หมู่บ้าน' },
  { value: 'status', label: 'สถานะ' },
]

const stats = computed(() => summarize(projects.value, villages.value))

const router = useRouter()

function selectVillage(id) {
  // เปิดหน้าจัดการโครงการพร้อมกรองเฉพาะหมู่บ้านที่เลือก
  router.push({ name: 'admin-projects', query: { village: String(id) } })
}

const activePlan = computed(
  () => planPeriods.value.find((period) => period.id === selectedPlanId.value) ?? null,
)

// เมื่อเลือกช่วงปีแผน ตัวเลือกปีงบประมาณจะเป็นปีในแผนนั้นทันที
// ยังไม่เลือกแผน ("ทุกแผน") → ไม่แสดงเลขปี ต้องเลือกแผนก่อน
const fiscalYearOptions = computed(() => {
  if (selectedPlanId.value === ALL_PLANS || !activePlan.value) return []

  const years = []
  for (let year = activePlan.value.endYear; year >= activePlan.value.startYear; year -= 1) {
    years.push(year)
  }
  return years
})

const noBudgetSelected = computed(
  () => selectedFiscalYear.value === FISCAL_YEAR_FILTER.UNAPPROVED,
)

const scopeLabel = computed(() => {
  if (selectedPlanId.value === ALL_PLANS) return '(ทุกแผน)'
  return `(ช่วงปีแผน ${planPeriodLabel(activePlan.value)})`
})

const budgetHint = computed(() => {
  if (noBudgetSelected.value) return '(ยังไม่ได้รับอนุมัติงบประมาณ)'
  if (selectedFiscalYear.value) return `(ปี ${selectedFiscalYear.value})`
  if (selectedPlanId.value === ALL_PLANS) return '(ทุกแผน)'
  return `(${planPeriodLabel(activePlan.value)})`
})

const kpiCards = computed(() => {
  const { totalProjects, counts, totalBudget } = stats.value

  return [
    { label: 'โครงการทั้งหมด', value: formatNumber(totalProjects), unit: 'โครงการ' },
    {
      label: STATUS_LABEL[PROJECT_STATUS.PENDING_APPROVAL],
      value: formatNumber(counts[PROJECT_STATUS.PENDING_APPROVAL]),
      unit: 'โครงการ',
      dot: STATUS_DOT[PROJECT_STATUS.PENDING_APPROVAL],
    },
    {
      label: STATUS_LABEL[PROJECT_STATUS.IN_PROGRESS],
      value: formatNumber(counts[PROJECT_STATUS.IN_PROGRESS]),
      unit: 'โครงการ',
      dot: STATUS_DOT[PROJECT_STATUS.IN_PROGRESS],
    },
    {
      label: STATUS_LABEL[PROJECT_STATUS.COMPLETED],
      value: formatNumber(counts[PROJECT_STATUS.COMPLETED]),
      unit: 'โครงการ',
      dot: STATUS_DOT[PROJECT_STATUS.COMPLETED],
    },
    {
      label: STATUS_LABEL[PROJECT_STATUS.CANCELLED],
      value: formatNumber(counts[PROJECT_STATUS.CANCELLED]),
      unit: 'โครงการ',
      dot: STATUS_DOT[PROJECT_STATUS.CANCELLED],
    },
    {
      label: 'งบประมาณรวม',
      value: formatNumber(totalBudget),
      unit: 'บาท',
      hint: budgetHint.value,
      accent: true,
    },
  ]
})

const filteredProjects = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  const filterVillage = villageId.value === '' ? null : Number(villageId.value)

  const list = projects.value.filter((project) => {
    if (filterVillage !== null && project.villageId !== filterVillage) return false
    if (status.value && project.status !== status.value) return false

    if (keyword) {
      if (!matchesProjectSearch(project, keyword)) return false
    }

    return true
  })

  // เรียงตามตัวเลือก: ค่าเริ่มต้น (ยุทธศาสตร์), Ranking, หมู่บ้าน หรือสถานะ
  const sorted = [...list]
  if (sortMode.value === 'ranking') {
    sorted.sort(compareByVillageRanking)
  } else if (sortMode.value === 'village') {
    sorted.sort(compareByVillage)
  } else if (sortMode.value === 'status') {
    sorted.sort((a, b) => {
      const statusDiff =
        (STATUS_SORT_ORDER[a.status] ?? 9) - (STATUS_SORT_ORDER[b.status] ?? 9)
      if (statusDiff !== 0) return statusDiff
      return compareByVillageRanking(a, b)
    })
  } else {
    // ให้โครงการกลุ่มยุทธศาสตร์ "พัฒนาโครงสร้างพื้นฐาน" ขึ้นก่อนเสมอ
    sorted.sort((a, b) => {
      const aFirst = a.strategyName === INFRA_STRATEGY ? 0 : 1
      const bFirst = b.strategyName === INFRA_STRATEGY ? 0 : 1
      return aFirst - bFirst
    })
  }
  return sorted
})

async function loadDashboard() {
  loading.value = true
  error.value = ''

  try {
    const plan = activePlan.value
    const data = await fetchDashboardData({
      planStartYear: plan?.startYear ?? 0,
      planEndYear: plan?.endYear ?? 0,
      fiscalYear: selectedFiscalYear.value,
    })
    projects.value = data.projects
    villages.value = data.villages
  } catch (err) {
    error.value = err.message
    projects.value = []
    villages.value = []
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    planPeriods.value = await fetchPlanPeriods().catch(() => [])

    // ค่าเริ่มต้น = "ทุกแผน" (ไม่ล็อกไว้ที่แผนใดแผนหนึ่ง)
    selectedPlanId.value = ALL_PLANS

    await loadDashboard()
  } catch (err) {
    error.value = err.message
    loading.value = false
  }
})

watch(selectedPlanId, async (value, oldValue) => {
  if (value === oldValue) return
  const hadFiscalYear = selectedFiscalYear.value !== ''
  selectedFiscalYear.value = ''
  page.value = 1
  // ถ้าเคยเลือกปีอยู่ ตัวกรองปีจะโหลดข้อมูลให้เอง
  if (!hadFiscalYear) await loadDashboard()
})

watch(selectedFiscalYear, async () => {
  page.value = 1
  await loadDashboard()
})

watch([villageId, status, search], () => {
  page.value = 1
})

watch(sortMode, () => {
  page.value = 1
})
</script>

<template>
  <section class="text-[#181C1B]">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-[24px] font-semibold leading-[28px]">
        แดชบอร์ดภาพรวมโครงการแผนชุมชน
      </h1>
    </div>

    <p
      v-if="error"
      role="alert"
      class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700"
    >
      <span>โหลดข้อมูลไม่สำเร็จ: {{ error }}</span>
      <button
        type="button"
        class="rounded-[6px] border border-red-300 px-2 py-1 text-[11px] font-medium hover:bg-red-100"
        @click="loadDashboard"
      >
        ลองอีกครั้ง
      </button>
    </p>

    <!-- KPI -->
    <div class="mt-4 grid grid-cols-2 gap-[10px] sm:grid-cols-3 xl:grid-cols-6">
      <template v-if="loading && projects.length === 0">
        <div
          v-for="index in 6"
          :key="index"
          class="h-[92px] animate-pulse rounded-[12px] border border-[#BFC9C3]/50 bg-white"
        />
      </template>
      <template v-else>
        <StatCard v-for="card in kpiCards" :key="card.label" v-bind="card" />
      </template>
    </div>

    <div>
      <FilterBar
        v-model:village-id="villageId"
        v-model:status="status"
        v-model:search="search"
        v-model:plan-period-id="selectedPlanId"
        v-model:fiscal-year="selectedFiscalYear"
        :villages="villages"
        :counts="stats.counts"
        :plan-periods="planPeriods"
        :fiscal-years="fiscalYearOptions"
        class="mt-4"
      />
    </div>

    <section class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white">
      <header class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <div class="flex items-center gap-2">
          <AdminIcon name="table" class="h-4 w-4 text-[#1D5C48]" />
          <h2 class="text-[15px] font-semibold leading-[20px]">
            ทะเบียนโครงการแผนชุมชน {{ scopeLabel }}
          </h2>
        </div>

        <label class="flex items-center gap-2 text-[12px] text-[#505F76]">
          เรียงตาม
          <select
            v-model="sortMode"
            class="h-8 rounded-[7px] border border-[#BFC9C3] bg-white px-2 text-[12px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
          >
            <option v-for="option in sortOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>
      </header>

      <ProjectTable
        v-model:page="page"
        :projects="filteredProjects"
        :page-size="PAGE_SIZE"
      />
    </section>

    <section class="mt-6">
      <h2 class="text-[16px] font-semibold leading-[22px]">
        สรุปสถานะโครงการแผนชุมชน รายหมู่บ้าน
      </h2>
      <p class="mt-[2px] text-[13px] leading-[16px] text-[#505F76]">
        ติดตามการกระจายงบประมาณและความคืบหน้าของโครงการในแต่ละหมู่บ้าน
      </p>

      <div v-if="stats.byVillage.length" class="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <VillageSummaryCard
          v-for="village in stats.byVillage"
          :key="village.id"
          :village="village"
          @select="selectVillage"
        />
      </div>
      <p
        v-else-if="!loading"
        class="mt-3 rounded-[12px] border border-dashed border-[#BFC9C3] bg-white px-4 py-8 text-center text-[14px] text-[#505F76]"
      >
        ยังไม่มีหมู่บ้านที่เปิดใช้งานในระบบ
      </p>
    </section>
  </section>
</template>
