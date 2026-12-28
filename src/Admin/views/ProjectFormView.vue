<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { buildProposedYearOptions, currentBuddhistYear } from '@/shared/utils/buddhistYear'
import { formatThaiDateTime } from '@/shared/utils/thaiDate'
import { previewKind } from '@/shared/utils/file'
import { PROJECT_STATUS } from '@/shared/constants/status'
import { villageFullLabel } from '@/shared/utils/village'

import {
  addProjectNote,
  confirmDraftProject,
  createProject,
  deleteProjectAttachment,
  fetchProject,
  getAttachmentSignedUrl,
  setProjectAgencies,
  setProjectExternalAgencies,
  setProjectExternalFundingSources,
  setProjectFundingSources,
  startProject,
  updateProjectCore,
  uploadProjectAttachment,
  upsertProjectBudgetYears,
  upsertProjectLocationBudget,
  upsertProjectPlan,
} from '@/services/projects'
import {
  LEGACY_PLAN_ID,
  fetchPlanPeriods,
} from '@/services/planPeriods'
import {
  fetchAgencyOptions,
  fetchDocTypeOptions,
  fetchFundingSourceOptions,
  fetchInfraTypeOptions,
  fetchStrategyOptions,
  fetchVillageOptions,
} from '@/services/lookups'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import ConfirmDialog from '@/Admin/components/ConfirmDialog.vue'
import EmptyState from '@/Admin/components/EmptyState.vue'
import LocationPickerMap from '@/Admin/components/LocationPickerMap.vue'
import ProjectDocumentView from '@/Admin/components/ProjectDocumentView.vue'
import StatusBadge from '@/Admin/components/StatusBadge.vue'

const route = useRoute()
const router = useRouter()

const isCreateMode = computed(
  () => route.name === 'admin-project-create' || route.params.projectId === 'new' || !route.params.projectId,
)
const projectId = computed(() => (isCreateMode.value ? null : Number(route.params.projectId)))

// โหมดของฟอร์ม: create | edit | start | view
const mode = computed(() => {
  if (isCreateMode.value) return 'create'
  if (route.query.mode === 'start') return 'start'
  if (route.query.mode === 'view') return 'view'
  return 'edit'
})
const isStartMode = computed(() => mode.value === 'start')
const isViewMode = computed(() => mode.value === 'view')

const project = ref(null)
const loading = ref(true)
const error = ref('')
const saving = ref(false)
const saveMessage = ref('')
const saveError = ref('')
const toast = ref('')
const toastType = ref('success')
const previewModal = ref(null)
const confirmStart = ref(false)
const starting = ref(false)
const confirmDraft = ref(false)
const confirmingDraft = ref(false)
const confirmSaveProject = ref(false)
const confirmCreateProject = ref(false)
let toastTimer = null
let saveTimer = null

const activeTab = ref('core')

const villages = ref([])
const infraTypes = ref([])
const agencies = ref([])
const strategies = ref([])
const fundingSources = ref([])
const docTypes = ref([])

// ช่วงปีแผนมาจากข้อมูลพื้นฐาน (plan_period) — ใช้ dropdown เดียวแทนการกรอก 2 ช่อง
const planPeriods = ref([])
const selectedPlanPeriodId = ref('')
const legacyPlan = ref(null)

const activePlanPeriods = computed(() => planPeriods.value.filter((period) => period.isActive !== false))

const hasPlanPeriods = computed(() => activePlanPeriods.value.length > 0)

const activePlanPeriod = computed(() => {
  if (selectedPlanPeriodId.value === LEGACY_PLAN_ID) return legacyPlan.value
  return (
    planPeriods.value.find((period) => String(period.id) === String(selectedPlanPeriodId.value)) ??
    null
  )
})

const planPeriodOptions = computed(() => {
  const list = [...activePlanPeriods.value]
  const legacy = legacyPlan.value
  if (
    legacy &&
    !list.some(
      (period) => period.startYear === legacy.startYear && period.endYear === legacy.endYear,
    )
  ) {
    list.push(legacy)
  }
  return list
})

const tabItems = [
  { key: 'core', label: '1. ข้อมูลโครงการ' },
  { key: 'location', label: '2. พื้นที่และงบประมาณ' },
  { key: 'plan', label: '3. แผนการดำเนินงาน' },
  { key: 'notes', label: '4. หมายเหตุ' },
]

const activeTabIndex = computed(() => Math.max(0, tabItems.findIndex((tab) => tab.key === activeTab.value)))
const isLastTab = computed(() => activeTabIndex.value === tabItems.length - 1)

// State เดียวของทั้ง 4 แท็บ — สลับแท็บแล้วข้อมูลไม่หาย
const coreForm = reactive({
  name: '',
  villageId: '',
  ranking: '',
  infraTypeId: '',
  objective: '',
  purpose: '',
  structureStatus: 'ใช้งานได้ปกติ',
  planYear: currentBuddhistYear(),
  planEndYear: currentBuddhistYear() + 4,
  proposedYear: String(currentBuddhistYear()),
  strategyId: '',
})

// dropdown ปีที่เสนอแผน — default ปีปัจจุบัน, ตัวเลือกเลื่อนตามปีปัจจุบันอัตโนมัติ
const proposedYearOptions = computed(() =>
  buildProposedYearOptions({
    planPeriods: planPeriods.value,
    currentValue: coreForm.proposedYear,
  }),
)

const locationForm = reactive({
  latitude: '',
  longitude: '',
  locationText: '',
  budgetAmount: 0,
  fiscalYear: '',
  budgetYears: [],
  budgetYearAmounts: {},
  fundingSourceIds: [],
  externalFundingSources: [],
})

const planForm = reactive({
  plannedStart: '',
  plannedEnd: '',
  actualStart: '',
  actualEnd: '',
  mainAgencyId: '',
  internalAgencyIds: [],
  externalAgencyIds: [],
  externalAgencies: [],
})

const externalFundingInput = ref('')
const externalFundingError = ref('')
const externalAgencyInput = ref('')
const externalAgencyError = ref('')

const noteForm = reactive({ content: '' })
const noteSaving = ref(false)
const noteError = ref('')
// หมายเหตุที่ยังไม่ถูกบันทึก (ใช้เฉพาะโหมดสร้างใหม่ — บันทึกพร้อมการสร้างการ์ด)
const stagedNotes = ref([])

// เก็บ id หลังสร้างการ์ดสำเร็จ เพื่อกันสร้างโครงการซ้ำถ้าบันทึกส่วนย่อยพังกลางทาง
const createdProjectId = ref(null)



const stagedFiles = ref([])
const showInput = reactive({ doc: true, before: true, after: true })
const attachmentSaving = ref(false)
const attachmentDeleting = ref(false)
const attachmentError = ref('')

const budgetYearOptions = computed(() => {
  const start = Number(coreForm.planYear) || currentBuddhistYear()
  const end = Number(coreForm.planEndYear) || start
  const years = []
  for (let y = Math.min(start, end); y <= Math.max(start, end); y++) years.push(y)
  if (!years.length) years.push(start)
  return years
})

const isLocked = computed(
  () =>
    !isCreateMode.value &&
    (project.value?.status === PROJECT_STATUS.COMPLETED || project.value?.status === PROJECT_STATUS.CANCELLED),
)
const isCompleted = computed(() => !isCreateMode.value && project.value?.status === PROJECT_STATUS.COMPLETED)
const isDraft = computed(
  () => !isCreateMode.value && project.value?.status === PROJECT_STATUS.DRAFT,
)
const isReadOnly = computed(() => isViewMode.value || isLocked.value)

const pageTitle = computed(() => {
  if (isCreateMode.value) return 'สร้างการ์ดโครงการใหม่'
  if (isStartMode.value) return 'ตรวจสอบข้อมูลก่อนเริ่มดำเนินการ'
  if (isViewMode.value) return project.value?.name ?? 'รายละเอียดโครงการ'
  return 'แก้ไขข้อมูลโครงการ'
})

const primaryLabel = computed(() => {
  if (isCreateMode.value) return isLastTab.value ? 'บันทึกและสร้างการ์ด' : 'ถัดไป'
  if (isStartMode.value) return 'บันทึกและเริ่มดำเนินการ'
  return 'บันทึกการเปลี่ยนแปลง'
})

// Error รายช่องของแท็บ 1 (แสดงใต้ช่องนั้น ไม่รวมเป็นข้อความเดียว)
const coreFieldErrors = reactive({
  name: '',
  villageId: '',
  ranking: '',
  infraTypeId: '',
  objective: '',
  purpose: '',
  strategyId: '',
  planPeriodId: '',
  planYear: '',
  planEndYear: '',
})

const planFieldErrors = reactive({ plannedEnd: '' })

// Error รายช่องของแท็บ 2 — บังคับทั้งโหมดสร้างใหม่และแก้ไข
const locationFieldErrors = reactive({
  budgetAmount: '',
  budgetYearAmounts: '',
  budgetYears: '',
  fundingSourceIds: '',
  gps: '',
})

// แท็บ 2 เปิดได้เมื่อแท็บ 1 ครบ; แท็บ 3–4 ต้องรอทั้งแท็บ 1 และ 2
function isTabDisabled(tabKey) {
  if (isReadOnly.value) return false
  if (tabKey === 'core') return false

  const coreInvalid = coreErrors().length > 0
  if (tabKey === 'location') return coreInvalid
  return coreInvalid || locationErrors().length > 0
}

// กฎของแท็บ 1 — ใช้ร่วมกันทั้งการแสดง error รายช่องและการเช็คก่อนข้ามแท็บ
function coreFieldMessages() {
  const start = Number(coreForm.planYear)
  const end = Number(coreForm.planEndYear)

  return {
    name: coreForm.name.trim() ? '' : 'กรุณากรอกชื่อโครงการ',
    villageId: !isCreateMode.value || coreForm.villageId ? '' : 'กรุณาเลือกหมู่บ้าน',
    ranking: (() => {
      const text = String(coreForm.ranking ?? '').trim()
      if (!text) return ''
      const value = Number(text)
      return Number.isInteger(value) && value >= 1 && value <= 10
        ? ''
        : 'ลำดับต้องเป็นเลข 1–10'
    })(),
    infraTypeId: coreForm.infraTypeId ? '' : 'กรุณาเลือกประเภทโครงสร้างพื้นฐาน',
    objective: coreForm.objective.trim() ? '' : 'กรุณากรอกปัญหา/ความต้องการ',
    purpose: coreForm.purpose.trim() ? '' : 'กรุณากรอกวัตถุประสงค์',
    strategyId: coreForm.strategyId ? '' : 'กรุณาเลือกยุทธศาสตร์',
    planPeriodId: selectedPlanPeriodId.value ? '' : 'กรุณาเลือกช่วงปีแผน',
    planYear: start ? '' : 'กรุณาเลือกช่วงปีแผน',
    planEndYear: !end
      ? 'กรุณาระบุปีสิ้นสุดของแผน'
      : start && end < start
        ? 'ปีสิ้นสุดต้องไม่น้อยกว่าปีเริ่มต้น'
        : '',
  }
}

function validateCoreFields() {
  Object.assign(coreFieldErrors, coreFieldMessages())
  return !Object.values(coreFieldErrors).some(Boolean)
}

function coreErrors() {
  return Object.values(coreFieldMessages()).filter(Boolean)
}

function clearCoreError(field) {
  coreFieldErrors[field] = ''
}

// ช่องลำดับรับเฉพาะเลข 1–10 (เว้นว่างได้ = ไม่ระบุลำดับ)
// คืน null เมื่อค่าที่พิมพ์ไม่ถูกต้อง เพื่อคงค่าเดิมไว้
function sanitizeRanking(raw) {
  const text = String(raw ?? '')
  if (text.includes('-')) return null // ไม่รับค่าติดลบ
  const digits = text.replace(/\D/g, '')
  if (!digits) return ''
  const value = Number(digits)
  if (!Number.isInteger(value) || value < 1 || value > 10) return null
  return String(value)
}

function onRankingInput(event) {
  const next = sanitizeRanking(event.target?.value)
  const value = next === null ? String(coreForm.ranking ?? '') : next
  coreForm.ranking = value
  if (event.target && event.target.value !== value) event.target.value = value
  clearCoreError('ranking')
}



// กฎของแท็บ 2 — งบประมาณ, ปีงบประมาณ และแหล่งเงิน "ไม่บังคับ" ทั้งหมด (กันแค่ค่าติดลบ)
function locationFieldMessages() {
  const amountText = String(locationForm.budgetAmount ?? '').trim()
  const amountFilled = amountText !== '' && Number.isFinite(Number(amountText))
  const amountNegative = amountFilled && Number(amountText) < 0

  const hasNegativeYearAmount = locationForm.budgetYears.some((year) => {
    const yearText = String(locationForm.budgetYearAmounts[year] ?? '').trim()
    return yearText !== '' && Number.isFinite(Number(yearText)) && Number(yearText) < 0
  })

  return {
    budgetAmount: amountNegative ? 'งบประมาณรวมต้องไม่ติดลบ' : '',
    budgetYearAmounts: hasNegativeYearAmount ? 'จำนวนเงินของปีที่เลือกต้องไม่ติดลบ' : '',
    budgetYears: '',
    fundingSourceIds: '',
    gps: '',
  }
}

function locationErrors() {
  return Object.values(locationFieldMessages()).filter(Boolean)
}

function validateLocationFields() {
  Object.assign(locationFieldErrors, locationFieldMessages())
  return !Object.values(locationFieldErrors).some(Boolean)
}

function clearLocationError(field) {
  locationFieldErrors[field] = ''
}

// แท็บ 3–4 ไม่บังคับ — ตรวจแค่ความสอดคล้องของวันที่ถ้ากรอกทั้งคู่
function validateOptionalPlanFields() {
  planFieldErrors.plannedEnd =
    planForm.plannedStart && planForm.plannedEnd && planForm.plannedEnd < planForm.plannedStart
      ? 'วันที่คาดว่าจะสิ้นสุดต้องไม่น้อยกว่าวันที่เริ่ม'
      : ''
  return !planFieldErrors.plannedEnd
}

function validateFormBeforeSave() {
  if (!validateCoreFields()) {
    activeTab.value = 'core'
    return false
  }
  if (!validateLocationFields()) {
    activeTab.value = 'location'
    return false
  }
  if (!validateOptionalPlanFields()) {
    activeTab.value = 'plan'
    return false
  }
  return true
}

// ยืนยันฉบับร่าง: บังคับเฉพาะข้อมูลหลัก แต่ยังกันค่าที่ผิดรูปแบบ (งบติดลบ/GPS/วันที่สลับ)
function validateDraftValues() {
  const messages = locationFieldMessages()
  locationFieldErrors.budgetAmount =
    messages.budgetAmount === 'งบประมาณรวมต้องไม่ติดลบ' ? messages.budgetAmount : ''
  locationFieldErrors.budgetYearAmounts = messages.budgetYearAmounts
  locationFieldErrors.gps = messages.gps

  if (
    locationFieldErrors.budgetAmount ||
    locationFieldErrors.budgetYearAmounts ||
    locationFieldErrors.gps
  ) {
    activeTab.value = 'location'
    return false
  }

  if (!validateOptionalPlanFields()) {
    activeTab.value = 'plan'
    return false
  }

  return true
}

async function loadLookups() {
  try {
    const [villageList, infraTypeList, agencyList, strategyList, fundingList, docTypeList, periods] =
      await Promise.all([
        fetchVillageOptions(),
        fetchInfraTypeOptions(),
        fetchAgencyOptions(),
        fetchStrategyOptions(),
        fetchFundingSourceOptions(),
        fetchDocTypeOptions(),
        fetchPlanPeriods().catch(() => []),
      ])
    villages.value = villageList
    infraTypes.value = infraTypeList
    agencies.value = agencyList
    strategies.value = strategyList
    fundingSources.value = fundingList
    docTypes.value = docTypeList
    planPeriods.value = periods
  } catch (err) {
    console.error('loadLookups error:', err)
    error.value = err.message
  }
}

async function loadProject() {
  if (isCreateMode.value) {
    loading.value = false
    return
  }

  loading.value = true
  error.value = ''
  // มี project_id จริงแล้ว → ไม่ต้องใช้ id ที่เพิ่งสร้างอีก
  createdProjectId.value = null
  try {
    const data = await fetchProject(projectId.value)    // เตรียม signed URL ล่วงหน้าเพื่อให้ปุ่มดูตัวอย่างทำงานได้ทันที
    if (data.attachments?.length) {
      await Promise.all(
        data.attachments.map(async (att) => {
          try {
            att.previewUrl = await getAttachmentSignedUrl(att.filePath)
          } catch (e) {
            att.previewUrl = ''
          }
        }),
      )
    }
    project.value = data

    coreForm.name = data.name ?? ''
    coreForm.villageId = data.villageId ? String(data.villageId) : ''
    coreForm.ranking = data.ranking == null ? '' : String(data.ranking)
    coreForm.infraTypeId = data.infraTypeId ? String(data.infraTypeId) : ''
    coreForm.objective = data.objective ?? ''
    coreForm.purpose = data.purpose ?? ''
    coreForm.structureStatus = data.structureStatus ?? 'ใช้งานได้ปกติ'
    coreForm.planYear = data.planYear ?? currentBuddhistYear()
    coreForm.planEndYear = data.planEndYear ?? (data.planYear ? data.planYear + 4 : currentBuddhistYear())
    coreForm.proposedYear =
      data.proposedYear == null ? String(currentBuddhistYear()) : String(data.proposedYear)
    coreForm.strategyId = data.strategyId ? String(data.strategyId) : ''

    // จับคู่ช่วงปีแผน: ถ้ามี planPeriodId ให้ใช้ก่อน
    if (data.planPeriodId != null) {
      const byId = planPeriods.value.find((p) => String(p.id) === String(data.planPeriodId))
      if (byId) {
        selectedPlanPeriodId.value = String(byId.id)
        legacyPlan.value = null
      } else {
        // period อาจถูกลบหรือไม่อยู่ใน list
        selectedPlanPeriodId.value = String(data.planPeriodId)
        legacyPlan.value = {
          id: LEGACY_PLAN_ID,
          startYear: Number(coreForm.planYear),
          endYear: Number(coreForm.planEndYear),
          label: `${coreForm.planYear}–${coreForm.planEndYear} (ค่าเดิม)`,
        }
      }
    } else {
      const matchedPeriod = planPeriods.value.find(
        (period) =>
          period.startYear === Number(coreForm.planYear) &&
          period.endYear === Number(coreForm.planEndYear),
      )
      if (matchedPeriod) {
        selectedPlanPeriodId.value = String(matchedPeriod.id)
        legacyPlan.value = null
      } else if (coreForm.planYear) {
        legacyPlan.value = {
          id: LEGACY_PLAN_ID,
          startYear: Number(coreForm.planYear),
          endYear: Number(coreForm.planEndYear),
          label: `${coreForm.planYear}–${coreForm.planEndYear} (ค่าเดิม)`,
        }
        selectedPlanPeriodId.value = LEGACY_PLAN_ID
      } else {
        selectedPlanPeriodId.value = ''
        legacyPlan.value = null
      }
    }

    locationForm.latitude = data.location?.latitude ?? ''
    locationForm.longitude = data.location?.longitude ?? ''
    locationForm.locationText = data.location?.text ?? ''
    locationForm.budgetAmount = data.budget ?? ''
    locationForm.fiscalYear = data.location?.fiscalYear ?? ''
    locationForm.budgetYears = (data.budgetYears ?? []).slice()
    locationForm.budgetYearAmounts = { ...(data.budgetYearAmounts ?? {}) }
    locationForm.fundingSourceIds = (data.fundingSourceIds ?? []).map(String)
    locationForm.externalFundingSources = (data.externalFundingSources ?? []).filter(Boolean)

    // ซิงก์ช่องวางพิกัดกับค่าที่บันทึกไว้ เพื่อไม่ให้ค่าที่เห็นกับค่าที่บันทึกไม่ตรงกัน


    planForm.plannedStart = data.plan?.plannedStart ?? ''
    planForm.plannedEnd = data.plan?.plannedEnd ?? ''
    planForm.actualStart = data.plan?.actualStart ?? ''
    planForm.actualEnd = data.plan?.actualEnd ?? ''
    // หน่วยงานหลักเก็บแยกจากรายการรอง — ถ้าไม่มีแถว MAIN ให้คงเป็น "ไม่เลือก"
    const main = (data.agencies ?? []).find((a) => a.role === 'MAIN')
    planForm.mainAgencyId = main ? String(main.id) : ''
    // หน่วยงานภายใน (OPTH) ที่ไม่ใช่ MAIN ยังคงเก็บไว้ ไม่ให้หลุดตอนบันทึก
    planForm.internalAgencyIds = (data.agencies ?? [])
      .filter((a) => a.role !== 'MAIN' && a.type !== 'EXTERNAL')
      .map((a) => a.id)

    // หน่วยงานภายนอกจากข้อมูลพื้นฐาน (master) — ใช้ checkbox เหมือนเดิม
    planForm.externalAgencyIds = (data.agencies ?? [])
      .filter((a) => a.role !== 'MAIN' && a.type === 'EXTERNAL')
      .map((a) => a.id)

    // หน่วยงานภายนอกที่พิมพ์เองรายโครงการ (ไม่ fallback จาก master แล้ว เพื่อไม่ให้ซ้ำ)
    planForm.externalAgencies = (data.externalAgencies ?? []).filter(Boolean)

    // ล้าง error ค้างจากฟอร์มก่อนหน้า
    Object.keys(coreFieldErrors).forEach((key) => {
      coreFieldErrors[key] = ''
    })
    Object.keys(locationFieldErrors).forEach((key) => {
      locationFieldErrors[key] = ''
    })
    planFieldErrors.plannedEnd = ''

    const hasDoc = (data.attachments || []).some((a) => !/ก่อนทำ|หลังทำ/.test(a.docTypeName))
    const hasBefore = (data.attachments || []).some((a) => /ก่อนทำ/.test(a.docTypeName))
    const hasAfter = (data.attachments || []).some((a) => /หลังทำ/.test(a.docTypeName))
    showInput.doc = !hasDoc && !stagedFiles.value.some((sf) => sf.group === 'doc')
    showInput.before = !hasBefore && !stagedFiles.value.some((sf) => sf.group === 'before')
    showInput.after = !hasAfter && !stagedFiles.value.some((sf) => sf.group === 'after')
  } catch (err) {
    error.value = err.message
    project.value = null
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await loadLookups()
  if (isCreateMode.value) {
    project.value = {
      name: '',
      code: '',
      status: PROJECT_STATUS.DRAFT,
      villageName: '',
      mooNo: '',
      subdistrict: '',
      typeName: '',
      strategyName: '',
      attachments: [],
      notes: [],
    }
    applyDefaultPlanPeriod()
    loading.value = false
  } else {
    await loadProject()
  }
})

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer)
  if (toastTimer) clearTimeout(toastTimer)
})

watch(activeTab, (tab) => {
  if (!isTabDisabled(tab)) return
  activeTab.value = coreErrors().length > 0 ? 'core' : 'location'
})

function showSaveMessage(message, isError = false) {
  if (isError) {
    saveError.value = message
    saveMessage.value = ''
    toastType.value = 'error'
  } else {
    saveMessage.value = message
    saveError.value = ''
    toastType.value = 'success'
  }
  toast.value = message
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveMessage.value = ''
    saveError.value = ''
  }, 4000)
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 4000)
  try {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (e) {}
}

// เลือกช่วงปีแผนเริ่มต้น: ช่วงที่มีปีปัจจุบันอยู่ ถ้าไม่มีให้ใช้ช่วงล่าสุด
function applyDefaultPlanPeriod() {
  if (!planPeriods.value.length) return

  const year = currentBuddhistYear()
  const current = planPeriods.value.find(
    (period) => year >= period.startYear && year <= period.endYear,
  )
  const period = current ?? planPeriods.value[0]

  selectedPlanPeriodId.value = String(period.id)
  coreForm.planYear = period.startYear
  coreForm.planEndYear = period.endYear
}

function clearPlanErrors() {
  clearCoreError('planPeriodId')
  clearCoreError('planYear')
  clearCoreError('planEndYear')
}

// เปลี่ยนช่วงปีแผน → ตัดปีงบประมาณที่อยู่นอกช่วงออกและลบจำนวนเงินของปีนั้น
function onPlanPeriodChange() {
  clearPlanErrors()

  const period = activePlanPeriod.value
  if (!period) return

  coreForm.planYear = period.startYear
  coreForm.planEndYear = period.endYear

  // ตัวเลือก "(ค่าเดิม)" ต้องคงปีเดิมไว้ ไม่ตัดข้อมูลของผู้ใช้
  if (selectedPlanPeriodId.value === LEGACY_PLAN_ID) return

  const startYear = period.startYear
  const endYear = period.endYear
  const removed = locationForm.budgetYears.filter(
    (year) => Number(year) < startYear || Number(year) > endYear,
  )

  if (!removed.length) return

  locationForm.budgetYears = locationForm.budgetYears.filter(
    (year) => Number(year) >= startYear && Number(year) <= endYear,
  )
  for (const year of removed) delete locationForm.budgetYearAmounts[year]

  if (Number(locationForm.fiscalYear) && removed.includes(Number(locationForm.fiscalYear))) {
    locationForm.fiscalYear = ''
  }

  showSaveMessage(
    `ตัดปีงบประมาณ ${removed.join(', ')} ที่อยู่นอกช่วงปีแผน ${startYear}–${endYear} ออกแล้ว`,
  )
}

// (โหมด A: ไม่แปลงพิกัดเป็นที่อยู่แล้ว — ที่ตั้งพิมพ์เองได้ ไม่บังคับ แสดง GPS แยก)



function toggleFundingSource(id) {
  const key = String(id)
  const idx = locationForm.fundingSourceIds.indexOf(key)
  if (idx === -1) locationForm.fundingSourceIds.push(key)
  else locationForm.fundingSourceIds.splice(idx, 1)
  clearLocationError('fundingSourceIds')
}

function addExternalFundingSource() {
  const name = externalFundingInput.value.trim()
  if (!name) {
    externalFundingError.value = 'กรุณากรอกชื่อแหล่งเงินอื่น ๆ'
    return
  }
  const masterNames = fundingSources.value.map((source) =>
    String(source.source_name ?? '').trim().toLowerCase(),
  )
  const duplicated =
    locationForm.externalFundingSources.some((item) => item.toLowerCase() === name.toLowerCase()) ||
    masterNames.includes(name.toLowerCase())
  if (duplicated) {
    externalFundingError.value = 'มีชื่อแหล่งเงินนี้ในรายการแล้ว'
    return
  }
  locationForm.externalFundingSources.push(name)
  externalFundingInput.value = ''
  externalFundingError.value = ''
  clearLocationError('fundingSourceIds')
}

function removeExternalFundingSource(index) {
  locationForm.externalFundingSources.splice(index, 1)
}

function toggleExternalAgency(id) {
  const key = Number(id)
  const idx = planForm.externalAgencyIds.indexOf(key)
  if (idx === -1) planForm.externalAgencyIds.push(key)
  else planForm.externalAgencyIds.splice(idx, 1)
}

function addExternalAgency() {
  const name = externalAgencyInput.value.trim()
  if (!name) {
    externalAgencyError.value = 'กรุณากรอกชื่อหน่วยงานภายนอก'
    return
  }
  const masterNames = agencies.value
    .filter((agency) => agency.agency_type === 'EXTERNAL')
    .map((agency) => String(agency.agency_name ?? '').trim().toLowerCase())
  const duplicated =
    planForm.externalAgencies.some((item) => item.toLowerCase() === name.toLowerCase()) ||
    masterNames.includes(name.toLowerCase())
  if (duplicated) {
    externalAgencyError.value = 'มีชื่อหน่วยงานนี้ในรายการแล้ว'
    return
  }
  planForm.externalAgencies.push(name)
  externalAgencyInput.value = ''
  externalAgencyError.value = ''
}

function removeExternalAgency(index) {
  planForm.externalAgencies.splice(index, 1)
}

// คลิก/ลากหมุดบนแผนที่ → อัปเดตพิกัดและช่องพิกัดด้านล่าง
function onMapPick({ latitude, longitude }) {
  // พิกัด GPS ถูกบันทึกจากการปักหมุดบนแผนที่เท่านั้น (คลิก/ลากหมุด/ค้นหา)
  locationForm.latitude = latitude
  locationForm.longitude = longitude
  clearLocationError('gps')
}

function goNext() {
  if (activeTab.value === 'core' && !validateCoreFields()) return
  if (activeTab.value === 'location') {
    if (!validateLocationFields()) return
  }
  if (!isLastTab.value) activeTab.value = tabItems[activeTabIndex.value + 1].key
}

function goPrev() {
  if (activeTabIndex.value > 0) activeTab.value = tabItems[activeTabIndex.value - 1].key
}

// บันทึกทุกแท็บในครั้งเดียว — บังคับเฉพาะแท็บ 1
async function persistAll({ requireAll = true } = {}) {
  if (isReadOnly.value) return false
  if (requireAll) {
    if (!validateFormBeforeSave()) return false
  } else {
    // ใช้ตอนยืนยันฉบับร่าง: ตรวจเฉพาะข้อมูลหลัก + ค่าที่ผิดรูปแบบ
    if (!validateCoreFields()) {
      activeTab.value = 'core'
      return false
    }
    if (!validateDraftValues()) return false
  }

  saving.value = true
  try {
    let id = projectId.value ?? createdProjectId.value

    if (!id) {
      const created = await createProject({
        name: coreForm.name,
        villageId: Number(coreForm.villageId),
        ranking: coreForm.ranking,
        infraTypeId: Number(coreForm.infraTypeId),
        strategyId: coreForm.strategyId,
        objective: coreForm.objective,
        purpose: coreForm.purpose,
        structureStatus: coreForm.structureStatus,
        planYear: Number(coreForm.planYear),
        planEndYear: Number(coreForm.planEndYear),
        proposedYear: coreForm.proposedYear,
        planPeriodId: selectedPlanPeriodId.value,
      })
      id = created.project_id
      // จำ id ไว้ ถ้าขั้นตอนถัดไปพังจะได้ไม่สร้างโครงการซ้ำ
      createdProjectId.value = id
    } else {
      await updateProjectCore(id, {
        name: coreForm.name,
        ranking: coreForm.ranking,
        infraTypeId: Number(coreForm.infraTypeId),
        objective: coreForm.objective,
        purpose: coreForm.purpose,
        structureStatus: coreForm.structureStatus,
        planYear: Number(coreForm.planYear),
        planEndYear: Number(coreForm.planEndYear),
        proposedYear: coreForm.proposedYear,
        strategyId: coreForm.strategyId,
        planPeriodId: selectedPlanPeriodId.value,
      })
    }

    await upsertProjectLocationBudget(id, {
      latitude: locationForm.latitude,
      longitude: locationForm.longitude,
      locationText: locationForm.locationText,
      budgetAmount: locationForm.budgetAmount,
      fiscalYear: locationForm.budgetYears.length
        ? locationForm.budgetYears[0]
        : locationForm.fiscalYear,
    })

    await setProjectFundingSources(id, locationForm.fundingSourceIds)
    await setProjectExternalFundingSources(id, locationForm.externalFundingSources)
    await setProjectExternalAgencies(id, planForm.externalAgencies)

    await upsertProjectBudgetYears(
      id,
      locationForm.budgetYears.map((year) => ({
        year,
        amount: locationForm.budgetYearAmounts[year],
      })),
    )

    await upsertProjectPlan(id, {
      plannedStart: planForm.plannedStart,
      plannedEnd: planForm.plannedEnd,
      actualStart: planForm.actualStart,
      actualEnd: planForm.actualEnd,
    })

    // หน่วยงานภายใน: MAIN 1 แห่ง + หน่วยงานภายในเดิมที่ไม่ใช่ MAIN (ถ้ามี)
    const internalIds = planForm.internalAgencyIds
      .map((value) => Number(value))
      .filter((agencyId) => String(agencyId) !== String(planForm.mainAgencyId))

    // หน่วยงานภายนอกจาก master ที่ติ๊กไว้ + หน่วยงานภายในเดิม
    const secondaryIds = [...internalIds, ...planForm.externalAgencyIds.map((value) => Number(value))]
      .filter((agencyId) => String(agencyId) !== String(planForm.mainAgencyId))

    const agencyRows = [...new Set(secondaryIds)].map((agencyId) => ({
      id: agencyId,
      role: 'SECONDARY',
    }))
    if (planForm.mainAgencyId) {
      agencyRows.unshift({ id: Number(planForm.mainAgencyId), role: 'MAIN' })
    }
    await setProjectAgencies(id, agencyRows)

    // ไฟล์ที่รออัปโหลด (ต้องมี project_id แล้วเท่านั้น)
    if (stagedFiles.value.length) {
      attachmentSaving.value = true
      while (stagedFiles.value.length) {
        const staged = stagedFiles.value[0]
        const docTypeId = staged.docTypeId || docTypeIdForGroup(staged.group)
        if (docTypeId) await uploadProjectAttachment(id, Number(docTypeId), staged.file)
        stagedFiles.value.shift()
      }
      attachmentSaving.value = false
    }

    // หมายเหตุที่ค้างไว้ในโหมดสร้างใหม่ → บันทึกพร้อมการสร้างการ์ด
    // ลบออกทีละรายการหลังบันทึกสำเร็จ กันบันทึกซ้ำถ้าพังกลางทาง
    while (stagedNotes.value.length) {
      const note = stagedNotes.value[0]
      await addProjectNote(id, note.content)
      stagedNotes.value.shift()
    }

    return true
  } catch (err) {
    attachmentSaving.value = false

    // สร้างการ์ดสำเร็จแล้วแต่บันทึกบางส่วนพัง → สลับเป็นโหมดแก้ไข กันสร้างซ้ำ
    if (createdProjectId.value && isCreateMode.value) {
      const newId = createdProjectId.value
      try {
        await router.replace(`/admin/projects/${newId}`)
        await loadProject()
        showSaveMessage(
          'สร้างการ์ดโครงการแล้ว แต่บันทึกบางส่วนไม่สำเร็จ — กรุณากดบันทึกอีกครั้ง',
          true,
        )
      } catch (navErr) {
        showSaveMessage(err.message, true)
      }
      return false
    }

    showSaveMessage(err.message, true)
    return false
  } finally {
    saving.value = false
  }
}

async function handleSave() {
  const ok = await persistAll()
  if (!ok) return
  confirmSaveProject.value = false
  await loadProject()
  showSaveMessage('บันทึกการเปลี่ยนแปลงเรียบร้อยแล้ว')
}

function requestSave() {
  if (isReadOnly.value || saving.value) return
  confirmSaveProject.value = true
}

async function confirmSaveRun() {
  if (saving.value) return
  // ปิดการ์ดยืนยันทันที — validation/error จะแสดงบนฟอร์มด้านหลัง
  confirmSaveProject.value = false
  await handleSave()
}

async function handleCreate() {
  const ok = await persistAll()
  if (!ok) return
  router.push({ path: '/admin/projects', query: { created: '1' } })
}

function requestCreate() {
  if (saving.value) return
  if (!validateFormBeforeSave()) {
    showSaveMessage('กรุณากรอกข้อมูลในแท็บที่ยังไม่ครบให้ครบถ้วน (ระบบพาไปให้แล้ว)', true)
    return
  }
  confirmCreateProject.value = true
}

async function confirmCreateRun() {
  if (saving.value) return
  confirmCreateProject.value = false
  await handleCreate()
}



// ตรวจแท็บ 1 แล้วค่อยให้ยืนยัน จากนั้นจึงบันทึกและเปลี่ยนสถานะ
function requestStart() {
  if (!validateFormBeforeSave()) return
  confirmStart.value = true
}

async function confirmStartRun() {
  // ปิดการ์ดยืนยันทันที — error/validation จะแสดงบนฟอร์มด้านหลัง
  confirmStart.value = false
  starting.value = true
  try {
    const ok = await persistAll()
    if (!ok) {
      confirmStart.value = false
      return
    }
    await startProject(projectId.value)
    confirmStart.value = false
    router.push({ path: '/admin/projects', query: { started: '1' } })
  } catch (err) {
    confirmStart.value = false
    showSaveMessage(err.message, true)
  } finally {
    starting.value = false
  }
}

// ฉบับร่าง → บรรจุแผนพัฒนาท้องถิ่น (บันทึกข้อมูลล่าสุดก่อนยืนยัน)
function requestConfirmDraft() {
  if (!validateCoreFields()) {
    activeTab.value = 'core'
    return
  }
  confirmDraft.value = true
}

async function confirmDraftRun() {
  // ปิดการ์ดยืนยันทันที — error/validation จะแสดงบนฟอร์มด้านหลัง
  confirmDraft.value = false
  confirmingDraft.value = true
  try {
    const ok = await persistAll({ requireAll: false })
    if (!ok) {
      confirmDraft.value = false
      return
    }
    await confirmDraftProject(projectId.value)
    confirmDraft.value = false
    router.push({ path: '/admin/projects', query: { confirmed: '1' } })
  } catch (err) {
    confirmDraft.value = false
    showSaveMessage(err.message, true)
  } finally {
    confirmingDraft.value = false
  }
}

function handlePrimary() {
  if (isCreateMode.value) {
    if (isLastTab.value) requestCreate()
    else goNext()
    return
  }
  if (isStartMode.value) {
    requestStart()
    return
  }
  requestSave()
}

function goEdit() {
  if (!projectId.value) return
  router.push(`/admin/projects/${projectId.value}`)
}

async function submitNote() {
  if (isLocked.value || !noteForm.content.trim()) return

  // โหมดสร้างใหม่: ยังไม่มี project_id → เก็บไว้ก่อน แล้วบันทึกตอนกดสร้างการ์ด
  if (isCreateMode.value) {
    stagedNotes.value.push({ content: noteForm.content.trim() })
    noteForm.content = ''
    noteError.value = ''
    showSaveMessage('เพิ่มหมายเหตุแล้ว — จะถูกบันทึกพร้อมการสร้างการ์ด')
    return
  }

  noteSaving.value = true
  noteError.value = ''
  try {
    await addProjectNote(projectId.value, noteForm.content)
    noteForm.content = ''
    await loadProject()
    showSaveMessage('เพิ่มหมายเหตุเรียบร้อยแล้ว')
  } catch (err) {
    noteError.value = err.message
  } finally {
    noteSaving.value = false
  }
}

function removeStagedNote(index) {
  stagedNotes.value.splice(index, 1)
}

function previewStaged(file) {
  if (!file) {
    alert('ไม่พบไฟล์')
    return
  }
  let url = ''
  try {
    url = URL.createObjectURL(file)
  } catch (e) {
    alert('ไม่สามารถสร้างตัวอย่างได้: ' + (e?.message || e))
    return
  }
  previewModal.value = {
    url,
    name: file.name,
    type: file.type || '',
    kind: previewKind(file.name, file.type || ''),
  }
}

function closePreviewModal() {
  if (previewModal.value?.url?.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(previewModal.value.url)
    } catch (e) {}
  }
  previewModal.value = null
}

function previewAttachment(attachment) {
  if (attachment.previewUrl) {
    previewModal.value = {
      url: attachment.previewUrl,
      name: attachment.fileName,
      type: '',
      kind: previewKind(attachment.fileName || attachment.filePath),
    }
  } else {
    openPreview(attachment)
  }
}

async function openPreview(attachment) {
  try {
    const url = await getAttachmentSignedUrl(attachment.filePath)
    window.open(url, '_blank', 'noopener,noreferrer')
  } catch (err) {
    showSaveMessage(err.message, true)
  }
}

async function deleteAttachment(attachment) {
  if (isLocked.value || isViewMode.value) return
  if (!window.confirm('ลบไฟล์ ' + attachment.fileName + ' ?')) return
  attachmentDeleting.value = true
  attachmentError.value = ''
  try {
    await deleteProjectAttachment(attachment.id, attachment.filePath)
    await loadProject()
    showSaveMessage('ลบไฟล์เรียบร้อยแล้ว')
  } catch (err) {
    attachmentError.value = err.message
  } finally {
    attachmentDeleting.value = false
  }
}

function docTypeIdForGroup(group) {
  if (group === 'before') {
    const d = docTypes.value.find((x) => /ก่อนทำ/.test(x.doc_type_name))
    return d ? String(d.doc_type_id) : ''
  }
  if (group === 'after') {
    const d = docTypes.value.find((x) => /หลังทำ/.test(x.doc_type_name))
    return d ? String(d.doc_type_id) : ''
  }
  const d = docTypes.value.find((x) => /อื่น/.test(x.doc_type_name))
  return d ? String(d.doc_type_id) : docTypes.value[0] ? String(docTypes.value[0].doc_type_id) : ''
}

function onFileChangeGroup(group, event) {
  const files = event.target?.files
  if (files && files.length) {
    const docTypeId = docTypeIdForGroup(group)
    for (const file of files) stagedFiles.value.push({ file, group, docTypeId })
    showInput[group] = false
  }
  event.target.value = ''
}

function onDropGroup(group, event) {
  const files = event.dataTransfer?.files
  if (files && files.length) {
    const docTypeId = docTypeIdForGroup(group)
    for (const file of files) stagedFiles.value.push({ file, group, docTypeId })
    showInput[group] = false
  }
}

function removeStagedFile(index) {
  const group = stagedFiles.value[index]?.group
  stagedFiles.value.splice(index, 1)
  if (group && !stagedFiles.value.some((sf) => sf.group === group)) showInput[group] = true
}

function goBack() {
  router.push('/admin/projects')
}
</script>

<template>
  <section class="text-[#181C1B]">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex min-w-0 items-start gap-3">
        <button
          type="button"
          class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[#BFC9C3] bg-white text-[#505F76] transition hover:bg-[#F1F4F2]"
          aria-label="กลับไปหน้าจัดการโครงการ"
          title="กลับไปหน้าจัดการโครงการ"
          @click="goBack"
        >
          <AdminIcon name="chevron-left" class="h-4 w-4" />
        </button>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-[20px] font-semibold leading-[28px]">{{ pageTitle }}</h1>
            <StatusBadge v-if="isCompleted && project" :status="project.status" />
          </div>
          <p class="mt-[2px] text-[11px] leading-[17px] text-[#505F76]">
            <template v-if="isCompleted && project">
              {{ villageFullLabel(project.villageName, project.mooNo, project.subdistrict) }}
            </template>
            <template v-else-if="!isCreateMode && project">
              {{ project.code ?? '' }} · {{ villageFullLabel(project.villageName, project.mooNo, project.subdistrict)
              }}{{ project.typeName ? ' · ประเภท: ' + project.typeName : ''
              }}{{ project.strategyName ? ' · ยุทธศาสตร์: ' + project.strategyName : '' }}
            </template>
            <template v-else>กรอกข้อมูลให้ครบทั้ง 4 แท็บ แล้วบันทึกด้วยปุ่มด้านล่าง</template>
          </p>
        </div>
      </div>
      <div v-if="!isCompleted" class="flex items-center gap-2">
        <StatusBadge v-if="!isCreateMode && project" :status="project.status" />
      </div>
      <div v-else class="hidden h-9 w-[132px] shrink-0 sm:block" aria-hidden="true"></div>
    </div>

    <!-- แถบสถานะสำหรับโหมดเริ่มดำเนินการ -->
    <div
      v-if="isStartMode && project"
      class="mt-3 flex flex-wrap items-center gap-2 rounded-[8px] border border-[#1D5C48]/30 bg-[#EAF2EE] px-4 py-2 text-[12px] text-[#1D5C48]"
    >
      <StatusBadge :status="PROJECT_STATUS.BUDGET_APPROVED" />
      <span aria-hidden="true">→</span>
      <StatusBadge :status="PROJECT_STATUS.IN_PROGRESS" />
      <span class="text-[#505F76]">ตรวจสอบข้อมูลให้ครบก่อนยืนยันเปลี่ยนสถานะ</span>
    </div>

    <!-- แถบแจ้งเตือนฉบับร่าง -->
    <div
      v-if="isDraft && project && !isReadOnly"
      class="mt-3 flex flex-wrap items-center gap-3 rounded-[8px] border border-[#BFC9C3] bg-[#F8FAFC] px-4 py-2 text-[12px] text-[#505F76]"
    >
      <StatusBadge :status="PROJECT_STATUS.DRAFT" />
      <span class="mr-auto">
        ฉบับร่าง — ยังไม่เผยแพร่ต่อประชาชน ตรวจสอบข้อมูลให้ครบแล้วกด "ยืนยันโครงการ"
      </span>
      <button
        type="button"
        class="h-8 rounded-[7px] bg-[#1D5C48] px-3 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
        :disabled="saving"
        @click="requestConfirmDraft"
      >
        ยืนยันโครงการ
      </button>
    </div>

    <p
      v-if="saveMessage"
      role="status"
      class="mt-3 rounded-[8px] border border-[#1D5C48]/30 bg-[#EAF2EE] px-4 py-2 text-[12px] text-[#1D5C48]"
    >
      {{ saveMessage }}
    </p>
    <p
      v-if="saveError"
      role="alert"
      class="mt-3 rounded-[8px] border border-red-200 bg-red-50 px-4 py-2 text-[12px] text-red-700"
    >
      {{ saveError }}
    </p>

    <p
      v-if="error"
      role="alert"
      class="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-red-200 bg-red-50 px-4 py-2 text-[12px] text-red-700"
    >
      <span>{{ error }}</span>
      <button
        type="button"
        class="rounded-[6px] border border-red-300 px-2 py-1 text-[11px] hover:bg-red-100"
        @click="loadProject"
      >
        ลองอีกครั้ง
      </button>
    </p>

    <div v-if="loading" class="mt-4 space-y-3">
      <div
        v-for="i in 3"
        :key="i"
        class="h-[120px] animate-pulse rounded-[14px] border border-[#BFC9C3]/50 bg-white"
      />
    </div>

    <template v-else-if="project || isCreateMode">
      <!-- โครงการที่เสร็จสิ้นแล้ว → แสดงเป็นเอกสารสรุป (ไม่ใช่ฟอร์ม) -->
      <ProjectDocumentView v-if="isCompleted" :project="project" class="mt-4" />

      <template v-else>
        <!-- Tabs -->
        <div class="mt-4 flex flex-wrap gap-1 border-b border-[#BFC9C3]/60">
          <button
            v-for="tab in tabItems"
            :key="tab.key"
            type="button"
            :class="[
              'px-4 py-2 text-[13px] font-medium transition border-b-2 -mb-px',
              isTabDisabled(tab.key)
                ? 'cursor-not-allowed border-transparent text-[#9AA5A0] opacity-50'
                : activeTab === tab.key
                  ? 'border-[#1D5C48] text-[#1D5C48]'
                  : 'border-transparent text-[#505F76] hover:text-[#181C1B]',
            ]"
            :disabled="isTabDisabled(tab.key)"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </div>

        <!-- แท็บ 1: ข้อมูลโครงการ -->
        <div
          v-if="activeTab === 'core'"
          class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5"
        >
          <div>
            <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">ข้อมูลโครงการ</h2>
            <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">ข้อมูลหลักของโครงการ</p>
          </div>

          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <div class="sm:col-span-2">
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ชื่อโครงการ <span class="text-[#B91C1C]">*</span>
              </label>
              <input
                v-model="coreForm.name"
                type="text"
                maxlength="200"
                :disabled="isReadOnly"
                class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                @input="clearCoreError('name')"
              />
              <p v-if="coreFieldErrors.name" class="mt-1 text-[11px] text-red-700">
                {{ coreFieldErrors.name }}
              </p>
            </div>

            <div>
              <label class="block text-[13px] font-medium text-[#181C1B]">
                หมู่บ้าน <span class="text-[#B91C1C]">*</span>
              </label>
              <template v-if="isCreateMode">
                <div class="relative mt-1">
                  <select
                    v-model="coreForm.villageId"
                    class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                    @change="clearCoreError('villageId')"
                  >
                    <option value="">เลือกหมู่บ้าน</option>
                    <option v-for="v in villages" :key="v.village_id" :value="v.village_id">
                      {{ villageFullLabel(v.village_name, v.moo_no, v.subdistrict) }}
                    </option>
                  </select>
                  <AdminIcon
                    name="chevron-down"
                    class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                  />
                </div>
                <p v-if="coreFieldErrors.villageId" class="mt-1 text-[11px] text-red-700">
                  {{ coreFieldErrors.villageId }}
                </p>
              </template>
              <template v-else>
                <p
                  class="mt-1 rounded-[8px] border border-[#E3E8E5] bg-[#F8FAFC] px-3 py-2.5 text-[13px] text-[#505F76]"
                >
                  {{ villageFullLabel(project.villageName, project.mooNo, project.subdistrict) }}
                </p>
                <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                  หมู่บ้านย้ายไม่ได้หลังสร้าง
                </p>
              </template>
            </div>

            <div>
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ลำดับโครงการ
              </label>
              <input
                :value="coreForm.ranking"
                type="text"
                inputmode="numeric"
                maxlength="2"
                pattern="[0-9]*"
                placeholder="เช่น 1"
                :disabled="isReadOnly"
                class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#9AA5A0] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                @input="onRankingInput"
              />
              <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                บอกว่าชาวบ้านอยากให้ทำโครงการไหนก่อน — เลข 1 คือทำก่อน (กรอกได้ 1–10, เว้นว่างได้ = แสดง "-")
              </p>
              <p v-if="coreFieldErrors.ranking" class="mt-1 text-[11px] text-red-700">
                {{ coreFieldErrors.ranking }}
              </p>
            </div>

            <div>
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ประเภทโครงสร้างพื้นฐาน <span class="text-[#B91C1C]">*</span>
              </label>
              <div class="relative mt-1">
                <select
                  v-model="coreForm.infraTypeId"
                  :disabled="isReadOnly"
                  class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                  @change="clearCoreError('infraTypeId')"
                >
                  <option value="">เลือกประเภท</option>
                  <option
                    v-for="type in infraTypes"
                    :key="type.infra_type_id"
                    :value="type.infra_type_id"
                  >
                    {{ type.type_name }}
                  </option>
                </select>
                <AdminIcon
                  name="chevron-down"
                  class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                />
              </div>
              <p v-if="coreFieldErrors.infraTypeId" class="mt-1 text-[11px] text-red-700">
                {{ coreFieldErrors.infraTypeId }}
              </p>
            </div>

            <div class="sm:col-span-2">
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ปัญหา/ความต้องการ <span class="text-[#B91C1C]">*</span>
              </label>
              <textarea
                v-model="coreForm.objective"
                rows="3"
                maxlength="1000"
                :disabled="isReadOnly"
                class="mt-1 w-full resize-none rounded-[8px] border border-[#BFC9C3] bg-white px-3 py-2 text-[13px] leading-[19px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                @input="clearCoreError('objective')"
              />
              <p v-if="coreFieldErrors.objective" class="mt-1 text-[11px] text-red-700">
                {{ coreFieldErrors.objective }}
              </p>
            </div>

            <div class="sm:col-span-2">
              <label class="block text-[13px] font-medium text-[#181C1B]">
                วัตถุประสงค์ <span class="text-[#B91C1C]">*</span>
              </label>
              <textarea
                v-model="coreForm.purpose"
                rows="3"
                maxlength="1000"
                :disabled="isReadOnly"
                placeholder="ระบุเป้าหมายหรือผลลัพธ์ที่ต้องการให้เกิดจากโครงการ…"
                class="mt-1 w-full resize-none rounded-[8px] border border-[#BFC9C3] bg-white px-3 py-2 text-[13px] leading-[19px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                @input="clearCoreError('purpose')"
              />
              <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                สิ่งที่โครงการต้องการบรรลุ แยกจากปัญหา/ความต้องการของชุมชน
              </p>
              <p v-if="coreFieldErrors.purpose" class="mt-1 text-[11px] text-red-700">
                {{ coreFieldErrors.purpose }}
              </p>
            </div>

            <div>
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ช่วงปีแผน (พ.ศ.) <span class="text-[#B91C1C]">*</span>
              </label>
              <div class="relative mt-1">
                <select
                  v-model="selectedPlanPeriodId"
                  :disabled="isReadOnly"
                  class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                  @change="onPlanPeriodChange"
                >
                  <option value="">{{ hasPlanPeriods ? 'เลือกช่วงปีแผน' : 'ยังไม่มีช่วงปีแผน' }}</option>
                  <option
                    v-for="period in planPeriodOptions"
                    :key="period.id"
                    :value="String(period.id)"
                  >
                    {{ period.label }}
                  </option>
                </select>
                <AdminIcon
                  name="chevron-down"
                  class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                />
              </div>
              <p
                v-if="!hasPlanPeriods && !legacyPlan"
                class="mt-1 text-[11px] leading-[17px] text-[#B91C1C]"
              >
                ยังไม่มีช่วงปีแผนในระบบ —
                <RouterLink to="/admin/master-data/plan-periods?create=1" class="font-medium underline">
                  ไปเพิ่มช่วงปีแผน
                </RouterLink>
              </p>
              <p v-else class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                ปีงบประมาณในแท็บ 2 จะถูกจำกัดตามช่วงปีแผนที่เลือก
              </p>
              <p v-if="coreFieldErrors.planPeriodId" class="mt-1 text-[11px] text-red-700">
                {{ coreFieldErrors.planPeriodId }}
              </p>
            </div>

            <div>
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ปีที่เสนอแผน (พ.ศ.)
              </label>
              <div class="relative mt-1">
                <select
                  v-model="coreForm.proposedYear"
                  :disabled="isReadOnly"
                  class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                >
                  <option v-for="year in proposedYearOptions" :key="year" :value="String(year)">
                    {{ year }}
                  </option>
                </select>
                <AdminIcon
                  name="chevron-down"
                  class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                />
              </div>
              <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                ปี พ.ศ. ที่เสนอแผน
              </p>
            </div>

            <div class="sm:col-span-2">
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ยุทธศาสตร์ <span class="text-[#B91C1C]">*</span>
              </label>
              <div class="relative mt-1">
                <select
                  v-model="coreForm.strategyId"
                  :disabled="isReadOnly"
                  class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                  @change="clearCoreError('strategyId')"
                >
                  <option value="">เลือกยุทธศาสตร์</option>
                  <option v-for="s in strategies" :key="s.strategy_id" :value="s.strategy_id">
                    {{ s.strategy_name }}
                  </option>
                </select>
                <AdminIcon
                  name="chevron-down"
                  class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                />
              </div>
              <p v-if="coreFieldErrors.strategyId" class="mt-1 text-[11px] text-red-700">
                {{ coreFieldErrors.strategyId }}
              </p>
            </div>
          </div>
        </div>

        <!-- แท็บ 2: พื้นที่และงบประมาณ -->
        <div v-else-if="activeTab === 'location'" class="mt-4 space-y-4">
          <!-- กล่อง 1: ตำแหน่งและพิกัด GPS -->
          <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
            <div>
              <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">
                ตำแหน่งและพิกัด GPS
              </h2>
              <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
                ปักหมุดบนแผนที่เพื่อระบุตำแหน่งโครงการ (ไม่บังคับ) — พิกัดจะถูกบันทึกอัตโนมัติเมื่อกดบันทึก
              </p>
            </div>

            <div class="mt-4">
              <label class="block text-[13px] font-medium text-[#181C1B]">
                แผนที่ปักหมุดพิกัด GPS
              </label>
              <div class="mt-1">
                <LocationPickerMap
                  :latitude="locationForm.latitude"
                  :longitude="locationForm.longitude"
                  :readonly="isReadOnly"
                  @pick="onMapPick"
                />
              </div>
              <div class="mt-2 space-y-1">
                <p class="text-[11px] leading-[15px] text-[#505F76]">
                  พิกัด GPS จะถูกบันทึกจากการปักหมุดบนแผนที่ (คลิก/ลากหมุด หรือค้นหาบนแผนที่)
                </p>
                <p
                  v-if="locationForm.latitude && locationForm.longitude"
                  class="text-[11px] font-medium text-[#1D5C48]"
                >
                  พิกัดปัจจุบัน: {{ locationForm.latitude }}, {{ locationForm.longitude }}
                </p>
                <p v-else class="text-[11px] text-[#707974]">
                  ยังไม่ได้ปักหมุด — คลิกบนแผนที่เพื่อเลือกตำแหน่ง
                </p>
              </div>
            </div>

            <div class="mt-4">
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ที่ตั้งโครงการ (ข้อความ)
              </label>
              <input
                v-model="locationForm.locationText"
                type="text"
                maxlength="500"
                :disabled="isReadOnly"
                placeholder="เช่น ซอย 2 บ้านหลวง หมู่ 1"
                class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              />
              <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                พิมพ์ที่ตั้งเองได้ หรือปล่อยว่างไว้แล้วใช้พิกัดจากแผนที่
              </p>
            </div>
          </div>

          <!-- กล่อง 2: งบประมาณ -->
          <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
            <div>
              <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">
                งบประมาณ
              </h2>
              <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
                วงเงินงบประมาณรวม และปีที่ได้รับอนุมัติ (ไม่บังคับ — เว้นว่างได้หากยังไม่ได้รับงบ)
              </p>
            </div>

            <div class="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label class="block text-[13px] font-medium text-[#181C1B]">
                  งบประมาณรวม (บาท)
                </label>
              <input
                v-model="locationForm.budgetAmount"
                type="number"
                min="0"
                step="0.01"
                :disabled="isReadOnly"
                class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                @input="clearLocationError('budgetAmount')"
              />
              <p v-if="locationFieldErrors.budgetAmount" class="mt-1 text-[11px] text-red-700">
                {{ locationFieldErrors.budgetAmount }}
              </p>
            </div>

            <div class="sm:col-span-2">
              <label class="block text-[13px] font-medium text-[#181C1B]">
                ปีที่อนุมัติงบประมาณ
              </label>
              <div class="mt-1 flex flex-col gap-1">
                <div
                  v-for="y in budgetYearOptions"
                  :key="y"
                  class="inline-flex items-center gap-1.5 text-[12px] text-[#181C1B]"
                >
                  <input
                    type="checkbox"
                    :value="y"
                    v-model="locationForm.budgetYears"
                    :disabled="isReadOnly"
                    class="h-4 w-4 rounded border-[#BFC9C3] text-[#1D5C48] focus:ring-[#1D5C48]/20"
                    @change="clearLocationError('budgetYears')"
                  />
                  <span>{{ y }}</span>
                  <input
                    v-if="locationForm.budgetYears.includes(y)"
                    v-model="locationForm.budgetYearAmounts[y]"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="จำนวนเงิน"
                    :disabled="isReadOnly"
                    class="h-7 w-[120px] rounded-[6px] border border-[#BFC9C3] bg-white px-2 text-[11px] text-[#181C1B] outline-none focus:border-[#1D5C48]"
                    @click.stop
                    @input="clearLocationError('budgetYearAmounts')"
                  />
                </div>
              </div>
              <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                เลือกปีที่โครงการนี้ได้รับอนุมัติงบประมาณ (เลือกได้หลายปี หรือเว้นว่างไว้ถ้ายังไม่มีปีงบ)
              </p>
              <p v-if="locationFieldErrors.budgetYears" class="mt-1 text-[11px] text-red-700">
                {{ locationFieldErrors.budgetYears }}
              </p>
              <p
                v-if="locationFieldErrors.budgetYearAmounts"
                class="mt-1 text-[11px] text-red-700"
              >
                {{ locationFieldErrors.budgetYearAmounts }}
              </p>
            </div>
            </div>
          </div>

          <!-- กล่อง 3: แหล่งเงิน -->
          <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
            <div>
              <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">
                แหล่งเงิน
              </h2>
              <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
                (ไม่บังคับ) แหล่งเงินแบ่งเป็น <span class="font-medium text-[#181C1B]">แหล่งเงินภายใน</span>
                (เลือกจากข้อมูลพื้นฐาน) และ
                <span class="font-medium text-[#181C1B]">แหล่งเงินอื่น ๆ</span> (พิมพ์ระบุเอง)
              </p>
            </div>

            <div class="mt-3 rounded-[10px] border border-[#E3E8E5] bg-[#F8FAFC]/60 p-3">
              <p class="text-[12px] font-medium text-[#181C1B]">แหล่งเงินภายใน</p>
              <div
                v-if="fundingSources.length"
                class="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2"
              >
                  <label
                    v-for="source in fundingSources"
                    :key="source.funding_source_id"
                    class="inline-flex items-center gap-2 text-[12px] text-[#181C1B]"
                  >
                    <input
                      type="checkbox"
                      :value="String(source.funding_source_id)"
                      :checked="locationForm.fundingSourceIds.includes(String(source.funding_source_id))"
                      :disabled="isReadOnly"
                      class="h-4 w-4 rounded border-[#BFC9C3] text-[#1D5C48] focus:ring-[#1D5C48]/20"
                      @change="toggleFundingSource(source.funding_source_id)"
                    />
                    <span>{{ source.source_name }}</span>
                  </label>
                </div>
                <p
                  v-else
                  class="mt-2 rounded-[8px] border border-[#E3E8E5] bg-white px-3 py-2 text-[12px] text-[#707974]"
                >
                  ยังไม่มีแหล่งเงินในข้อมูลพื้นฐาน —
                  <RouterLink to="/admin/master-data/funding-sources" class="font-medium text-[#1D5C48] underline">
                    ไปเพิ่มแหล่งเงิน
                  </RouterLink>
                </p>
                <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                  เลือกได้หลายแหล่ง — งบประมาณรวมใช้ร่วมกันทุกแหล่ง
                </p>
              </div>

              <div class="mt-3 rounded-[10px] border border-[#E3E8E5] bg-white p-3">
                <p class="text-[12px] font-medium text-[#181C1B]">แหล่งเงินอื่น ๆ</p>

                <div v-if="!isReadOnly" class="mt-2 flex flex-wrap gap-2">
                  <input
                    v-model="externalFundingInput"
                    type="text"
                    maxlength="200"
                    placeholder="พิมพ์ชื่อแหล่งเงิน เช่น เงินบริจาค"
                    class="h-11 min-w-[220px] flex-1 rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                    @keydown.enter.prevent="addExternalFundingSource"
                    @input="externalFundingError = ''"
                  />
                  <button
                    type="button"
                    class="h-11 shrink-0 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                    @click="addExternalFundingSource"
                  >
                    เพิ่มรายการ
                  </button>
                </div>
                <p v-if="externalFundingError" class="mt-1 text-[11px] text-red-700">
                  {{ externalFundingError }}
                </p>

                <ul
                  v-if="locationForm.externalFundingSources.length"
                  class="mt-2 flex flex-wrap gap-2"
                >
                  <li
                    v-for="(name, index) in locationForm.externalFundingSources"
                    :key="name"
                    class="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2EE] px-3 py-1.5 text-[12px] text-[#1D5C48]"
                  >
                    <span class="max-w-[280px] truncate">{{ name }}</span>
                    <button
                      v-if="!isReadOnly"
                      type="button"
                      class="rounded-full px-1 text-[13px] leading-none text-[#1D5C48]/70 transition hover:text-[#B91C1C]"
                      :aria-label="`ลบแหล่งเงิน ${name}`"
                      @click="removeExternalFundingSource(index)"
                    >
                      ✕
                    </button>
                  </li>
                </ul>
                <p v-else class="mt-2 text-[12px] text-[#707974]">ยังไม่มีแหล่งเงินอื่น ๆ</p>
                <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
                  พิมพ์ชื่อแล้วกด Enter หรือ "เพิ่มรายการ" — เก็บเฉพาะในโครงการนี้
                </p>
              </div>

              <p v-if="locationFieldErrors.fundingSourceIds" class="mt-2 text-[11px] text-red-700">
                {{ locationFieldErrors.fundingSourceIds }}
              </p>
            </div>

          <!-- กล่อง 4: หน่วยงานผู้รับผิดชอบ -->
          <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
            <div>
              <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">
                หน่วยงานผู้รับผิดชอบ
              </h2>
              <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
                เลือกหน่วยงาน อปท. หลัก (dropdown) และเพิ่มหน่วยงานภายนอกจากข้อมูลพื้นฐาน (ติ๊กเลือก)
              </p>
            </div>

            <div class="mt-4">
              <label class="block text-[13px] font-medium text-[#181C1B]">
                หน่วยงานองค์กรปกครองส่วนท้องถิ่น (หลัก)
              </label>
              <div class="relative mt-1">
                <select
                  v-model="planForm.mainAgencyId"
                  :disabled="isReadOnly"
                  class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                >
                  <option value="">เลือกหน่วยงานองค์กรปกครองส่วนท้องถิ่น</option>
                  <option
                    v-for="agency in agencies.filter((a) => a.agency_type === 'OPTH')"
                    :key="agency.agency_id"
                    :value="agency.agency_id"
                  >
                    {{ agency.agency_name }}
                  </option>
                </select>
                <AdminIcon
                  name="chevron-down"
                  class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                />
              </div>
            </div>

            <div class="mt-4">
              <p class="text-[13px] font-medium text-[#181C1B]">หน่วยงานภายนอก (จากข้อมูลพื้นฐาน)</p>
              <div
                v-if="agencies.filter((a) => a.agency_type === 'EXTERNAL').length"
                class="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2"
              >
                <label
                  v-for="agency in agencies.filter((a) => a.agency_type === 'EXTERNAL')"
                  :key="agency.agency_id"
                  class="inline-flex items-center gap-2 text-[12px] text-[#181C1B]"
                >
                  <input
                    type="checkbox"
                    :value="agency.agency_id"
                    :checked="planForm.externalAgencyIds.includes(Number(agency.agency_id))"
                    :disabled="isReadOnly"
                    class="h-4 w-4 rounded border-[#BFC9C3] text-[#1D5C48] focus:ring-[#1D5C48]/20"
                    @change="toggleExternalAgency(agency.agency_id)"
                  />
                  <span>{{ agency.agency_name }}</span>
                </label>
              </div>
              <p
                v-else
                class="mt-2 text-[12px] text-[#707974]"
              >
                ยังไม่มีหน่วยงานภายนอกในข้อมูลพื้นฐาน
              </p>
            </div>

            <!-- ซ่อนส่วน "หน่วยงานภายนอกอื่น ๆ (ระบุเอง)" ไปก่อน ตามคำขอ (ยังคงข้อมูลเดิมใน DB ไม่ลบ) -->
          </div>
        </div>

        <!-- แท็บ 3: แผนการดำเนินงาน -->
        <div v-else-if="activeTab === 'plan'" class="mt-4 space-y-4">
          <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
            <div>
              <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">
                แผนการดำเนินงาน
              </h2>
              <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
                วันที่คาดว่าจะเริ่ม/สิ้นสุด และวันที่เริ่ม/สิ้นสุดจริง
              </p>
            </div>

            <div class="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label class="block text-[13px] font-medium text-[#181C1B]">
                  วันที่คาดว่าจะเริ่ม
                </label>
                <input
                  v-model="planForm.plannedStart"
                  type="date"
                  :disabled="isReadOnly"
                  class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                  @input="planFieldErrors.plannedEnd = ''"
                />
              </div>
              <div>
                <label class="block text-[13px] font-medium text-[#181C1B]">
                  วันที่คาดว่าจะสิ้นสุด
                </label>
                <input
                  v-model="planForm.plannedEnd"
                  type="date"
                  :disabled="isReadOnly"
                  class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                  @input="planFieldErrors.plannedEnd = ''"
                />
                <p v-if="planFieldErrors.plannedEnd" class="mt-1 text-[11px] text-red-700">
                  {{ planFieldErrors.plannedEnd }}
                </p>
              </div>
            </div>
          </div>

          <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
            <div>
              <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">
                เอกสารและภาพถ่ายประกอบ
              </h2>
              <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
                ไฟล์ที่เลือกไว้จะถูกอัปโหลดเมื่อกดบันทึกที่แถบด้านล่าง
              </p>
            </div>

            <div v-if="!isReadOnly" class="mt-4 space-y-4">
              <!-- 1. เอกสารประกอบ -->
              <div class="rounded-[10px] border border-[#BFC9C3]/70 bg-[#F1F4F2]/40 p-4">
                <h3 class="text-[13px] font-semibold text-[#181C1B]">
                  เอกสารประกอบ
                </h3>
                <div
                  v-if="showInput.doc"
                  class="mt-2 flex flex-col items-center justify-center rounded-[8px] border-2 border-dashed border-[#BFC9C3] bg-white px-4 py-4 text-[12px] text-[#505F76]"
                  @dragover.prevent
                  @drop.prevent="onDropGroup('doc', $event)"
                >
                  <input
                    type="file"
                    multiple
                    class="block w-full text-[12px] text-[#505F76] file:mr-2 file:rounded-[6px] file:border-0 file:bg-[#1D5C48] file:px-3 file:py-1.5 file:text-[12px] file:font-medium file:text-white hover:file:bg-[#174C3B]"
                    @change="(e) => onFileChangeGroup('doc', e)"
                  />
                  <p class="mt-2 text-[10px] text-[#707974]">
                    ลากไฟล์มาวาง (Drag & Drop) หรือเลือกไฟล์
                  </p>
                </div>
                <button
                  v-else
                  type="button"
                  class="mt-2 text-[11px] text-[#1D5C48] hover:underline"
                  @click="showInput.doc = true"
                >
                  + เพิ่มไฟล์
                </button>

                <ul
                  v-if="
                    stagedFiles.filter((sf) => sf.group === 'doc').length ||
                    (project.attachments || []).filter((a) => !/ก่อนทำ|หลังทำ/.test(a.docTypeName))
                      .length
                  "
                  class="mt-2 space-y-1"
                >
                  <li
                    v-for="(sf, idx) in stagedFiles.filter((item) => item.group === 'doc')"
                    :key="'s' + idx"
                    class="flex items-center justify-between gap-2 rounded-[6px] bg-[#F1F4F2] px-3 py-1.5 text-[12px] text-[#181C1B]"
                  >
                    <button
                      type="button"
                      class="truncate text-left text-[#707974] hover:text-[#1D5C48] hover:underline"
                      @click="previewStaged(sf.file)"
                    >
                      {{ sf.file.name }}
                    </button>
                    <div class="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                        @click="previewStaged(sf.file)"
                      >
                        ดูตัวอย่าง
                      </button>
                      <button
                        type="button"
                        class="shrink-0 rounded-[6px] border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700 transition hover:bg-red-100"
                        @click="removeStagedFile(stagedFiles.indexOf(sf))"
                      >
                        ลบ
                      </button>
                    </div>
                  </li>
                  <li
                    v-for="att in (project.attachments || []).filter(
                      (a) => !/ก่อนทำ|หลังทำ/.test(a.docTypeName),
                    )"
                    :key="att.id"
                    class="flex items-center justify-between gap-2 rounded-[6px] bg-white px-3 py-1.5 text-[12px] text-[#181C1B]"
                  >
                    <span class="truncate text-[#181C1B]">{{ att.fileName }}</span>
                    <div class="flex shrink-0 gap-1.5">
                      <button
                        v-if="att.previewUrl"
                        type="button"
                        class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                        @click="previewAttachment(att)"
                      >
                        ดูตัวอย่าง
                      </button>
                      <button
                        type="button"
                        class="shrink-0 min-w-[56px] rounded-[6px] border border-red-200 bg-red-50 px-3 py-1.5 text-center text-[11px] text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                        :disabled="attachmentDeleting"
                        @click="deleteAttachment(att)"
                      >
                        ลบ
                      </button>
                    </div>
                  </li>
                </ul>
                <p v-if="attachmentError" class="mt-2 text-[11px] text-red-700">
                  {{ attachmentError }}
                </p>
              </div>

              <!-- 2. ภาพถ่ายก่อนทำ -->
              <div class="rounded-[10px] border border-[#BFC9C3]/70 bg-[#F1F4F2]/40 p-4">
                <h3 class="text-[13px] font-semibold text-[#181C1B]">
                  ภาพถ่ายก่อนทำ (ไม่บังคับ)
                </h3>
                <div
                  v-if="showInput.before"
                  class="mt-2 flex flex-col items-center justify-center rounded-[8px] border-2 border-dashed border-[#BFC9C3] bg-white px-4 py-4 text-[12px] text-[#505F76]"
                  @dragover.prevent
                  @drop.prevent="onDropGroup('before', $event)"
                >
                  <input
                    type="file"
                    multiple
                    accept="image/*,.jfif,.jpg,.jpeg,.png,.webp,.gif,.bmp"
                    class="block w-full text-[12px] text-[#505F76] file:mr-2 file:rounded-[6px] file:border-0 file:bg-[#1D5C48] file:px-3 file:py-1.5 file:text-[12px] file:font-medium file:text-white hover:file:bg-[#174C3B]"
                    @change="(e) => onFileChangeGroup('before', e)"
                  />
                  <p class="mt-2 text-[10px] text-[#707974]">
                    ลากไฟล์มาวาง (Drag & Drop) หรือเลือกไฟล์
                  </p>
                </div>
                <button
                  v-else
                  type="button"
                  class="mt-2 text-[11px] text-[#1D5C48] hover:underline"
                  @click="showInput.before = true"
                >
                  + เพิ่มไฟล์
                </button>
                <ul
                  v-if="
                    stagedFiles.filter((sf) => sf.group === 'before').length ||
                    (project.attachments || []).filter((a) => /ก่อนทำ/.test(a.docTypeName)).length
                  "
                  class="mt-2 space-y-1"
                >
                  <li
                    v-for="(sf, idx) in stagedFiles.filter((item) => item.group === 'before')"
                    :key="'sb' + idx"
                    class="flex items-center justify-between gap-2 rounded-[6px] bg-[#F1F4F2] px-3 py-1.5 text-[12px] text-[#181C1B]"
                  >
                    <button
                      type="button"
                      class="truncate text-left text-[#707974] hover:text-[#1D5C48] hover:underline"
                      @click="previewStaged(sf.file)"
                    >
                      {{ sf.file.name }}
                    </button>
                    <div class="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                        @click="previewStaged(sf.file)"
                      >
                        ดูตัวอย่าง
                      </button>
                      <button
                        type="button"
                        class="shrink-0 rounded-[6px] border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700 transition hover:bg-red-100"
                        @click="removeStagedFile(stagedFiles.indexOf(sf))"
                      >
                        ลบ
                      </button>
                    </div>
                  </li>
                  <li
                    v-for="att in (project.attachments || []).filter((a) =>
                      /ก่อนทำ/.test(a.docTypeName),
                    )"
                    :key="att.id"
                    class="flex items-center justify-between gap-2 rounded-[6px] bg-white px-3 py-1.5 text-[12px] text-[#181C1B]"
                  >
                    <span class="truncate text-[#181C1B]">{{ att.fileName }}</span>
                    <div class="flex shrink-0 gap-1.5">
                      <button
                        v-if="att.previewUrl"
                        type="button"
                        class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                        @click="previewAttachment(att)"
                      >
                        ดูตัวอย่าง
                      </button>
                      <button
                        type="button"
                        class="shrink-0 min-w-[56px] rounded-[6px] border border-red-200 bg-red-50 px-3 py-1.5 text-center text-[11px] text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                        :disabled="attachmentDeleting"
                        @click="deleteAttachment(att)"
                      >
                        ลบ
                      </button>
                    </div>
                  </li>
                </ul>
              </div>

              <!-- 3. ภาพถ่ายหลังทำ -->
              <div class="rounded-[10px] border border-[#BFC9C3]/70 bg-[#F1F4F2]/40 p-4">
                <h3 class="text-[13px] font-semibold text-[#181C1B]">
                  ภาพถ่ายหลังทำ (ไม่บังคับ)
                </h3>
                <div
                  v-if="showInput.after"
                  class="mt-2 flex flex-col items-center justify-center rounded-[8px] border-2 border-dashed border-[#BFC9C3] bg-white px-4 py-4 text-[12px] text-[#505F76]"
                  @dragover.prevent
                  @drop.prevent="onDropGroup('after', $event)"
                >
                  <input
                    type="file"
                    multiple
                    accept="image/*,.jfif,.jpg,.jpeg,.png,.webp,.gif,.bmp"
                    class="block w-full text-[12px] text-[#505F76] file:mr-2 file:rounded-[6px] file:border-0 file:bg-[#1D5C48] file:px-3 file:py-1.5 file:text-[12px] file:font-medium file:text-white hover:file:bg-[#174C3B]"
                    @change="(e) => onFileChangeGroup('after', e)"
                  />
                  <p class="mt-2 text-[10px] text-[#707974]">
                    ลากไฟล์มาวาง (Drag & Drop) หรือเลือกไฟล์
                  </p>
                </div>
                <button
                  v-else
                  type="button"
                  class="mt-2 text-[11px] text-[#1D5C48] hover:underline"
                  @click="showInput.after = true"
                >
                  + เพิ่มไฟล์
                </button>
                <ul
                  v-if="
                    stagedFiles.filter((sf) => sf.group === 'after').length ||
                    (project.attachments || []).filter((a) => /หลังทำ/.test(a.docTypeName)).length
                  "
                  class="mt-2 space-y-1"
                >
                  <li
                    v-for="(sf, idx) in stagedFiles.filter((item) => item.group === 'after')"
                    :key="'sa' + idx"
                    class="flex items-center justify-between gap-2 rounded-[6px] bg-[#F1F4F2] px-3 py-1.5 text-[12px] text-[#181C1B]"
                  >
                    <button
                      type="button"
                      class="truncate text-left text-[#707974] hover:text-[#1D5C48] hover:underline"
                      @click="previewStaged(sf.file)"
                    >
                      {{ sf.file.name }}
                    </button>
                    <div class="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                        @click="previewStaged(sf.file)"
                      >
                        ดูตัวอย่าง
                      </button>
                      <button
                        type="button"
                        class="shrink-0 rounded-[6px] border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700 transition hover:bg-red-100"
                        @click="removeStagedFile(stagedFiles.indexOf(sf))"
                      >
                        ลบ
                      </button>
                    </div>
                  </li>
                  <li
                    v-for="att in (project.attachments || []).filter((a) =>
                      /หลังทำ/.test(a.docTypeName),
                    )"
                    :key="att.id"
                    class="flex items-center justify-between gap-2 rounded-[6px] bg-white px-3 py-1.5 text-[12px] text-[#181C1B]"
                  >
                    <span class="truncate text-[#181C1B]">{{ att.fileName }}</span>
                    <div class="flex shrink-0 gap-1.5">
                      <button
                        v-if="att.previewUrl"
                        type="button"
                        class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                        @click="previewAttachment(att)"
                      >
                        ดูตัวอย่าง
                      </button>
                      <button
                        type="button"
                        class="shrink-0 min-w-[56px] rounded-[6px] border border-red-200 bg-red-50 px-3 py-1.5 text-center text-[11px] text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                        :disabled="attachmentDeleting"
                        @click="deleteAttachment(att)"
                      >
                        ลบ
                      </button>
                    </div>
                  </li>
                </ul>
              </div>

              <p v-if="attachmentSaving" class="text-[12px] text-[#1D5C48]">
                <span
                  class="mr-1 inline-block h-3 w-3 animate-spin rounded-full border-2 border-[#1D5C48] border-t-transparent"
                />
                กำลังอัปโหลดไฟล์…
              </p>
            </div>

            <!-- โหมดอ่านอย่างเดียว: แสดงรายการไฟล์ -->
            <ul v-else class="mt-3 space-y-1">
              <li
                v-for="att in project.attachments || []"
                :key="att.id"
                class="flex items-center justify-between gap-2 rounded-[6px] bg-[#F8FAFC] px-3 py-1.5 text-[12px] text-[#181C1B]"
              >
                <span class="truncate">{{ att.fileName }}</span>
                <button
                  v-if="att.previewUrl"
                  type="button"
                  class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px]"
                  @click="previewAttachment(att)"
                >
                  ดูตัวอย่าง
                </button>
              </li>
              <li v-if="!(project.attachments || []).length" class="text-[12px] text-[#707974]">
                ยังไม่มีไฟล์แนบ
              </li>
            </ul>
          </div>
        </div>

        <!-- แท็บ 4: หมายเหตุ -->
        <div
          v-else-if="activeTab === 'notes'"
          class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5"
        >
          <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">หมายเหตุ</h2>
          <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
            เพิ่มหมายเหตุได้อย่างเดียว
            <template v-if="isCreateMode"> — หมายเหตุจะถูกบันทึกพร้อมการสร้างการ์ด</template>
          </p>

          <ul
            v-if="project?.notes?.length || stagedNotes.length"
            class="mt-3 space-y-2"
          >
            <li
              v-for="note in project?.notes ?? []"
              :key="note.id"
              class="rounded-[8px] border border-[#E3E8E5] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#181C1B]"
            >
              <p class="whitespace-pre-wrap">{{ note.content }}</p>
              <p v-if="formatThaiDateTime(note.createdAt)" class="mt-1.5 text-[11px] text-[#505F76]">
                เมื่อ {{ formatThaiDateTime(note.createdAt) }}
              </p>
            </li>
            <li
              v-for="(note, index) in stagedNotes"
              :key="'staged-note-' + index"
              class="flex items-start justify-between gap-2 rounded-[8px] border border-dashed border-[#BFC9C3] bg-white px-3 py-2 text-[12px] text-[#181C1B]"
            >
              <div class="min-w-0">
                <p class="whitespace-pre-wrap">{{ note.content }}</p>
                <p class="mt-1.5 text-[11px] text-[#505F76]">
                  ยังไม่บันทึก — จะถูกบันทึกเมื่อสร้างการ์ด
                </p>
              </div>
              <button
                v-if="!isReadOnly"
                type="button"
                class="shrink-0 rounded-[6px] border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700 transition hover:bg-red-100"
                @click="removeStagedNote(index)"
              >
                ลบ
              </button>
            </li>
          </ul>
          <EmptyState
            v-else
            title="ยังไม่มีหมายเหตุ"
            description="เพิ่มหมายเหตุได้ด้านล่าง"
          />

          <div v-if="!isReadOnly" class="mt-4">
            <textarea
              v-model="noteForm.content"
              rows="3"
              class="w-full resize-none rounded-[8px] border border-[#BFC9C3] bg-white px-3 py-2 text-[13px] leading-[19px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              placeholder="เพิ่มหมายเหตุ…"
            />
            <p v-if="noteError" class="mt-1 text-[11px] text-red-700">{{ noteError }}</p>
            <div class="mt-2 flex justify-end">
              <button
                type="button"
                class="h-9 rounded-[8px] bg-[#1D5C48] px-4 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
                :disabled="noteSaving || !noteForm.content.trim()"
                @click="submitNote"
              >
                {{ noteSaving ? 'กำลังบันทึก…' : 'เพิ่มหมายเหตุ' }}
              </button>
            </div>
          </div>
        </div>

        <!-- Sticky Footer: ปุ่มควบคุมชุดเดียวสำหรับทุกแท็บ -->
        <div
          class="sticky bottom-0 z-30 mt-4 flex flex-wrap items-center justify-end gap-2 rounded-[12px] border border-[#BFC9C3]/70 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur"
        >
          <span class="mr-auto text-[11px] text-[#707974]">
            แท็บ {{ activeTabIndex + 1 }} / {{ tabItems.length }}
          </span>

          <template v-if="isViewMode">
            <button
              type="button"
              class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
              @click="goBack"
            >
              ย้อนกลับ
            </button>
            <button
              v-if="!isLocked"
              type="button"
              class="h-9 rounded-[8px] bg-[#1D5C48] px-5 text-[12px] font-medium text-white transition hover:bg-[#174C3B]"
              @click="goEdit"
            >
              แก้ไขข้อมูล
            </button>
          </template>

          <template v-else-if="isCreateMode">
            <button
              type="button"
              class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
              @click="goBack"
            >
              ยกเลิก
            </button>
            <button
              v-if="activeTabIndex > 0"
              type="button"
              class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
              @click="goPrev"
            >
              ย้อนกลับ
            </button>
            <button
              type="button"
              class="h-9 rounded-[8px] bg-[#1D5C48] px-5 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="saving"
              @click="handlePrimary"
            >
              {{ saving ? 'กำลังบันทึก…' : primaryLabel }}
            </button>
          </template>

          <template v-else>
            <button
              type="button"
              class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
              @click="goBack"
            >
              ยกเลิก
            </button>
            <button
              v-if="isStartMode"
              type="button"
              class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="saving"
              @click="handleSave"
            >
              บันทึกข้อมูล
            </button>
            <button
              v-if="isDraft && !isReadOnly"
              type="button"
              class="h-9 rounded-[8px] border border-[#1D5C48] bg-[#EAF2EE] px-4 text-[12px] font-medium text-[#1D5C48] transition hover:bg-[#DCEBE4] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="saving"
              @click="requestConfirmDraft"
            >
              ยืนยันโครงการ
            </button>
            <button
              type="button"
              class="h-9 rounded-[8px] bg-[#1D5C48] px-5 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="saving || isReadOnly"
              @click="handlePrimary"
            >
              {{ saving ? 'กำลังบันทึก…' : primaryLabel }}
            </button>
          </template>
        </div>
      </template>
    </template>

    <EmptyState v-else title="ไม่พบโครงการ" description="โครงการนี้อาจถูกลบหรือไม่มีอยู่" />

    <!-- ยืนยันเปลี่ยนสถานะเป็นกำลังดำเนินการ -->
    <ConfirmDialog
      v-if="confirmStart"
      title="ยืนยันการเปลี่ยนสถานะ"
      message="ยืนยันการเปลี่ยนสถานะโครงการเป็น 'กำลังดำเนินการ' ใช่หรือไม่?"
      confirm-label="ยืนยันเปลี่ยนสถานะ"
      :loading="starting"
      @cancel="confirmStart = false"
      @confirm="confirmStartRun"
    />

    <!-- ยืนยันฉบับร่าง → บรรจุแผนพัฒนาท้องถิ่น -->
    <ConfirmDialog
      v-if="confirmDraft"
      title="ยืนยันโครงการ"
      message="ระบบจะบันทึกข้อมูลและเปลี่ยนสถานะจาก 'ฉบับร่าง' เป็น 'บรรจุแผนพัฒนาท้องถิ่น' เพื่อเผยแพร่ให้ประชาชนเห็น ใช่หรือไม่?"
      confirm-label="ยืนยันโครงการ"
      :loading="confirmingDraft"
      @cancel="confirmDraft = false"
      @confirm="confirmDraftRun"
    />

    <!-- ยืนยันสร้างโครงการใหม่ -->
    <ConfirmDialog
      v-if="confirmCreateProject"
      title="ยืนยันการสร้างโครงการ"
      message="ยืนยันสร้างโครงการใหม่ตามข้อมูลที่กรอกใช่หรือไม่?"
      confirm-label="ยืนยัน"
      :loading="saving"
      @cancel="confirmCreateProject = false"
      @confirm="confirmCreateRun"
    />

    <!-- ยืนยันบันทึกการเปลี่ยนแปลง (โหมดแก้ไข) -->
    <ConfirmDialog
      v-if="confirmSaveProject"
      title="ยืนยันการบันทึกการเปลี่ยนแปลง"
      message="ยืนยันบันทึกการแก้ไขข้อมูลโครงการนี้ใช่หรือไม่?"
      confirm-label="ยืนยัน"
      :loading="saving"
      @cancel="confirmSaveProject = false"
      @confirm="confirmSaveRun"
    />

    <!-- Toast notification -->
    <transition name="toast">
      <div
        v-if="toast"
        :class="[
          'fixed bottom-6 right-6 z-[60] max-w-[360px] rounded-[10px] border px-4 py-3 text-[13px] shadow-[0_8px_24px_rgba(15,23,42,0.18)]',
          toastType === 'success'
            ? 'border-[#1D5C48]/30 bg-[#EAF2EE] text-[#1D5C48]'
            : 'border-red-200 bg-red-50 text-red-700',
        ]"
      >
        {{ toast }}
      </div>
    </transition>

    <!-- Preview Modal -->
    <div
      v-if="previewModal"
      class="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4"
      @click.self="closePreviewModal"
    >
      <div
        class="relative flex max-h-[90vh] w-full max-w-[900px] flex-col rounded-[12px] bg-white shadow-[0_16px_40px_rgba(15,23,42,0.3)]"
      >
        <header class="flex items-center justify-between gap-3 border-b border-[#E3E8E5] px-4 py-3">
          <h3 class="truncate text-[14px] font-semibold text-[#181C1B]">
            {{ previewModal.name }}
          </h3>
          <div class="flex items-center gap-2">
            <a
              :href="previewModal.url"
              target="_blank"
              rel="noopener noreferrer"
              class="rounded-[6px] border border-[#BFC9C3] bg-white px-3 py-1.5 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
            >
              เปิดในแท็บใหม่
            </a>
            <button
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-[6px] text-[#505F76] transition hover:bg-[#F1F4F2]"
              @click="closePreviewModal"
            >
              ✕
            </button>
          </div>
        </header>
        <div class="flex min-h-[60vh] flex-1 items-center justify-center overflow-auto bg-[#F1F4F2]">
          <img
            v-if="previewModal.kind === 'image'"
            :src="previewModal.url"
            :alt="previewModal.name"
            class="max-h-[80vh] max-w-full object-contain"
          />
          <iframe
            v-else-if="previewModal.kind === 'pdf'"
            :src="previewModal.url"
            class="h-[80vh] w-full border-0"
          />
          <div v-else class="px-6 py-10 text-center">
            <p class="text-[13px] font-medium text-[#181C1B]">
              ไม่สามารถแสดงตัวอย่างไฟล์ประเภทนี้ในหน้าเว็บได้
            </p>
            <p class="mt-1 text-[12px] text-[#505F76]">
              กรุณากดปุ่ม "เปิดในแท็บใหม่" หรือ "ดาวน์โหลด" เพื่อเปิดไฟล์ด้วยโปรแกรมในเครื่อง
            </p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.3s, transform 0.3s;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(10px);
}
</style>
