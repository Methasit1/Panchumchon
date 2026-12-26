<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  MASTER_KINDS,
  MASTER_ORDER,
  MASTER_SUBTITLE,
} from '@/shared/constants/masterData'
import {
  createMasterOption,
  deleteMasterOption,
  fetchMasterCounts,
  fetchMasterOptions,
  updateMasterOption,
} from '@/services/masterData'
import {
  createPlanPeriod,
  deletePlanPeriod,
  fetchPlanPeriodsWithCounts,
  updatePlanPeriod,
} from '@/services/planPeriods'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import ConfirmDialog from '@/Admin/components/ConfirmDialog.vue'
import EmptyState from '@/Admin/components/EmptyState.vue'
import MasterDataTabs from '@/Admin/components/MasterDataTabs.vue'
import MasterOptionModal from '@/Admin/components/MasterOptionModal.vue'
import PlanPeriodModal from '@/Admin/components/PlanPeriodModal.vue'

const route = useRoute()
const router = useRouter()

const kind = computed(() => MASTER_KINDS[route.meta.masterKind] ?? MASTER_KINDS.infra)
const isPlanPeriod = computed(() => kind.value.key === 'planPeriod')
const summaryItems = computed(() => MASTER_ORDER.map((key) => MASTER_KINDS[key]))

const options = ref([])
const counts = ref({ planPeriod: 0, village: 0, infra: 0, agency: 0, funding: 0, strategy: 0 })
const loading = ref(true)
const error = ref('')

const formOpen = ref(false)
const editing = ref(null)
const saving = ref(false)
const formError = ref('')

// เมนู "การจัดการ" เปิดได้ทีละแถว
const openMenuId = ref(null)

const notice = ref('')
let noticeTimer = null

function showNotice(message) {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 4000)
}

function closeMenu() {
  openMenuId.value = null
}

function toggleMenu(id) {
  openMenuId.value = openMenuId.value === id ? null : id
}

function handleDocumentClick(event) {
  if (!event.target.closest('[data-row-menu]')) closeMenu()
}

function handleEscape(event) {
  if (event.key === 'Escape') closeMenu()
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [list, countMap] = await Promise.all([
      isPlanPeriod.value
        ? fetchPlanPeriodsWithCounts().then((periods) =>
            periods.map((period) => ({ ...period, name: period.label })),
          )
        : fetchMasterOptions(kind.value.key),
      fetchMasterCounts(),
    ])
    options.value = list
    counts.value = countMap
  } catch (err) {
    error.value = err.message
    options.value = []
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleEscape)
  if (route.query.create === '1') openCreate()
  load()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleEscape)
  if (noticeTimer) clearTimeout(noticeTimer)
})

// สลับแท็บ (เส้นทาง) แต่ใช้ component เดิม → ต้องโหลดข้อมูลใหม่เอง
watch(
  () => route.meta.masterKind,
  () => {
    closeMenu()
    formOpen.value = false
    editing.value = null
    formError.value = ''
    if (route.query.create === '1') openCreate()
    load()
  },
)

function openCreate() {
  closeMenu()
  editing.value = null
  formError.value = ''
  formOpen.value = true
}

function openEdit(option) {
  closeMenu()
  editing.value = option
  formError.value = ''
  formOpen.value = true
}

// เมนู "ลบ" = ลบข้อมูลจริงออกจากฐานข้อมูล (ห้ามลบถ้าถูกใช้งานในโครงการ)
const deleteTarget = ref(null)
const deleting = ref(false)
const deleteError = ref('')

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target) return

  // ปิดการ์ดยืนยันทันที — ถ้าลบไม่สำเร็จจะแจ้งเตือนที่แถบด้านล่าง
  deleteTarget.value = null

  deleting.value = true
  deleteError.value = ''
  try {
    if (isPlanPeriod.value) {
      await deletePlanPeriod(target)
    } else {
      await deleteMasterOption(kind.value.key, target.id)
    }
    showNotice(`ลบ "${target.name}" ออกจากระบบแล้ว`)
    await load()
  } catch (err) {
    deleteError.value = err.message
  } finally {
    deleting.value = false
  }
}

function askDelete(option) {
  closeMenu()
  deleteError.value = ''
  deleteTarget.value = option
}

function cancelDelete() {
  if (deleting.value) return
  deleteTarget.value = null
  deleteError.value = ''
}

function isOptionActive(option) {
  return option?.isActive !== false
}

const deleteMessage = computed(() => {
  const target = deleteTarget.value
  if (!target) return ''

  const lines = [
    `ต้องการลบ "${target.name}" ออกจากฐานข้อมูลหรือไม่?`,
    'การลบไม่สามารถย้อนกลับได้',
  ]
  if (target.projectCount > 0) {
    lines.push('', `ยังมีโครงการสถานะ ร่าง/บรรจุแผนพัฒนาท้องถิ่น/อนุมัติงบประมาณ/กำลังดำเนินการ อยู่ ${target.projectCount} โครงการ จึงลบช่วงนี้ไม่ได้`)
  }
  return lines.join('\n')
})

function closeForm() {
  if (saving.value) return
  formOpen.value = false
  editing.value = null
  formError.value = ''

  if (route.query.create) {
    const query = { ...route.query }
    delete query.create
    router.replace({ query })
  }
}

async function handleSubmit(payload) {
  saving.value = true
  formError.value = ''
  try {
    if (isPlanPeriod.value) {
      if (editing.value) {
        await updatePlanPeriod(editing.value.id, payload)
        showNotice(`บันทึกช่วงปีแผน ${payload.startYear}–${payload.endYear} แล้ว`)
      } else {
        await createPlanPeriod(payload)
        showNotice(`เพิ่มช่วงปีแผน ${payload.startYear}–${payload.endYear} เรียบร้อยแล้ว`)
      }

      formOpen.value = false
      editing.value = null

      if (route.query.create) {
        const query = { ...route.query }
        delete query.create
        router.replace({ query })
      }

      await load()
      return
    }

    if (editing.value) {
      await updateMasterOption(kind.value.key, editing.value.id, {
        name: payload.name,
        isActive: payload.isActive,
        agencyType: payload.agencyType,
      })
      showNotice(`บันทึกการแก้ไข "${payload.name}" แล้ว`)
    } else {
      await createMasterOption(kind.value.key, payload.name, { agencyType: payload.agencyType })
      showNotice(`เพิ่ม "${payload.name}" เรียบร้อยแล้ว`)
    }

    formOpen.value = false
    editing.value = null

    if (route.query.create) {
      const query = { ...route.query }
      delete query.create
      router.replace({ query })
    }

    await load()
  } catch (err) {
    formError.value = err.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="text-[#181C1B]">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="text-[20px] font-semibold leading-[28px]">{{ kind.pageTitle }}</h1>
        <p class="mt-[2px] max-w-[640px] text-[11px] leading-[17px] text-[#505F76]">
          {{ MASTER_SUBTITLE }}
        </p>
      </div>

      <button
        type="button"
        class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[13px] font-medium text-white transition hover:bg-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
        @click="openCreate"
      >
        <AdminIcon name="plus" class="h-4 w-4" />
        {{ isPlanPeriod ? 'เพิ่มช่วงปีแผน' : 'เพิ่มตัวเลือก' }}
      </button>
    </div>

    <p
      v-if="notice"
      role="status"
      class="mt-3 rounded-[8px] border border-[#1D5C48]/30 bg-[#EAF2EE] px-4 py-2 text-[12px] text-[#1D5C48]"
    >
      {{ notice }}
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
        @click="load"
      >
        ลองอีกครั้ง
      </button>
    </p>

    <!-- แท็บสรุปจำนวนของทุกชนิด (ใช้ component เดียวกับหน้าหมู่บ้าน) -->
    <MasterDataTabs :items="summaryItems" :active-key="kind.key" :counts="counts" />

    <div class="mt-3 space-y-3">
      <template v-if="loading">
        <div
          v-for="index in 3"
          :key="index"
          class="h-[112px] animate-pulse rounded-[14px] border border-[#BFC9C3]/50 bg-white"
        />
      </template>

      <template v-else-if="options.length">
        <article
          v-for="option in options"
          :key="option.id"
          :class="[
            'flex flex-wrap items-center justify-between gap-3 rounded-[14px] border px-5 py-[18px] transition',
            isOptionActive(option) ? 'border-[#BFC9C3]/70 bg-white' : 'border-[#E3E8E5] bg-[#F8FAFC]',
          ]"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2
                :class="[
                  'text-[17px] font-semibold leading-[24px]',
                  isOptionActive(option) ? 'text-[#181C1B]' : 'text-[#9AA5A0]',
                ]"
              >
                {{ option.name }}
              </h2>
              <span
                v-if="!isOptionActive(option)"
                class="inline-flex items-center gap-[5px] rounded-full border border-[#BFC9C3]/70 bg-white px-2 py-[3px] text-[10px] leading-none text-[#707974]"
              >
                <span class="h-[5px] w-[5px] rounded-full bg-[#9AA5A0]" />
                ปิดใช้งาน
              </span>
            </div>

            <template v-if="isPlanPeriod">
              <p
                :class="[
                  'mt-[3px] text-[13px] leading-[19px]',
                  isOptionActive(option) ? 'text-[#505F76]' : 'text-[#9AA5A0]',
                ]"
              >
                ร่าง {{ option.draftCount ?? 0 }} ·
                บรรจุแผนพัฒนาท้องถิ่น {{ option.pendingCount ?? 0 }} ·
                อนุมัติงบประมาณ {{ option.budgetApprovedCount ?? 0 }} ·
                กำลังดำเนินการ {{ option.inProgressCount ?? 0 }} ·
                เสร็จสิ้น {{ option.completedCount ?? 0 }} ·
                ยกเลิก {{ option.cancelledCount ?? 0 }}
              </p>
              <p class="mt-[5px] flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] leading-[16px]">
                <span
                  :class="[
                    'inline-flex items-center rounded-full border px-2 py-[2px] font-medium',
                    option.projectCount > 0
                      ? 'border-[#F3D9A4] bg-[#FDF6D8] text-[#8A6A00]'
                      : 'border-[#B7DCC9] bg-[#EAF6EF] text-[#1D5C48]',
                  ]"
                  title="ลบได้เมื่อไม่มีโครงการสถานะ ร่าง/บรรจุแผนพัฒนาท้องถิ่น/อนุมัติงบประมาณ/กำลังดำเนินการ"
                >
                  {{ option.projectCount > 0 ? 'ลบไม่ได้' : 'ลบได้' }}
                </span>
                <span :class="isOptionActive(option) ? 'text-[#707974]' : 'text-[#9AA5A0]'">
                  {{ option.projectCount > 0
                    ? `ติดโครงการที่ยังดำเนินการ ${option.projectCount} โครงการ`
                    : 'ไม่มีโครงการที่ติดสถานะบล็อกการลบ' }}
                </span>
              </p>
            </template>
            <p
              v-else
              :class="[
                'mt-[3px] text-[13px] leading-[19px]',
                isOptionActive(option) ? 'text-[#505F76]' : 'text-[#9AA5A0]',
              ]"
            >
              {{ option.projectCount }} โครงการ
            </p>
          </div>

          <div class="relative shrink-0" data-row-menu>
            <button
              type="button"
              class="flex h-9 items-center gap-1.5 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
              aria-haspopup="menu"
              :aria-expanded="openMenuId === option.id"
              @click="toggleMenu(option.id)"
            >
              การจัดการ
              <AdminIcon name="chevron-down" class="h-3.5 w-3.5 text-[#707974]" />
            </button>

            <div
              v-if="openMenuId === option.id"
              role="menu"
              class="absolute right-0 top-[38px] z-20 w-[148px] overflow-hidden rounded-[8px] border border-[#BFC9C3] bg-white py-1 shadow-[0_8px_20px_rgba(15,23,42,0.12)]"
            >
              <button
                type="button"
                role="menuitem"
                class="flex w-full items-center px-3 py-2 text-left text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                @click="openEdit(option)"
              >
                แก้ไข
              </button>
              <button
                type="button"
                role="menuitem"
                class="flex w-full items-center border-t border-[#E3E8E5] px-3 py-2 text-left text-[12px] text-[#B91C1C] transition hover:bg-red-50"
                @click="askDelete(option)"
              >
                ลบ
              </button>
            </div>
          </div>
        </article>
      </template>

      <EmptyState
        v-else
        :title="kind.emptyLabel"
        description="เพิ่มตัวเลือกแรก เพื่อให้เจ้าหน้าที่กรอกโครงการได้ครบถ้วน"
      >
        <button
          type="button"
          class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[12px] font-medium text-white transition hover:bg-[#174C3B]"
          @click="openCreate"
        >
          <AdminIcon name="plus" class="h-4 w-4" />
          {{ isPlanPeriod ? 'เพิ่มช่วงปีแผน' : 'เพิ่มตัวเลือก' }}
        </button>
      </EmptyState>
    </div>

    <MasterOptionModal
      v-if="formOpen && !isPlanPeriod"
      :kind="kind"
      :option="editing"
      :submitting="saving"
      :error="formError"
      @close="closeForm"
      @submit="handleSubmit"
    />

    <PlanPeriodModal
      v-if="formOpen && isPlanPeriod"
      :option="editing"
      :submitting="saving"
      :error="formError"
      @close="closeForm"
      @submit="handleSubmit"
    />

    <ConfirmDialog
      v-if="deleteTarget"
      :title="isPlanPeriod ? 'ลบช่วงปีแผน' : 'ลบข้อมูลพื้นฐาน'"
      :message="deleteMessage"
      confirm-label="ยืนยันลบ"
      tone="danger"
      :loading="deleting"
      @cancel="cancelDelete"
      @confirm="confirmDelete"
    />

    <p
      v-if="deleteError"
      role="alert"
      class="fixed bottom-6 left-1/2 z-[70] w-[min(92vw,460px)] -translate-x-1/2 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-[12px] leading-[18px] text-red-700 shadow-[0_8px_24px_rgba(15,23,42,0.18)]"
    >
      {{ deleteError }}
    </p>
  </section>
</template>
