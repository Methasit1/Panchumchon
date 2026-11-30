<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { currentBuddhistYear } from '@/shared/utils/buddhistYear'
import { PROJECT_STATUS } from '@/shared/constants/status'
import { STRUCTURE_STATUS_OPTIONS } from '@/shared/constants/project'
import { formatThaiDate } from '@/shared/utils/thaiDate'
import { villageLabel } from '@/shared/utils/village'
import {
  addProjectNote,
  fetchProject,
  getStartBlockers,
  setProjectAgencies,
  startProject,
  createProject,
  updateProjectCore,
  upsertProjectLocationBudget,
  upsertProjectPlan,
  getAttachmentSignedUrl,
  deleteProjectAttachment,
  uploadProjectAttachment,
} from '@/services/projects'
import {
  fetchAgencyOptions,
  fetchDocTypeOptions,
  fetchFundingSourceOptions,
  fetchInfraTypeOptions,
  fetchStrategyOptions,
  fetchVillageOptions,
} from '@/services/lookups'
import { upsertProjectBudgetYears } from '@/services/projects'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import EmptyState from '@/Admin/components/EmptyState.vue'
import StatusBadge from '@/Admin/components/StatusBadge.vue'

const route = useRoute()
const router = useRouter()

const isCreateMode = computed(() => route.name === 'admin-project-create' || route.params.projectId === 'new' || !route.params.projectId)
const projectId = computed(() => isCreateMode.value ? null : Number(route.params.projectId))

const project = ref(null)
const loading = ref(true)
const error = ref('')
const saving = ref(false)
const saveMessage = ref('')
const saveError = ref('')
const toast = ref('')
const toastType = ref('success')
const previewModal = ref(null)
let toastTimer = null
let saveTimer = null

const activeTab = ref('core')

watch(activeTab, () => {
  editingSection.value = null
})

const villages = ref([])
const infraTypes = ref([])
const agencies = ref([])
const strategies = ref([])
const fundingSources = ref([])
const docTypes = ref([])

const budgetYearOptions = computed(() => {
  const start = Number(coreForm.planYear) || currentBuddhistYear()
  const end = Number(coreForm.planEndYear) || start
  const years = []
  for (let y = Math.min(start, end); y <= Math.max(start, end); y++) years.push(y)
  if (!years.length) years.push(start)
  return years
})

const planYearOptions = computed(() => {
  const base = currentBuddhistYear()
  const years = []
  for (let i = -15; i <= 15; i++) years.push(base + i)
  return years
})

const tabItems = [
  { key: 'core', label: 'ข้อมูลโครงการ' },
  { key: 'location', label: 'พื้นที่และงบประมาณ' },
  { key: 'plan', label: 'แผนการดำเนินงาน' },
  { key: 'notes', label: 'หมายเหตุ' },
]

// Tab 1 form
const coreForm = reactive({
  name: '',
  villageId: '',
  infraTypeId: '',
  objective: '',
  structureStatus: '',
  planYear: currentBuddhistYear(),
  planEndYear: currentBuddhistYear(),
  strategyId: '',
})

// Tab 2 form
const locationForm = reactive({
  latitude: '',
  longitude: '',
  locationText: '',
  budgetAmount: '',
  fiscalYear: '',
  budgetYears: [],
  budgetYearAmounts: {},
  fundingSourceId: '',
  fundingSourceIds: [],
})

// Tab 3 form
const planForm = reactive({
  plannedStart: '',
  plannedEnd: '',
  actualStart: '',
  actualEnd: '',
  agencyIds: [],
  mainAgencyId: '',
})

const noteForm = reactive({ content: '' })
const noteSaving = ref(false)
const noteError = ref('')

const attachmentForm = reactive({ docTypeId: '', file: null })
const photoForm = reactive({ before: null, after: null })
const photoSaving = ref(false)
const photoError = ref('')

const photoDocTypeIds = computed(() => {
  const before = docTypes.value.find((d) => /ก่อนทำ/.test(d.doc_type_name))
  const after = docTypes.value.find((d) => /หลังทำ/.test(d.doc_type_name))
  return { before: before?.doc_type_id, after: after?.doc_type_id }
})

async function submitPhotos() {
  if (isReadOnly.value) return
  if (!photoForm.before && !photoForm.after) return
  photoSaving.value = true
  photoError.value = ''
  try {
    if (photoForm.before && photoDocTypeIds.value.before) {
      await uploadProjectAttachment(projectId.value, Number(photoDocTypeIds.value.before), photoForm.before)
    }
    if (photoForm.after && photoDocTypeIds.value.after) {
      await uploadProjectAttachment(projectId.value, Number(photoDocTypeIds.value.after), photoForm.after)
    }
    photoForm.before = null
    photoForm.after = null
    await loadProject()
    showSaveMessage('อัปโหลดภาพถ่ายเรียบร้อยแล้ว')
  } catch (err) {
    photoError.value = err.message
  } finally {
    photoSaving.value = false
  }
}
const attachmentSaving = ref(false)
const attachmentDeleting = ref(false)
const stagedFiles = ref([])
const showInput = reactive({ doc: true, before: true, after: true })
const attachmentError = ref('')
const previewUrl = ref('')
const previewName = ref('')
const previewLoading = ref(false)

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
  previewModal.value = { url, name: file.name, type: file.type || '' }
}

function closePreviewModal() {
  if (previewModal.value?.url?.startsWith('blob:')) {
    try { URL.revokeObjectURL(previewModal.value.url) } catch (e) {}
  }
  previewModal.value = null
}

function previewAttachment(attachment) {
  if (attachment.previewUrl) {
    previewModal.value = { url: attachment.previewUrl, name: attachment.fileName, type: '' }
  } else {
    openPreview(attachment)
  }
}

async function openPreview(attachment) {
  previewLoading.value = true
  try {
    const url = await getAttachmentSignedUrl(attachment.filePath)
    previewUrl.value = url
    previewName.value = attachment.fileName
    // เปิดในแท็บใหม่
    window.open(url, '_blank', 'noopener,noreferrer')
  } catch (err) {
    showSaveMessage(err.message, true)
  } finally {
    previewLoading.value = false
  }
}

const isLocked = computed(
  () =>
    !isCreateMode.value && (project.value?.status === PROJECT_STATUS.COMPLETED ||
    project.value?.status === PROJECT_STATUS.CANCELLED),
)

const readonly = computed(() => !isCreateMode.value && route.query.mode === 'view')
const isReadOnly = computed(() => (readonly.value && !editingSection.value) || isLocked.value)

const editingSection = ref(null)
function startEdit(section) {
  if (isLocked.value) return
  editingSection.value = section
}
function cancelEdit() {
  editingSection.value = null
}
function isEditing(section) {
  return editingSection.value === section
}

// GPS paste input
const gpsInput = ref('')
import { parseGpsInput } from '@/shared/utils/gps'

const agencyDropdownOpen = ref(false)

function applyGps() {
  const { latitude, longitude } = parseGpsInput(gpsInput.value)
  if (latitude !== null && longitude !== null) {
    locationForm.latitude = latitude
    locationForm.longitude = longitude
    gpsInput.value = `${latitude}, ${longitude}`
  }
}

const blockers = computed(() => (project.value ? getStartBlockers(project.value) : []))

async function loadLookups() {
  try {
    const [villageList, infraTypeList, agencyList, strategyList, fundingList, docTypeList] = await Promise.all([
      fetchVillageOptions(),
      fetchInfraTypeOptions(),
      fetchAgencyOptions(),
      fetchStrategyOptions(),
      fetchFundingSourceOptions(),
      fetchDocTypeOptions(),
    ])
    villages.value = villageList
    infraTypes.value = infraTypeList
    agencies.value = agencyList
    strategies.value = strategyList
    fundingSources.value = fundingList
    docTypes.value = docTypeList
  } catch (err) {
    console.error('loadLookups error:', err)
    error.value = err.message
  }
}

async function loadProject() {
  if (isCreateMode.value) { loading.value = false; return }
  loading.value = true
  error.value = ''
  try {
    const data = await fetchProject(projectId.value)
    // Pre-fetch signed URLs for attachments (so preview link works without popup blocker)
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
    coreForm.infraTypeId = data.infraTypeId ? String(data.infraTypeId) : ''
    // fallback: find by id not available; keep empty if not matched
    coreForm.objective = data.objective ?? ''
    coreForm.structureStatus = data.structureStatus ?? 'ใช้งานได้ปกติ'
    coreForm.planYear = data.planYear ?? currentBuddhistYear()
    coreForm.planEndYear = data.planEndYear ?? (data.planYear ? data.planYear + 4 : currentBuddhistYear())
    coreForm.strategyId = data.strategyId ? String(data.strategyId) : ''

    locationForm.latitude = data.location?.latitude ?? ''
    locationForm.longitude = data.location?.longitude ?? ''
    locationForm.locationText = data.location?.text ?? ''
    locationForm.budgetAmount = data.budget ?? ''
    locationForm.fiscalYear = data.location?.fiscalYear ?? ''
    locationForm.budgetYears = (data.budgetYears ?? []).slice()
    locationForm.budgetYearAmounts = { ...(data.budgetYearAmounts ?? {}) }
    locationForm.fundingSourceId = data.location?.fundingSourceId ? String(data.location.fundingSourceId) : ''
    locationForm.fundingSourceIds = data.location?.fundingSourceId ? [String(data.location.fundingSourceId)] : []

    planForm.plannedStart = data.plan?.plannedStart ?? ''
    planForm.plannedEnd = data.plan?.plannedEnd ?? ''
    planForm.actualStart = data.plan?.actualStart ?? ''
    planForm.actualEnd = data.plan?.actualEnd ?? ''
    planForm.agencyIds = (data.agencies ?? []).map((a) => a.id)
    const main = (data.agencies ?? []).find((a) => a.role === 'MAIN')
    planForm.mainAgencyId = main ? String(main.id) : (planForm.agencyIds[0] ? String(planForm.agencyIds[0]) : '')

    // sync showInput with file presence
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
    project.value = { name: '', code: '', status: 'PENDING_APPROVAL', villageName: '', mooNo: '', typeName: '', strategyName: '' }
    loading.value = false
  } else {
    await loadProject()
  }
})

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer)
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
  toastTimer = setTimeout(() => { toast.value = '' }, 4000)
  // scroll to top so banner visible
  try { window.scrollTo({ top: 0, behavior: 'smooth' }) } catch (e) {}
}

function onPlanRangeChange() {
  const y = Number(coreForm.planYear)
  if (y >= 2400 && y <= 2700) coreForm.planEndYear = y + 4
}

async function saveCore() {
  if (isReadOnly.value) return

  if (isCreateMode.value) {
    // create the card
    if (!coreForm.name.trim() || !coreForm.villageId || !coreForm.infraTypeId || !coreForm.strategyId || !coreForm.objective.trim() || !coreForm.planYear) {
      showSaveMessage('กรุณากรอกข้อมูลให้ครบ (ชื่อ, หมู่บ้าน, ประเภท,  underside..., วัตถุประสงค์, ปีแผน)', true)
      return
    }
    saving.value = true
    try {
      const created = await createProject({
        name: coreForm.name,
        villageId: Number(coreForm.villageId),
        infraTypeId: Number(coreForm.infraTypeId),
        strategyId: coreForm.strategyId,
        objective: coreForm.objective,
        planYear: Number(coreForm.planYear),
        planEndYear: Number(coreForm.planEndYear),
      })
      // navigate to edit mode
      router.replace('/admin/projects/' + created.project_id)
      await loadLookups()
      await loadProject()
      showSaveMessage('สร้างการ์ดโครงการเรียบร้อยแล้ว — ไปยังแท็บ 2')
      activeTab.value = 'location'
    } catch (err) {
      showSaveMessage(err.message, true)
    } finally {
      saving.value = false
    }
    return
  }

  saving.value = true
  try {
    await updateProjectCore(projectId.value, {
      name: coreForm.name,
      infraTypeId: Number(coreForm.infraTypeId),
      objective: coreForm.objective,
      structureStatus: coreForm.structureStatus,
      planYear: Number(coreForm.planYear),
      planEndYear: Number(coreForm.planEndYear),
      strategyId: coreForm.strategyId,
    })
    await loadProject()
    editingSection.value = null
    showSaveMessage('บันทึกข้อมูลโครงการเรียบร้อยแล้ว — ไปยังแท็บ 2')
    activeTab.value = 'location'
  } catch (err) {
    showSaveMessage(err.message, true)
  } finally {
    saving.value = false
  }
}

async function saveLocation() {
  if (isReadOnly.value) return
  saving.value = true
  try {
    await upsertProjectLocationBudget(projectId.value, {
      latitude: locationForm.latitude,
      longitude: locationForm.longitude,
      locationText: locationForm.locationText,
      budgetAmount: locationForm.budgetAmount,
      fiscalYear: locationForm.budgetYears.length ? locationForm.budgetYears[0] : locationForm.fiscalYear,
      fundingSourceId: locationForm.fundingSourceIds.length ? locationForm.fundingSourceIds[0] : locationForm.fundingSourceId,
    })
    const yearsWithAmount = locationForm.budgetYears.map((y) => ({ year: y, amount: locationForm.budgetYearAmounts[y] }))
    await upsertProjectBudgetYears(projectId.value, yearsWithAmount)
    await loadProject()
    editingSection.value = null
    showSaveMessage('บันทึกพื้นที่และงบประมาณเรียบร้อยแล้ว — ไปยังแท็บ 3')
    activeTab.value = 'plan'
  } catch (err) {
    showSaveMessage(err.message, true)
  } finally {
    saving.value = false
  }
}

async function handleStartFromForm() {
  if (!project.value || isLocked.value) return
  saving.value = true
  try {
    await startProject(projectId.value)
    await loadProject()
    showSaveMessage('เริ่มดำเนินการโครงการเรียบร้อยแล้ว')
  } catch (err) {
    showSaveMessage(err.message, true)
  } finally {
    saving.value = false
  }
}

async function savePlan() {
  if (isReadOnly.value) return

  const errors = []
  if (!planForm.plannedStart) errors.push('ต้องระบุวันที่คาดว่าจะเริ่ม')
  if (!planForm.plannedEnd) errors.push('ต้องระบุวันที่คาดว่าจะสิ้นสุด')
  if (planForm.plannedStart && planForm.plannedEnd && planForm.plannedEnd < planForm.plannedStart) {
    errors.push('วันที่คาดว่าจะสิ้นสุดต้องไม่น้อยกว่าวันที่เริ่ม')
  }
  const hasAgency = planForm.agencyIds.length > 0 || !!planForm.mainAgencyId
  if (!hasAgency) errors.push('ต้องมีหน่วยงานผู้รับผิดชอบอย่างน้อย 1 หน่วยงาน')

  if (errors.length) {
    showSaveMessage(errors.join(' / '), true)
    return
  }

  saving.value = true
  try {
    // Upload staged files first
    if (stagedFiles.value.length) {
      saving.value = true
      for (const sf of stagedFiles.value) {
        const dt = sf.docTypeId || docTypeIdForGroup(sf.group)
        if (dt) await uploadProjectAttachment(projectId.value, Number(dt), sf.file)
      }
      stagedFiles.value = []
    }
    await upsertProjectPlan(projectId.value, {
      plannedStart: planForm.plannedStart,
      plannedEnd: planForm.plannedEnd,
      actualStart: planForm.actualStart,
      actualEnd: planForm.actualEnd,
    })
    const ids = [...planForm.agencyIds.map((id) => Number(id))]
    if (planForm.mainAgencyId && !ids.includes(Number(planForm.mainAgencyId))) {
      ids.unshift(Number(planForm.mainAgencyId))
    }
    const agencyList = ids.map((id) => ({
      id: Number(id),
      role: String(id) === String(planForm.mainAgencyId) ? 'MAIN' : 'SECONDARY',
    }))
    await setProjectAgencies(projectId.value, agencyList)
    await loadProject()
    editingSection.value = null
    showSaveMessage('บันทึกแผนการดำเนินงานเรียบร้อยแล้ว')
  } catch (err) {
    showSaveMessage(err.message, true)
  } finally {
    saving.value = false
  }
}

function toggleAgency(id) {
  const idx = planForm.agencyIds.indexOf(id)
  if (idx === -1) planForm.agencyIds.push(id)
  else planForm.agencyIds.splice(idx, 1)
}

async function submitNote() {
  if (isReadOnly.value || !noteForm.content.trim()) return
  noteSaving.value = true
  noteError.value = ''
  try {
    await addProjectNote(projectId.value, noteForm.content)
    noteForm.content = ''
    await loadProject()
  } catch (err) {
    noteError.value = err.message
  } finally {
    noteSaving.value = false
  }
}

async function submitAttachment() {
  if (!attachmentForm.docTypeId && docTypes.value.length) {
    const other = docTypes.value.find((d) => /อื่น/.test(d.doc_type_name))
    attachmentForm.docTypeId = String((other ?? docTypes.value[0])?.doc_type_id ?? '')
  }
  if (isReadOnly.value || !attachmentForm.file || !attachmentForm.docTypeId) return
  attachmentSaving.value = true
  attachmentError.value = ''
  try {
    await uploadProjectAttachment(projectId.value, Number(attachmentForm.docTypeId), attachmentForm.file)
    attachmentForm.file = null
    attachmentForm.docTypeId = ''
    await loadProject()
  } catch (err) {
    attachmentError.value = err.message
  } finally {
    attachmentSaving.value = false
  }
}

async function deleteAttachment(attachment) {
  if (isLocked.value) return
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
  return d ? String(d.doc_type_id) : (docTypes.value[0] ? String(docTypes.value[0].doc_type_id) : '')
}

function onFileChangeGroup(group, event) {
  const files = event.target?.files
  if (files && files.length) {
    const dt = docTypeIdForGroup(group)
    for (const f of files) {
      stagedFiles.value.push({ file: f, group, docTypeId: dt })
    }
    showInput[group] = false
  }
  event.target.value = ''
}

function onDropGroup(group, event) {
  const files = event.dataTransfer?.files
  if (files && files.length) {
    const dt = docTypeIdForGroup(group)
    for (const f of files) {
      stagedFiles.value.push({ file: f, group, docTypeId: dt })
    }
    showInput[group] = false
  }
}

function removeStagedFile(index) {
  const g = stagedFiles.value[index]?.group
  stagedFiles.value.splice(index, 1)
  if (g && !stagedFiles.value.some((sf) => sf.group === g)) {
    showInput[g] = true
  }
}

async function submitAttachmentGroup(group) {
  if (isReadOnly.value || !attachmentForm.file) return
  if (!attachmentForm.docTypeId) attachmentForm.docTypeId = docTypeIdForGroup(group)
  if (!attachmentForm.docTypeId) return
  attachmentSaving.value = true
  attachmentError.value = ''
  try {
    await uploadProjectAttachment(projectId.value, Number(attachmentForm.docTypeId), attachmentForm.file)
    attachmentForm.file = null
    attachmentForm.docTypeId = ''
    await loadProject()
    showSaveMessage('อัปโหลดไฟล์เรียบร้อยแล้ว')
  } catch (err) {
    attachmentError.value = err.message
  } finally {
    attachmentSaving.value = false
  }
}

function onFileChange(event) {
  const files = event.target?.files
  attachmentForm.file = files && files.length ? files[0] : null
  if (attachmentForm.file && !attachmentForm.docTypeId) {
    const other = docTypes.value.find((d) => /อื่น/.test(d.doc_type_name))
    attachmentForm.docTypeId = String((other ?? docTypes.value[0])?.doc_type_id ?? '')
  }
}

function onDrop(event) {
  const files = event.dataTransfer?.files
  if (files && files.length) {
    attachmentForm.file = files[0]
    if (!attachmentForm.docTypeId) {
      const other = docTypes.value.find((d) => /อื่น/.test(d.doc_type_name))
      attachmentForm.docTypeId = String((other ?? docTypes.value[0])?.doc_type_id ?? '')
    }
  }
}

function goBack() {
  router.push('/admin/projects')
}

const statusLabel = computed(() => project.value?.status ?? '')
</script>

<template>
  <section class="text-[#181C1B]">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#BFC9C3] bg-white text-[#505F76] transition hover:bg-[#F1F4F2]"
          aria-label="กลับ"
          @click="goBack"
        >
          <AdminIcon name="chevron-left" class="h-4 w-4" />
        </button>
        <div>
          <h1 class="text-[20px] font-semibold leading-[28px]">
            {{ project?.name ?? 'เริ่มดำเนินการ / แก้ไขโครงการ' }}
          </h1>
          <p class="mt-[2px] text-[11px] leading-[17px] text-[#505F76]">
            <template v-if="!isCreateMode">
              {{ project?.code ?? '' }} · {{ project ? villageLabel(project.villageName) + ' หมู่ ' + project.mooNo : '' }}{{ project?.typeName ? ' · ประเภท: ' + project.typeName : '' }}{{ project?.strategyName ? ' · ยุทธศาสตร์: ' + project.strategyName : '' }}
            </template>
          </p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <StatusBadge v-if="!isCreateMode && project" :status="project.status" />
      </div>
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
      <div v-for="i in 3" :key="i" class="h-[120px] animate-pulse rounded-[14px] border border-[#BFC9C3]/50 bg-white" />
    </div>

    <template v-else-if="project || isCreateMode">
      <!-- Tabs -->
      <div class="mt-4 flex gap-1 border-b border-[#BFC9C3]/60">
        <button
          v-for="tab in tabItems"
          :key="tab.key"
          type="button"
          :class="[
            'px-4 py-2 text-[13px] font-medium transition border-b-2 -mb-px',
            isCreateMode && tab.key !== 'core' ? 'opacity-40 cursor-not-allowed border-transparent text-[#9AA5A0]' :
            activeTab === tab.key
              ? 'border-[#1D5C48] text-[#1D5C48]'
              : 'border-transparent text-[#505F76] hover:text-[#181C1B]',
          ]"
          @click="isCreateMode && tab.key !== 'core' ? null : (activeTab = tab.key)"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- Tab 1: Core -->
      <div v-if="activeTab === 'core'" class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">ข้อมูลโครงการ</h2>
            <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
              ข้อมูลหลักของโครงการ
            </p>
          </div>
          <button
            v-if="!isLocked && readonly && !isEditing('core')"
            type="button"
            class="flex h-8 w-8 items-center justify-center rounded-[7px] border border-[#BFC9C3] bg-white text-[#505F76] transition hover:bg-[#F1F4F2]"
            aria-label="แก้ไข"
            @click="startEdit('core')"
          >
            <AdminIcon name="edit" class="h-4 w-4" />
          </button>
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
              :disabled="isLocked || (readonly && editingSection !== activeTab)"
              class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
            />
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
                >
                  <option value="">เลือกหมู่บ้าน</option>
                  <option v-for="v in villages" :key="v.village_id" :value="v.village_id">
                    {{ villageLabel(v.village_name) }} หมู่ {{ v.moo_no }}
                  </option>
                </select>
                <AdminIcon name="chevron-down" class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]" />
              </div>
            </template>
            <template v-else>
              <p class="mt-1 rounded-[8px] border border-[#E3E8E5] bg-[#F8FAFC] px-3 py-2.5 text-[13px] text-[#505F76]">
                {{ villageLabel(project.villageName) }} หมู่ {{ project.mooNo }}
              </p>
              <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">หมู่บ้านย้ายไม่ได้หลังสร้าง (BR-04)</p>
            </template>
          </div>

          <div>
            <label class="block text-[13px] font-medium text-[#181C1B]">
              ประเภทโครงสร้างพื้นฐาน <span class="text-[#B91C1C]">*</span>
            </label>
            <div class="relative mt-1">
              <select
                v-model="coreForm.infraTypeId"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              >
                <option value="">เลือกประเภท</option>
                <option v-for="type in infraTypes" :key="type.infra_type_id" :value="type.infra_type_id">
                  {{ type.type_name }}
                </option>
              </select>
              <AdminIcon name="chevron-down" class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]" />
            </div>
          </div>

          <div class="sm:col-span-2">
            <label class="block text-[13px] font-medium text-[#181C1B]">
              วัตถุประสงค์ <span class="text-[#B91C1C]">*</span>
            </label>
            <textarea
              v-model="coreForm.objective"
              rows="3"
              maxlength="1000"
              :disabled="isLocked || (readonly && editingSection !== activeTab)"
              class="mt-1 w-full resize-none rounded-[8px] border border-[#BFC9C3] bg-white px-3 py-2 text-[13px] leading-[19px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
            />
          </div>

          <div>
            <label class="block text-[13px] font-medium text-[#181C1B]">
              ช่วงปีแผน (พ.ศ.) <span class="text-[#B91C1C]">*</span>
            </label>
            <div class="mt-1 flex items-center gap-2">
              <input
                v-model.number="coreForm.planYear"
                @input="onPlanRangeChange"
                type="number"
                min="2400"
                max="2700"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                class="h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              />
              <span class="text-[12px] text-[#505F76]">ถึง</span>
              <input
                v-model.number="coreForm.planEndYear"
                type="number"
                min="2400"
                max="2700"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                class="h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              />
            </div>
          </div>

          <div class="sm:col-span-2">
            <label class="block text-[13px] font-medium text-[#181C1B]">ยุทธศาสตร์</label>
            <div class="relative mt-1">
              <select
                v-model="coreForm.strategyId"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              >
                <option value="">เลือกยุทธศาสตร์</option>
                <option v-for="s in strategies" :key="s.strategy_id" :value="s.strategy_id">
                  {{ s.strategy_name }}
                </option>
              </select>
              <AdminIcon name="chevron-down" class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]" />
            </div>
          </div>
        </div>

        <div class="mt-4 flex justify-end gap-2">
          <button
            v-if="isEditing('core')"
            type="button"
            class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
            @click="cancelEdit"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            class="h-9 rounded-[8px] bg-[#1D5C48] px-5 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="saving || isLocked || (readonly && !isEditing('core'))"
            @click="saveCore"
          >
            {{ saving ? 'กำลังบันทึก…' : 'บันทึกแท็บ 1' }}
          </button>
        </div>
      </div>

      <!-- Tab 2: Location & Budget -->
      <div v-if="isCreateMode && activeTab === 'location'" class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
      <p class="text-[13px] text-[#505F76]">กรุณาบันทึกแท็บ 1 ก่อน เพื่อสร้างการ์ดโครงการ</p>
    </div>
    <div v-else-if="activeTab === 'location'" class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">พื้นที่และงบประมาณ</h2>
            <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
              ระบุพิกัด ที่ตั้ง วงเงิน และแหล่งเงิน
            </p>
          </div>
          <button
            v-if="!isLocked && readonly && !isEditing('location')"
            type="button"
            class="flex h-8 w-8 items-center justify-center rounded-[7px] border border-[#BFC9C3] bg-white text-[#505F76] transition hover:bg-[#F1F4F2]"
            aria-label="แก้ไข"
            @click="startEdit('location')"
          >
            <AdminIcon name="edit" class="h-4 w-4" />
          </button>
        </div>

        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label class="block text-[13px] font-medium text-[#181C1B]">ที่ตั้งโครงการ (ข้อความ)</label>
            <input
              v-model="locationForm.locationText"
              type="text"
              maxlength="500"
              :disabled="isLocked || (readonly && editingSection !== activeTab)"
              placeholder="เช่น ซอย 2 บ้านหลวง หมู่ 1"
              class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[13px] font-medium text-[#181C1B]">พิกัด GPS (วาง lat, lng)</label>
            <div class="mt-1 flex gap-2">
              <input
                v-model="gpsInput"
                type="text"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                placeholder="เช่น 18.7883, 98.9853 หรือวางลิงก์ Google Maps"
                class="h-11 flex-1 rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              />
              <button
                type="button"
                class="h-11 shrink-0 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2] disabled:opacity-50"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                @click="applyGps"
              >
                แปลงพิกัด
              </button>
            </div>
            <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
              วางพิกัด GPS แล้วกด "แปลงพิกัด" ระบบจะแยกเป็นละติจูด/ลองจิจูดให้อัตโนมัติ
            </p>
            <p v-if="locationForm.latitude && locationForm.longitude" class="mt-1 text-[11px] text-[#1D5C48]">
              พิกัดปัจจุบัน: {{ locationForm.latitude }}, {{ locationForm.longitude }}
            </p>
          </div>
          <div>
            <label class="block text-[13px] font-medium text-[#181C1B]">
              งบประมาณรวม (บาท) <span class="text-[#B91C1C]">*</span>
            </label>
            <input
              v-model="locationForm.budgetAmount"
              type="number"
              min="0"
              step="0.01"
              :disabled="isLocked || (readonly && editingSection !== activeTab)"
              class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
            />
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[13px] font-medium text-[#181C1B]">
              ปีที่อนุมัติงบประมาณ <span class="text-[#B91C1C]">*</span>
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
                  :disabled="isLocked || (readonly && editingSection !== activeTab)"
                  class="h-4 w-4 rounded border-[#BFC9C3] text-[#1D5C48] focus:ring-[#1D5C48]/20"
                />
                <span>{{ y }}</span>
                <input
                  v-if="locationForm.budgetYears.includes(y)"
                  v-model="locationForm.budgetYearAmounts[y]"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="จำนวนเงิน"
                  :disabled="isLocked || (readonly && editingSection !== activeTab)"
                  @click.stop
                  class="h-7 w-[120px] rounded-[6px] border border-[#BFC9C3] bg-white px-2 text-[11px] text-[#181C1B] outline-none focus:border-[#1D5C48]"
                />
              </div>
            </div>
            <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
              เลือกปีที่โครงการนี้ได้รับอนุมัติงบประมาณ (เลือกได้หลายปี)
            </p>
          </div>
          <div class="sm:col-span-2">
            <label class="block text-[13px] font-medium text-[#181C1B]">
              แหล่งเงิน <span class="text-[#B91C1C]">*</span>
            </label>
            <div class="relative mt-1">
              <select
                v-model="locationForm.fundingSourceId"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              >
                <option value="">เลือกแหล่งเงิน</option>
                <option v-for="source in fundingSources" :key="source.funding_source_id" :value="source.funding_source_id">
                  {{ source.source_name }}
                </option>
              </select>
              <AdminIcon name="chevron-down" class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]" />
            </div>
          </div>
        </div>

        <div class="mt-4 flex justify-end gap-2">
          <button
            v-if="isEditing('location')"
            type="button"
            class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
            @click="cancelEdit"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            class="h-9 rounded-[8px] bg-[#1D5C48] px-5 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="saving || isLocked || (readonly && !isEditing('location'))"
            @click="saveLocation"
          >
            {{ saving ? 'กำลังบันทึก…' : 'บันทึกแท็บ 2' }}
          </button>
        </div>
      </div>

      <!-- Tab 3: Plan, agencies, attachments, notes -->
      <div v-if="isCreateMode && activeTab === 'plan'" class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
      <p class="text-[13px] text-[#505F76]">กรุณาบันทึกแท็บ 1 ก่อน เพื่อสร้างการ์ดโครงการ</p>
    </div>
    <div v-else-if="activeTab === 'plan'" class="mt-4 space-y-4">
        <!-- Attachments (มาก่อนแผนการดำเนินงาน) -->
        <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
            </div>
            
          </div>

          <div v-if="!isLocked && (readonly ? isEditing('plan') : true)" class="mt-4 space-y-4">
            <!-- 1. เอกสารประกอบ (บังคับ) -->
            <div class="rounded-[10px] border border-[#BFC9C3]/70 bg-[#F1F4F2]/40 p-4">
              <h3 class="text-[13px] font-semibold text-[#181C1B]">เอกสารประกอบ <span class="text-[#B91C1C]">*</span></h3>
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
                  :disabled="isLocked || (readonly && !isEditing('plan'))"
                  @change="(e) => onFileChangeGroup('doc', e)"
                />
                <p class="mt-2 text-[10px] text-[#707974]">ลากไฟล์มาวาง (Drag & Drop) หรือเลือกไฟล์</p>
              </div>
              <button
                v-else
                type="button"
                class="mt-2 text-[11px] text-[#1D5C48] hover:underline"
                @click="showInput.doc = true"
              >
                + เพิ่มไฟล์
              </button>
              <!-- ไฟล์ในกลุ่มนี้ -->
              <ul v-if="stagedFiles.filter(sf => sf.group === 'doc').length || (project.attachments || []).filter(a => !/ก่อนทำ|หลังทำ/.test(a.docTypeName)).length" class="mt-2 space-y-1">
                <li
                  v-for="(sf, idx) in stagedFiles.filter(sf => sf.group === 'doc')"
                  :key="'s'+idx"
                  class="flex items-center justify-between gap-2 rounded-[6px] bg-[#F1F4F2] px-3 py-1.5 text-[12px] text-[#181C1B]"
                >
                  <button type="button" class="truncate text-[#707974] hover:text-[#1D5C48] hover:underline text-left" @click="previewStaged(sf.file)">{{ sf.file.name }}</button>
                  <div class="flex shrink-0 gap-1.5">
                    <button type="button" class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]" @click="previewStaged(sf.file)">ดูตัวอย่าง</button>
                    <button type="button" class="shrink-0 rounded-[6px] border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700 transition hover:bg-red-100" @click="removeStagedFile(stagedFiles.indexOf(sf))">ลบ</button>
                  </div>
                </li>
              </ul>
                <li
                  v-for="att in (project.attachments || []).filter(a => !/ก่อนทำ|หลังทำ/.test(a.docTypeName))"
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
                      v-if="!isLocked && (readonly ? isEditing('plan') : true)"
                      type="button"
                      class="shrink-0 min-w-[56px] rounded-[6px] border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] text-red-700 transition hover:bg-red-100 disabled:opacity-50 text-center"
                      :disabled="attachmentDeleting"
                      @click="deleteAttachment(att)"
                    >
                      ลบ
                    </button>
                  </div>
                </li>
              <p v-if="attachmentError" class="mt-2 text-[11px] text-red-700">{{ attachmentError }}</p>
            </div>

            <!-- 2. ภาพถ่ายก่อนทำ (ไม่บังคับ) -->
            <div class="rounded-[10px] border border-[#BFC9C3]/70 bg-[#F1F4F2]/40 p-4">
              <h3 class="text-[13px] font-semibold text-[#181C1B]">ภาพถ่ายก่อนทำ (ไม่บังคับ)</h3>
              <div
                v-if="showInput.before"
                class="mt-2 flex flex-col items-center justify-center rounded-[8px] border-2 border-dashed border-[#BFC9C3] bg-white px-4 py-4 text-[12px] text-[#505F76]"
                @dragover.prevent
                @drop.prevent="onDropGroup('before', $event)"
              >
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  class="block w-full text-[12px] text-[#505F76] file:mr-2 file:rounded-[6px] file:border-0 file:bg-[#1D5C48] file:px-3 file:py-1.5 file:text-[12px] file:font-medium file:text-white hover:file:bg-[#174C3B]"
                  :disabled="isLocked || (readonly && !isEditing('plan'))"
                  @change="(e) => onFileChangeGroup('before', e)"
                />
                <p class="mt-2 text-[10px] text-[#707974]">ลากไฟล์มาวาง (Drag & Drop) หรือเลือกไฟล์</p>
              </div>
              <button
                v-else
                type="button"
                class="mt-2 text-[11px] text-[#1D5C48] hover:underline"
                @click="showInput.before = true"
              >
                + เพิ่มไฟล์
              </button>
              <ul v-if="stagedFiles.filter(sf => sf.group === 'before').length || (project.attachments || []).filter(a => /ก่อนทำ/.test(a.docTypeName)).length" class="mt-2 space-y-1">
                <li
                  v-for="(sf, idx) in stagedFiles.filter(sf => sf.group === 'before')"
                  :key="'sb'+idx"
                  class="flex items-center justify-between gap-2 rounded-[6px] bg-[#F1F4F2] px-3 py-1.5 text-[12px] text-[#181C1B]"
                >
                  <button type="button" class="truncate text-[#707974] hover:text-[#1D5C48] hover:underline text-left" @click="previewStaged(sf.file)">{{ sf.file.name }}</button>
                  <div class="flex shrink-0 gap-1.5">
                    <button type="button" class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]" @click="previewStaged(sf.file)">ดูตัวอย่าง</button>
                    <button type="button" class="shrink-0 rounded-[6px] border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700 transition hover:bg-red-100" @click="removeStagedFile(stagedFiles.indexOf(sf))">ลบ</button>
                  </div>
                </li>
                <li
                  v-for="att in (project.attachments || []).filter(a => /ก่อนทำ/.test(a.docTypeName))"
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
                      v-if="!isLocked && (readonly ? isEditing('plan') : true)"
                      type="button"
                      class="shrink-0 min-w-[56px] rounded-[6px] border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] text-red-700 transition hover:bg-red-100 disabled:opacity-50 text-center"
                      :disabled="attachmentDeleting"
                      @click="deleteAttachment(att)"
                    >
                      ลบ
                    </button>
                  </div>
                </li>
              </ul>
            </div>

            <!-- 3. ภาพถ่ายหลังทำ (ไม่บังคับ) -->
            <div class="rounded-[10px] border border-[#BFC9C3]/70 bg-[#F1F4F2]/40 p-4">
              <h3 class="text-[13px] font-semibold text-[#181C1B]">ภาพถ่ายหลังทำ (ไม่บังคับ)</h3>
              <div
                v-if="showInput.after"
                class="mt-2 flex flex-col items-center justify-center rounded-[8px] border-2 border-dashed border-[#BFC9C3] bg-white px-4 py-4 text-[12px] text-[#505F76]"
                @dragover.prevent
                @drop.prevent="onDropGroup('after', $event)"
              >
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  class="block w-full text-[12px] text-[#505F76] file:mr-2 file:rounded-[6px] file:border-0 file:bg-[#1D5C48] file:px-3 file:py-1.5 file:text-[12px] file:font-medium file:text-white hover:file:bg-[#174C3B]"
                  :disabled="isLocked || (readonly && !isEditing('plan'))"
                  @change="(e) => onFileChangeGroup('after', e)"
                />
                <p class="mt-2 text-[10px] text-[#707974]">ลากไฟล์มาวาง (Drag & Drop) หรือเลือกไฟล์</p>
              </div>
              <button
                v-else
                type="button"
                class="mt-2 text-[11px] text-[#1D5C48] hover:underline"
                @click="showInput.after = true"
              >
                + เพิ่มไฟล์
              </button>
              <ul v-if="stagedFiles.filter(sf => sf.group === 'after').length || (project.attachments || []).filter(a => /หลังทำ/.test(a.docTypeName)).length" class="mt-2 space-y-1">
                <li
                  v-for="(sf, idx) in stagedFiles.filter(sf => sf.group === 'after')"
                  :key="'sa'+idx"
                  class="flex items-center justify-between gap-2 rounded-[6px] bg-[#F1F4F2] px-3 py-1.5 text-[12px] text-[#181C1B]"
                >
                  <button type="button" class="truncate text-[#707974] hover:text-[#1D5C48] hover:underline text-left" @click="previewStaged(sf.file)">{{ sf.file.name }}</button>
                  <div class="flex shrink-0 gap-1.5">
                    <button type="button" class="shrink-0 rounded-[6px] border border-[#BFC9C3] bg-white px-2 py-1 text-[11px] text-[#181C1B] transition hover:bg-[#F1F4F2]" @click="previewStaged(sf.file)">ดูตัวอย่าง</button>
                    <button type="button" class="shrink-0 rounded-[6px] border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700 transition hover:bg-red-100" @click="removeStagedFile(stagedFiles.indexOf(sf))">ลบ</button>
                  </div>
                </li>
                <li
                  v-for="att in (project.attachments || []).filter(a => /หลังทำ/.test(a.docTypeName))"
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
                      v-if="!isLocked && (readonly ? isEditing('plan') : true)"
                      type="button"
                      class="shrink-0 min-w-[56px] rounded-[6px] border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] text-red-700 transition hover:bg-red-100 disabled:opacity-50 text-center"
                      :disabled="attachmentDeleting"
                      @click="deleteAttachment(att)"
                    >
                      ลบ
                    </button>
                  </div>
                </li>
              </ul>
            </div>
            <!-- กำลังอัปโหลด -->
            <p v-if="attachmentSaving" class="text-[12px] text-[#1D5C48]">
              <span class="inline-block h-3 w-3 animate-spin rounded-full border-2 border-[#1D5C48] border-t-transparent mr-1"></span>
              กำลังอัปโหลดไฟล์…
            </p>

        </div>

        <div class="h-6"></div>

        <!-- Plan (หลังเอกสารประกอบ) -->
        <div class="rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">แผนการดำเนินงาน</h2>
              <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">
                วันที่คาดว่าจะเริ่ม/สิ้นสุด และวันที่เริ่ม/สิ้นสุดจริง
              </p>
            </div>
            <button
              v-if="!isLocked && readonly && !isEditing('plan')"
              type="button"
              class="flex h-8 w-8 items-center justify-center rounded-[7px] border border-[#BFC9C3] bg-white text-[#505F76] transition hover:bg-[#F1F4F2]"
              aria-label="แก้ไข"
              @click="startEdit('plan')"
            >
              <AdminIcon name="edit" class="h-4 w-4" />
            </button>
          </div>

          <div class="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label class="block text-[13px] font-medium text-[#181C1B]">
                วันที่คาดว่าจะเริ่ม <span class="text-[#B91C1C]">*</span>
              </label>
              <input
                v-model="planForm.plannedStart"
                type="date"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              />
            </div>
            <div>
              <label class="block text-[13px] font-medium text-[#181C1B]">
                วันที่คาดว่าจะสิ้นสุด <span class="text-[#B91C1C]">*</span>
              </label>
              <input
                v-model="planForm.plannedEnd"
                type="date"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              />
            </div>

          </div>

          <div class="mt-4">
            <label class="block text-[13px] font-medium text-[#181C1B]">
              หน่วยงานผู้รับผิดชอบหลัก (MAIN) <span class="text-[#B91C1C]">*</span>
            </label>
            <div class="relative mt-1">
              <select
                v-model="planForm.mainAgencyId"
                :disabled="isLocked || (readonly && editingSection !== activeTab)"
                class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
              >
                <option value="">เลือกหน่วยงานหลัก</option>
                <option v-for="agency in agencies.filter(a => a.agency_type === 'OPTH')" :key="agency.agency_id" :value="agency.agency_id">
                  {{ agency.agency_name }}
                </option>
              </select>
              <AdminIcon name="chevron-down" class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]" />
            </div>
          </div>

          <div class="mt-4">
            <label class="block text-[13px] font-medium text-[#181C1B]">
              หน่วยงานผู้รับผิดชอบรอง (SECONDARY)
            </label>
            <div class="mt-1 flex flex-wrap gap-3">
              <label
                v-for="agency in agencies.filter(a => a.agency_type === 'EXTERNAL')"
                :key="agency.agency_id"
                class="inline-flex items-center gap-1.5 text-[12px] text-[#181C1B]"
              >
                <input
                  type="checkbox"
                  :value="agency.agency_id"
                  v-model="planForm.agencyIds"
                  :disabled="isLocked || (readonly && editingSection !== activeTab)"
                  class="h-4 w-4 rounded border-[#BFC9C3] text-[#1D5C48] focus:ring-[#1D5C48]/20"
                />
                <span>{{ agency.agency_name }}</span>
              </label>
            </div>
            <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
              หน่วยงานหลักจะถูก แยกจากรายการรองอัตโนมัติ
            </p>
          </div>

          <div class="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              class="h-9 rounded-[8px] bg-[#1D5C48] px-5 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="saving || isLocked || (readonly && !isEditing('plan'))"
              @click="savePlan"
            >
              {{ saving ? 'กำลังบันทึก…' : 'บันทึกแท็บ 3 (แผน/หน่วยงาน)' }}
            </button>
            <button
              v-if="!isCreateMode && project.status === 'PENDING_APPROVAL'"
              type="button"
              class="h-9 rounded-[8px] bg-[#1D5C48] px-5 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="saving || isLocked || blockers.length > 0"
              @click="handleStartFromForm"
            >
              เริ่มดำเนินการ
            </button>
            <button
              v-if="isEditing('plan')"
              type="button"
              class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
              @click="cancelEdit"
            >
              ยกเลิก
            </button>
          </div>
        </div>

        </div>
        </div>
      <div v-else-if="activeTab === 'notes'" class="mt-4 rounded-[14px] border border-[#BFC9C3]/70 bg-white p-5">
        <h2 class="text-[16px] font-semibold leading-[22px] text-[#181C1B]">หมายเหตุ</h2>
        <p class="mt-1 text-[11px] leading-[17px] text-[#505F76]">เพิ่มหมายเหตุได้อย่างเดียว (BR-12)</p>

        <ul v-if="project.notes?.length" class="mt-3 space-y-2">
          <li
            v-for="note in project.notes"
            :key="note.id"
            class="rounded-[8px] border border-[#E3E8E5] bg-[#F8FAFC] px-3 py-2 text-[12px] text-[#181C1B]"
          >
            <p class="whitespace-pre-wrap">{{ note.content }}</p>
            <p class="mt-1 text-[10px] text-[#707974]">{{ note.createdAt }}</p>
          </li>
        </ul>
        <EmptyState v-else title="ยังไม่มีหมายเหตุ" description="เพิ่มหมายเหตุได้ด้านล่าง" />

        <div v-if="!isLocked" class="mt-4">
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

    </template>

    <EmptyState v-else title="ไม่พบโครงการ" description="โครงการนี้อาจถูกลบหรือไม่มีอยู่" />

    <!-- Toast notification (fixed) -->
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
      <div class="relative flex max-h-[90vh] w-full max-w-[900px] flex-col rounded-[12px] bg-white shadow-[0_16px_40px_rgba(15,23,42,0.3)]">
        <header class="flex items-center justify-between gap-3 border-b border-[#E3E8E5] px-4 py-3">
          <h3 class="truncate text-[14px] font-semibold text-[#181C1B]">{{ previewModal.name }}</h3>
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
        <div class="min-h-[60vh] flex-1 overflow-auto bg-[#F1F4F2] flex items-center justify-center">
          <img
            v-if="/image\//.test(previewModal.type)"
            :src="previewModal.url"
            :alt="previewModal.name"
            class="max-h-[80vh] max-w-full object-contain"
          />
          <iframe
            v-else
            :src="previewModal.url"
            class="h-[80vh] w-full border-0"
          />
        </div>
      </div>
    </div>

  </section>
</template>

<style scoped>
.toast-enter-active, .toast-leave-active { transition: opacity 0.3s, transform 0.3s; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(10px); }
</style>
