<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { matchesProjectSearch } from '@/shared/utils/projectSearch'
import { compareByRankingThenVillageStatus } from '@/shared/utils/ranking'
import { MANAGE_PAGE_SIZE } from '@/shared/constants/project'
import { PROJECT_STATUS } from '@/shared/constants/status'
import {
  approveProjectBudget,
  cancelProject,
  completeProject,
  confirmDraftProject,
  createProject,
  fetchManageProjects,
  softDeleteProject,
} from '@/services/projects'
import { ALL_PLANS, fetchPlanPeriods } from '@/services/planPeriods'
import { FISCAL_YEAR_FILTER } from '@/shared/constants/project'
import { fetchInfraTypeOptions, fetchStrategyOptions, fetchVillageOptions } from '@/services/lookups'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import CancelProjectDialog from '@/Admin/components/CancelProjectDialog.vue'
import ConfirmDialog from '@/Admin/components/ConfirmDialog.vue'
import CreateProjectModal from '@/Admin/components/CreateProjectModal.vue'
import EmptyState from '@/Admin/components/EmptyState.vue'
import FilterBar from '@/Admin/components/FilterBar.vue'
import PaginationBar from '@/Admin/components/PaginationBar.vue'
import ProjectManageCard from '@/Admin/components/ProjectManageCard.vue'
import StartBlockersDialog from '@/Admin/components/StartBlockersDialog.vue'

const route = useRoute()
const router = useRouter()

const planPeriods = ref([])
const selectedPlanId = ref(ALL_PLANS)
const selectedFiscalYear = ref(FISCAL_YEAR_FILTER.ALL)

const projects = ref([])
const villages = ref([])
const infraTypes = ref([])
const strategies = ref([])
const loading = ref(true)
const error = ref('')

const villageId = ref('')
const status = ref('')
const search = ref('')
const page = ref(1)

const createOpen = ref(false)
const creating = ref(false)
const createError = ref('')

const confirmAction = ref(null) // { type: 'start' | 'complete' | 'delete' | 'confirm' | 'approve', project }
const cancelTarget = ref(null)
const blockers = ref(null) // { project, items }
const busy = ref(false)
const actionError = ref('')

const notice = ref('')
let noticeTimer = null

const activePlan = computed(
  () => planPeriods.value.find((period) => period.id === selectedPlanId.value) ?? null,
)

// ยังไม่เลือกแผน ("ทุกแผน") → ไม่แสดงเลขปี ต้องเลือกแผนก่อน (เหมือนแดชบอร์ด)
const fiscalYearOptions = computed(() => {
  if (selectedPlanId.value === ALL_PLANS || !activePlan.value) return []

  const years = []
  for (let value = activePlan.value.endYear; value >= activePlan.value.startYear; value -= 1) {
    years.push(value)
  }
  return years
})

// โครงการที่ผ่านตัวกรองหมู่บ้าน + คำค้น (ยังไม่กรองสถานะ)
// ใช้เป็นฐานของทั้งตัวเลขบนชิปสถานะและรายการการ์ด
const baseProjects = computed(() => {
  const keyword = search.value.trim().toLowerCase()
  const filterVillage = villageId.value === '' ? null : Number(villageId.value)

  return projects.value.filter((project) => {
    if (filterVillage !== null && project.villageId !== filterVillage) return false
    if (keyword && !matchesProjectSearch(project, keyword)) return false
    return true
  })
})

// ตัวเลขบนชิปสถานะต้องสะท้อนตัวกรองหมู่บ้าน/คำค้น แต่ไม่ขึ้นกับสถานะที่เลือก
const counts = computed(() => {
  const result = {
    [PROJECT_STATUS.DRAFT]: 0,
    [PROJECT_STATUS.PENDING_APPROVAL]: 0,
    [PROJECT_STATUS.BUDGET_APPROVED]: 0,
    [PROJECT_STATUS.IN_PROGRESS]: 0,
    [PROJECT_STATUS.COMPLETED]: 0,
    [PROJECT_STATUS.CANCELLED]: 0,
  }
  for (const project of baseProjects.value) {
    if (result[project.status] !== undefined) result[project.status] += 1
  }
  return result
})

const filteredProjects = computed(() => {
  if (!status.value) return baseProjects.value
  return baseProjects.value.filter((project) => project.status === status.value)
})

// สองกลุ่ม: มีลำดับก่อน (หมู่บ้าน → ลำดับ) แล้วต่อด้วยไม่มีลำดับ (หมู่บ้าน → สถานะ)
const sortedProjects = computed(() =>
  [...filteredProjects.value].sort(compareByRankingThenVillageStatus),
)

const lastPage = computed(() => Math.max(1, Math.ceil(sortedProjects.value.length / MANAGE_PAGE_SIZE)))
const safePage = computed(() => Math.min(Math.max(1, page.value), lastPage.value))

const pagedProjects = computed(() => {
  const start = (safePage.value - 1) * MANAGE_PAGE_SIZE
  return sortedProjects.value.slice(start, start + MANAGE_PAGE_SIZE)
})

watch([villageId, status, search], () => {
  page.value = 1
})

watch(selectedPlanId, async (value, oldValue) => {
  if (value === oldValue) return
  const hadFiscalYear = selectedFiscalYear.value !== ''
  selectedFiscalYear.value = ''
  page.value = 1
  if (!hadFiscalYear) await loadProjects()
})

watch(selectedFiscalYear, async () => {
  page.value = 1
  await loadProjects()
})

watch(
  () => route.query.create,
  (value) => {
    if (value === '1') createOpen.value = true
  },
  { immediate: true },
)

// มาจากการ์ดสรุปหมู่บ้านบนแดชบอร์ด → กรองเฉพาะหมู่บ้านนั้น
watch(
  () => route.query.village,
  (value) => {
    const villageQuery = Array.isArray(value) ? value[0] : value
    villageId.value = villageQuery ? String(villageQuery) : ''
  },
  { immediate: true },
)

function showNotice(message) {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 4000)
}

async function loadProjects() {
  error.value = ''
  try {
    const plan = activePlan.value
    projects.value = await fetchManageProjects({
      planStartYear: plan?.startYear ?? 0,
      planEndYear: plan?.endYear ?? 0,
      fiscalYear: selectedFiscalYear.value,
    })
  } catch (err) {
    error.value = err.message
    projects.value = []
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  if (route.query.create === '1') createOpen.value = true
  if (route.query.created === '1') {
    showNotice('สร้างโครงการเสร็จเรียบร้อยแล้ว')
    const query = { ...route.query }
    delete query.created
    router.replace({ query })
  }
  if (route.query.started === '1') {
    showNotice('เปลี่ยนสถานะโครงการเป็น "กำลังดำเนินการ" เรียบร้อยแล้ว')
    const query = { ...route.query }
    delete query.started
    router.replace({ query })
  }
  if (route.query.confirmed === '1') {
    showNotice('ยืนยันโครงการแล้ว — เปลี่ยนสถานะเป็น "บรรจุแผนพัฒนาท้องถิ่น"')
    const query = { ...route.query }
    delete query.confirmed
    router.replace({ query })
  }

  try {
    const [villageList, infraTypeList, strategyList, periods] = await Promise.all([
      fetchVillageOptions(),
      fetchInfraTypeOptions(),
      fetchStrategyOptions(),
      fetchPlanPeriods().catch(() => []),
    ])
    villages.value = villageList
    infraTypes.value = infraTypeList
    strategies.value = strategyList
    planPeriods.value = periods

    // ค่าเริ่มต้น = "ทุกแผน" (ไม่ล็อกไว้ที่แผนใดแผนหนึ่ง) เหมือนแดชบอร์ด
    selectedPlanId.value = ALL_PLANS
  } catch (err) {
    error.value = err.message
  }

  await loadProjects()
})

onBeforeUnmount(() => {
  if (noticeTimer) clearTimeout(noticeTimer)
})

function openCreate() {
  createError.value = ''
  createOpen.value = true
}

function closeCreate() {
  if (creating.value) return
  createOpen.value = false
  createError.value = ''
  if (route.query.create) {
    const query = { ...route.query }
    delete query.create
    router.replace({ query })
  }
}

async function handleCreate(payload) {
  creating.value = true
  createError.value = ''
  try {
    const created = await createProject(payload)
    createOpen.value = false
    if (route.query.create) {
      const query = { ...route.query }
      delete query.create
      router.replace({ query })
    }
    // ไปหน้าฟอร์ม 3 แท็บเพื่อกรอกข้อมูล
    router.push('/admin/projects/' + created.project_id)
  } catch (err) {
    createError.value = err.message
  } finally {
    creating.value = false
  }
}

function openEdit(project) {
  router.push(`/admin/projects/${project.id}`)
}

function openView(project) {
  router.push(`/admin/projects/${project.id}?mode=view`)
}

function handleStart(project) {
  // เปิดฟอร์มในโหมด "เริ่มดำเนินการ" — ตรวจข้อมูลให้ครบก่อน แล้วค่อยยืนยันเปลี่ยนสถานะ
  router.push({ path: `/admin/projects/${project.id}`, query: { mode: 'start' } })
}

function handleComplete(project) {
  confirmAction.value = { type: 'complete', project }
}

function handleApprove(project) {
  confirmAction.value = { type: 'approve', project }
}

function handleCancel(project) {
  cancelTarget.value = project
  actionError.value = ''
}

function handleDelete(project) {
  confirmAction.value = { type: 'delete', project }
}

function handleConfirmDraft(project) {
  confirmAction.value = { type: 'confirm', project }
}

const confirmText = computed(() => {
  const action = confirmAction.value
  if (!action) return null

  if (action.type === 'start') {
    return {
      title: 'เริ่มดำเนินการโครงการ',
      message: `${action.project.name}\nระบบจะพาไปตรวจสอบข้อมูลก่อนเริ่มดำเนินการ`,
      confirmLabel: 'เริ่มดำเนินการ',
      tone: 'primary',
    }
  }
  if (action.type === 'complete') {
    return {
      title: 'ดำเนินการเสร็จสิ้น',
      message: `${action.project.name}\nระบบจะเปลี่ยนสถานะเป็น "ดำเนินการเสร็จสิ้น" และล็อกข้อมูลแท็บ 1–3`,
      confirmLabel: 'ยืนยันดำเนินการเสร็จสิ้น',
      tone: 'primary',
    }
  }
  if (action.type === 'approve') {
    return {
      title: 'อนุมัติงบประมาณ',
      message: `${action.project.name}\nระบบจะเปลี่ยนสถานะจาก "บรรจุแผนพัฒนาท้องถิ่น" เป็น "อนุมัติงบประมาณ"`,
      confirmLabel: 'ยืนยันอนุมัติงบประมาณ',
      tone: 'primary',
    }
  }
  if (action.type === 'confirm') {
    return {
      title: 'ยืนยันโครงการ',
      message: `${action.project.name}\nระบบจะเปลี่ยนสถานะจาก "ฉบับร่าง" เป็น "บรรจุแผนพัฒนาท้องถิ่น" และเผยแพร่ให้ประชาชนเห็น`,
      confirmLabel: 'ยืนยันโครงการ',
      tone: 'primary',
    }
  }
  return {
    title: 'ลบโครงการ',
    message: `${action.project.name}\nใช้เฉพาะกรณีลงข้อมูลผิด โครงการจะหายจากระบบและประชาชนจะไม่เห็นข้อมูลนี้`,
    confirmLabel: 'ยืนยันลบ',
    tone: 'danger',
  }
})

async function confirmActionRun() {
  const action = confirmAction.value
  if (!action) return

  busy.value = true
  actionError.value = ''
  try {
    if (action.type === 'complete') {
      await completeProject(action.project.id)
      showNotice(`ดำเนินการโครงการ "${action.project.name}" เสร็จสิ้นแล้ว`)
    } else if (action.type === 'approve') {
      await approveProjectBudget(action.project.id)
      showNotice(`อนุมัติงบประมาณโครงการ "${action.project.name}" แล้ว — อยู่ในสถานะอนุมัติงบประมาณ`)
    } else if (action.type === 'confirm') {
      await confirmDraftProject(action.project.id)
      showNotice(`ยืนยันโครงการ "${action.project.name}" แล้ว — อยู่ในสถานะบรรจุแผนพัฒนาท้องถิ่น`)
    } else {
      await softDeleteProject(action.project.id)
      showNotice(`ลบโครงการ "${action.project.name}" แล้ว`)
    }
    confirmAction.value = null
    await loadProjects()
  } catch (err) {
    actionError.value = err.message
    confirmAction.value = null
  } finally {
    busy.value = false
  }
}

async function confirmCancel(reason) {
  busy.value = true
  actionError.value = ''
  try {
    await cancelProject(cancelTarget.value.id, reason)
    showNotice(`ยกเลิกโครงการ "${cancelTarget.value.name}" แล้ว`)
    cancelTarget.value = null
    await loadProjects()
  } catch (err) {
    actionError.value = err.message
  } finally {
    busy.value = false
  }
}

function goToForm(project) {
  blockers.value = null
  router.push(`/admin/projects/${project.id}`)
}
</script>

<template>
  <section class="text-[#181C1B]">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-[20px] font-semibold leading-[28px]">จัดการโครงการ</h1>
        <p class="mt-[2px] text-[11px] leading-[17px] text-[#505F76]">
          บริหารจัดการสถานะ ติดตามความคืบหน้า และควบคุมโครงการโครงสร้างพื้นฐานทุกหมู่บ้าน
        </p>
      </div>

      <div class="flex items-center gap-2">

        <button
          type="button"
          class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[13px] font-medium text-white transition hover:bg-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
          @click="router.push('/admin/projects/new')"
        >
          <AdminIcon name="plus" class="h-4 w-4" />
          สร้างโครงการใหม่
        </button>
      </div>
    </div>

    <p
      v-if="notice"
      role="status"
      class="mt-3 rounded-[8px] border border-[#1D5C48]/30 bg-[#EAF2EE] px-4 py-2 text-[12px] text-[#1D5C48]"
    >
      {{ notice }}
    </p>

    <p
      v-if="error || actionError"
      role="alert"
      class="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-red-200 bg-red-50 px-4 py-2 text-[12px] text-red-700"
    >
      <span>{{ error || actionError }}</span>
      <button
        type="button"
        class="rounded-[6px] border border-red-300 px-2 py-1 text-[11px] hover:bg-red-100"
        @click="loadProjects"
      >
        ลองอีกครั้ง
      </button>
    </p>

    <FilterBar
      v-model:village-id="villageId"
      v-model:status="status"
      v-model:search="search"
      v-model:plan-period-id="selectedPlanId"
      v-model:fiscal-year="selectedFiscalYear"
      :villages="villages"
      :counts="counts"
      :plan-periods="planPeriods"
      :fiscal-years="fiscalYearOptions"
      include-draft
      class="mt-3"
    />

    <div class="mt-3 space-y-3">
      <template v-if="loading">
        <div
          v-for="index in 3"
          :key="index"
          class="h-[150px] animate-pulse rounded-[14px] border border-[#BFC9C3]/50 bg-white"
        />
      </template>

      <template v-else-if="pagedProjects.length">
        <ProjectManageCard
          v-for="project in pagedProjects"
          :key="project.id"
          :project="project"
          @edit="openEdit"
          @view="openView"
          @start="handleStart"
          @complete="handleComplete"
          @confirm="handleConfirmDraft"
          @approve="handleApprove"
          @cancel="handleCancel"
          @delete="handleDelete"
        />
      </template>

      <EmptyState
        v-else-if="projects.length === 0"
        :title="'ยังไม่มีโครงการในระบบ'"
        description="เริ่มสร้างการ์ดโครงการเพื่อให้ประชาชนติดตามความคืบหน้าได้ทันที"
      >
        <button
          type="button"
          class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[12px] font-medium text-white transition hover:bg-[#174C3B]"
          @click="router.push('/admin/projects/new')"
        >
          <AdminIcon name="plus" class="h-4 w-4" />
          สร้างโครงการใหม่
        </button>
      </EmptyState>

      <EmptyState
        v-else
        title="ไม่พบโครงการตามเงื่อนไข"
        description="ลองเปลี่ยนหมู่บ้าน สถานะ หรือคำค้นหา"
      />
    </div>

    <div v-if="!loading && sortedProjects.length" class="mt-3 rounded-[14px] border border-[#BFC9C3]/70 bg-white">
      <PaginationBar
        v-model:page="page"
        :total="sortedProjects.length"
        :page-size="MANAGE_PAGE_SIZE"
        standalone
      />
    </div>

    <!-- Modal สร้างการ์ด -->
    <CreateProjectModal
      v-if="createOpen"
      :villages="villages"
      :infra-types="infraTypes"
      :strategies="strategies"
      :plan-periods="planPeriods"
      :submitting="creating"
      :error="createError"
      @close="closeCreate"
      @submit="handleCreate"
    />

    <!-- ยืนยัน เริ่ม / เสร็จสิ้น / ลบ -->
    <ConfirmDialog
      v-if="confirmAction"
      :title="confirmText.title"
      :message="confirmText.message"
      :confirm-label="confirmText.confirmLabel"
      :tone="confirmText.tone"
      :loading="busy"
      @cancel="confirmAction = null"
      @confirm="confirmActionRun"
    />

    <!-- ยกเลิกโครงการ -->
    <CancelProjectDialog
      v-if="cancelTarget"
      :project-name="cancelTarget.name"
      :loading="busy"
      :error="actionError"
      @cancel="cancelTarget = null"
      @confirm="confirmCancel"
    />

    <!-- ข้อมูลไม่ครบก่อนเริ่มดำเนินการ -->
    <StartBlockersDialog
      v-if="blockers"
      :project-name="blockers.project.name"
      :blockers="blockers.items"
      @close="blockers = null"
      @go-to-form="goToForm(blockers.project)"
    />
  </section>
</template>
