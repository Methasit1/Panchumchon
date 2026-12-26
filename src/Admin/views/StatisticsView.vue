<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { fetchDashboardData } from '@/services/dashboard'
import { ALL_PLANS, fetchPlanPeriods, planPeriodLabel } from '@/services/planPeriods'
import { FISCAL_YEAR_FILTER } from '@/shared/constants/project'
import { PROJECT_STATUS } from '@/shared/constants/status'
import { formatNumber } from '@/shared/utils/format'
import { compareVillageOrder } from '@/shared/utils/village'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import StatCard from '@/Admin/components/StatCard.vue'
import StatusDonutChart from '@/shared/components/charts/StatusDonutChart.vue'
import VerticalBudgetBarChart from '@/shared/components/charts/VerticalBudgetBarChart.vue'

const planPeriods = ref([])
const selectedPlanId = ref(ALL_PLANS)
const selectedFiscalYear = ref(FISCAL_YEAR_FILTER.ALL)

const projects = ref([])
const villages = ref([])
const loading = ref(true)
const error = ref('')

const activePlan = computed(
  () => planPeriods.value.find((p) => p.id === selectedPlanId.value) ?? null,
)

const fiscalYearOptions = computed(() => {
  if (selectedPlanId.value === ALL_PLANS || !activePlan.value) return []
  const years = []
  for (let y = activePlan.value.endYear; y >= activePlan.value.startYear; y -= 1) years.push(y)
  return years
})

const scopeLabel = computed(() => {
  if (selectedPlanId.value === ALL_PLANS) return 'ทุกแผน'
  return `ช่วงปีแผน ${planPeriodLabel(activePlan.value)}`
})

const fiscalYearLabel = computed(() => {
  if (selectedFiscalYear.value === FISCAL_YEAR_FILTER.UNAPPROVED) return 'ยังไม่ได้รับอนุมัติงบประมาณ'
  if (selectedFiscalYear.value) return `ปีงบประมาณ ${selectedFiscalYear.value}`
  return 'ทุกปีงบประมาณ'
})

// เงื่อนไขหลัก: ตัดโครงการสถานะ "ยกเลิก" ออกจากการคำนวณทั้งหมด
const activeProjects = computed(() =>
  projects.value.filter((p) => p.status !== PROJECT_STATUS.CANCELLED),
)

function budgetOf(project) {
  const fy = selectedFiscalYear.value
  // เมื่อเลือกปีงบประมาณเฉพาะเจาะจง ใช้ยอดของปีนั้น (ถ้ามี) เพื่อให้สอดคล้องกับตัวกรอง
  if (fy && fy !== FISCAL_YEAR_FILTER.UNAPPROVED) {
    const byYear = project.budgetYearAmounts || {}
    if (Object.prototype.hasOwnProperty.call(byYear, fy) || Object.prototype.hasOwnProperty.call(byYear, Number(fy))) {
      return Number(byYear[fy] ?? byYear[Number(fy)] ?? 0)
    }
  }
  return Number(project.budget ?? 0)
}

const totalProjects = computed(() => activeProjects.value.length)
const totalBudget = computed(() => activeProjects.value.reduce((sum, p) => sum + budgetOf(p), 0))
const completedCount = computed(() =>
  activeProjects.value.filter((p) => p.status === PROJECT_STATUS.COMPLETED).length,
)
const completionPercent = computed(() => {
  if (!totalProjects.value) return 0
  return Math.round((completedCount.value / totalProjects.value) * 100)
})

const statusCounts = computed(() => ({
  [PROJECT_STATUS.PENDING_APPROVAL]: activeProjects.value.filter((p) => p.status === PROJECT_STATUS.PENDING_APPROVAL).length,
  [PROJECT_STATUS.BUDGET_APPROVED]: activeProjects.value.filter((p) => p.status === PROJECT_STATUS.BUDGET_APPROVED).length,
  [PROJECT_STATUS.IN_PROGRESS]: activeProjects.value.filter((p) => p.status === PROJECT_STATUS.IN_PROGRESS).length,
  [PROJECT_STATUS.COMPLETED]: completedCount.value,
}))

const highlightCards = computed(() => [
  {
    label: 'โครงการทั้งหมด',
    value: formatNumber(totalProjects.value),
    unit: 'โครงการ',
    hint: 'ไม่รวมโครงการที่ยกเลิก',
  },
  {
    label: 'งบประมาณรวม',
    value: formatNumber(totalBudget.value),
    unit: 'บาท',
    hint: fiscalYearLabel.value,
    accent: true,
  },
  {
    label: 'ดำเนินการเสร็จสิ้น',
    value: `${completionPercent.value}%`,
    unit: '',
    hint: `(ดำเนินการเสร็จสิ้น ${formatNumber(completedCount.value)} จาก ${formatNumber(totalProjects.value)} โครงการ)`,
  },
])

function villageDisplayName(v) {
  const name = v.name || v.village_name || 'ไม่ระบุหมู่บ้าน'
  const moo = v.mooNo ?? v.moo_no
  const subdistrict = String(v.subdistrict ?? '').trim()
  const base = moo == null || moo === '' ? name : `หมู่ที่ ${moo} ${name}`
  return subdistrict ? `${base} ต.${subdistrict}` : base
}

const budgetByFiscalYear = computed(() => {
  const map = new Map()
  for (const p of activeProjects.value) {
    const entries = Object.entries(p.budgetYearAmounts || {})
      .filter(([, amt]) => Number(amt) > 0)

    if (entries.length > 0) {
      const selectedFy = selectedFiscalYear.value
      for (const [year, amt] of entries) {
        if (selectedFy && selectedFy !== FISCAL_YEAR_FILTER.UNAPPROVED && String(year) !== String(selectedFy)) continue
        const row = map.get(String(year)) || { label: String(year), value: 0, count: 0 }
        row.value += Number(amt || 0)
        row.count += 1
        map.set(String(year), row)
      }
    } else {
      const amount = budgetOf(p)
      if (amount > 0) {
        const label = 'ไม่ระบุปี'
        const row = map.get(label) || { label, value: 0, count: 0 }
        row.value += amount
        row.count += 1
        map.set(label, row)
      }
    }
  }
  return [...map.values()].sort((a, b) => {
    if (a.label === 'ไม่ระบุปี') return 1
    if (b.label === 'ไม่ระบุปี') return -1
    return Number(a.label) - Number(b.label)
  })
})

const villageRows = computed(() => {
  const map = new Map()
  for (const v of villages.value) {
    map.set(v.village_id, {
      id: v.village_id,
      name: v.village_name || '',
      label: villageDisplayName(v),
      mooNo: Number(v.moo_no ?? 999),
      subdistrict: String(v.subdistrict ?? '').trim(),
      total: 0,
      completed: 0,
      budget: 0,
    })
  }
  for (const p of activeProjects.value) {
    const key = p.villageId
    if (!map.has(key)) {
      const sub = String(p.subdistrict ?? '').trim()
      const baseLabel =
        p.mooNo != null ? `หมู่ที่ ${p.mooNo} ${p.villageName || ''}`.trim() : (p.villageName || 'ไม่ระบุหมู่บ้าน')
      map.set(key, {
        id: key,
        name: p.villageName || '',
        label: sub ? `${baseLabel} ต.${sub}` : baseLabel,
        mooNo: Number(p.mooNo ?? 999),
        subdistrict: sub,
        total: 0,
        completed: 0,
        budget: 0,
      })
    }
    const row = map.get(key)
    row.total += 1
    if (p.status === PROJECT_STATUS.COMPLETED) row.completed += 1
    row.budget += budgetOf(p)
  }
  return [...map.values()]
    .filter((r) => r.total > 0 || r.budget > 0)
    .sort((a, b) => compareVillageOrder(a, b))
    .map((r) => ({
      ...r,
      percent: r.total ? Math.round((r.completed / r.total) * 100) : 0,
    }))
})

async function load() {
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
    error.value = err.message || String(err)
    projects.value = []
    villages.value = []
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    planPeriods.value = await fetchPlanPeriods().catch(() => [])
    selectedPlanId.value = ALL_PLANS
  } catch (err) {
    error.value = err.message || String(err)
  }
  await load()
})

watch(selectedPlanId, async (value, oldValue) => {
  if (value === oldValue) return
  const hadFiscalYear = selectedFiscalYear.value !== FISCAL_YEAR_FILTER.ALL
  selectedFiscalYear.value = FISCAL_YEAR_FILTER.ALL
  if (!hadFiscalYear) await load()
})

watch(selectedFiscalYear, async () => {
  await load()
})
</script>

<template>
  <section class="text-[#181C1B]">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-[24px] font-semibold leading-[30px]">
          สถิติและภาพรวมโครงการแผนชุมชน
        </h1>
        <p class="mt-1 text-[13px] leading-[18px] text-[#505F76]">
          ภาพรวมสำหรับผู้บริหาร (ไม่รวมโครงการที่ยกเลิก)
        </p>
      </div>
    </div>

    <!-- ตัวกรอง -->
    <div class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white px-4 py-3">
      <div class="flex flex-wrap items-center gap-3">
        <span class="text-[13px] font-medium text-[#181C1B]">ตัวกรอง:</span>

        <label class="flex items-center gap-2 text-[13px] text-[#505F76]">
          <span>ช่วงปีแผน</span>
          <div class="relative">
            <select
              v-model="selectedPlanId"
              class="h-9 min-w-[150px] appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
            >
              <option :value="ALL_PLANS">ทุกแผน</option>
              <option v-for="p in planPeriods" :key="p.id" :value="p.id">
                {{ planPeriodLabel(p) }}
              </option>
            </select>
            <AdminIcon name="chevron-down" class="pointer-events-none absolute right-2 top-[9px] h-4 w-4 text-[#505F76]" />
          </div>
        </label>

        <label class="flex items-center gap-2 text-[13px] text-[#505F76]">
          <span>ปีงบประมาณ</span>
          <div class="relative">
            <select
              v-model="selectedFiscalYear"
              class="h-9 min-w-[190px] appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
            >
              <option :value="FISCAL_YEAR_FILTER.ALL">ทุกปีงบประมาณ</option>
              <option :value="FISCAL_YEAR_FILTER.UNAPPROVED">ยังไม่ได้รับอนุมัติงบประมาณ</option>
              <option v-for="y in fiscalYearOptions" :key="y" :value="y">{{ y }}</option>
            </select>
            <AdminIcon name="chevron-down" class="pointer-events-none absolute right-2 top-[9px] h-4 w-4 text-[#505F76]" />
          </div>
        </label>

        <p class="ml-auto text-[12px] text-[#707974]">
          {{ scopeLabel }} · {{ fiscalYearLabel }}
        </p>
      </div>
    </div>

    <p
      v-if="error"
      role="alert"
      class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700"
    >
      <span>โหลดข้อมูลไม่สำเร็จ: {{ error }}</span>
      <button type="button" class="rounded-[6px] border border-red-300 px-2 py-1 text-[11px] font-medium hover:bg-red-100" @click="load">
        ลองอีกครั้ง
      </button>
    </p>

    <!-- การ์ดสรุป 3 ใบ -->
    <div class="mt-4 grid grid-cols-1 gap-[10px] sm:grid-cols-3">
      <template v-if="loading && projects.length === 0">
        <div v-for="i in 3" :key="i" class="h-[110px] animate-pulse rounded-[12px] border border-[#BFC9C3]/50 bg-white" />
      </template>
      <template v-else>
        <StatCard v-for="card in highlightCards" :key="card.label" v-bind="card" />
      </template>
    </div>

    <!-- กราฟ 2 คอลัมน์ -->
    <div class="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-2">
      <article class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-4">
        <header class="mb-3">
          <h2 class="text-[15px] font-semibold leading-[20px] text-[#181C1B]">สัดส่วนสถานะโครงการ</h2>
          <p class="mt-1 text-[12px] text-[#707974]">ไม่รวมโครงการที่ยกเลิก</p>
        </header>
        <div class="py-2">
          <StatusDonutChart :counts="statusCounts" :completion-percent="completionPercent" />
        </div>
      </article>

      <article class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-4">
        <header class="mb-3">
          <h2 class="text-[15px] font-semibold leading-[20px] text-[#181C1B]">งบประมาณแยกตามปีงบประมาณ (บาท)</h2>
          <p class="mt-1 text-[12px] text-[#707974]">เรียงตามปี พ.ศ. (แกน Y หน่วยล้าน)</p>
        </header>
        <VerticalBudgetBarChart :items="budgetByFiscalYear" value-label="บาท" color="var(--brand-accent)" />
      </article>
    </div>

    <!-- ตารางสรุปรายหมู่บ้าน -->
    <section class="mt-5 rounded-[14px] border border-[#BFC9C3]/70 bg-white">
      <header class="border-b border-[#E3E8E5] px-4 py-4">
        <h2 class="text-[15px] font-semibold leading-[20px] text-[#181C1B]">สรุปงบประมาณและความคืบหน้า รายหมู่บ้าน</h2>
        <p class="mt-1 text-[12px] text-[#707974]">เรียงตามเลขหมู่ที่ (ไม่รวมโครงการที่ยกเลิก)</p>
      </header>

      <div class="overflow-x-auto">
        <table class="min-w-full border-collapse text-[13px]">
          <thead>
            <tr class="border-b border-[#E3E8E5] bg-[#F8FAF9] text-left text-[#505F76]">
              <th class="px-4 py-3 font-medium">หมู่บ้าน</th>
              <th class="px-4 py-3 font-medium text-right">จำนวนโครงการ</th>
              <th class="px-4 py-3 font-medium text-right">งบประมาณรวม (บาท)</th>
              <th class="px-4 py-3 font-medium">ความคืบหน้า</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="loading && projects.length === 0">
              <td colspan="4" class="px-4 py-10 text-center text-[13px] text-[#707974]">กำลังโหลดข้อมูล...</td>
            </tr>
            <tr v-else-if="villageRows.length === 0">
              <td colspan="4" class="px-4 py-10 text-center text-[13px] text-[#707974]">ไม่มีข้อมูลในช่วงเวลาที่เลือก</td>
            </tr>
            <tr
              v-for="row in villageRows"
              :key="row.id ?? row.label"
              class="border-b border-[#EDF1EF] last:border-b-0 hover:bg-[#FAFCFB]"
            >
              <td class="px-4 py-3 text-[#181C1B]">{{ row.label }}</td>
              <td class="px-4 py-3 text-right tabular-nums text-[#181C1B]">{{ formatNumber(row.total) }}</td>
              <td class="px-4 py-3 text-right tabular-nums text-[#181C1B]">{{ formatNumber(row.budget) }}</td>
              <td class="px-4 py-3">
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
    </section>
  </section>
</template>
