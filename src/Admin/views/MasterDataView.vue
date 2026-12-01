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
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import ConfirmDialog from '@/Admin/components/ConfirmDialog.vue'
import EmptyState from '@/Admin/components/EmptyState.vue'
import MasterOptionModal from '@/Admin/components/MasterOptionModal.vue'

const route = useRoute()
const router = useRouter()

const kind = computed(() => MASTER_KINDS[route.meta.masterKind] ?? MASTER_KINDS.infra)
const summaryItems = computed(() => MASTER_ORDER.map((key) => MASTER_KINDS[key]))

const options = ref([])
const counts = ref({ village: 0, infra: 0, agency: 0, funding: 0, strategy: 0 })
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
      fetchMasterOptions(kind.value.key),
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

  deleting.value = true
  deleteError.value = ''
  try {
    await deleteMasterOption(kind.value.key, target.id)
    showNotice(`ลบ "${target.name}" ออกจากระบบแล้ว`)
    deleteTarget.value = null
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

const deleteMessage = computed(() => {
  const target = deleteTarget.value
  if (!target) return ''

  const lines = [
    `ต้องการลบ "${target.name}" ออกจากฐานข้อมูลหรือไม่?`,
    'การลบไม่สามารถย้อนกลับได้',
  ]
  if (target.projectCount > 0) {
    lines.push('', `ข้อมูลนี้ถูกใช้งานใน ${target.projectCount} โครงการ จึงจะลบไม่ได้`)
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
    if (editing.value) {
      await updateMasterOption(kind.value.key, editing.value.id, {
        name: payload.name,
        isActive: editing.value.isActive,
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
        เพิ่มตัวเลือก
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

    <!-- สรุปจำนวนตัวเลือกของทั้ง 3 ชนิด + ใช้เป็นแท็บสลับหน้า -->
    <div class="mt-3 grid gap-3 sm:grid-cols-3">
      <RouterLink
        v-for="item in summaryItems"
        :key="item.key"
        :to="item.path"
        :aria-current="item.key === kind.key ? 'page' : undefined"
        :class="[
          'flex items-center justify-between gap-3 rounded-[10px] border bg-white px-5 py-[14px] text-[14px] leading-none transition',
          item.key === kind.key
            ? 'border-[#1D5C48] font-medium text-[#181C1B] shadow-[0_0_0_1px_rgba(29,92,72,0.15)]'
            : 'border-[#BFC9C3]/70 text-[#181C1B] hover:border-[#9AA5A0]',
        ]"
      >
        <span>{{ item.summaryLabel }}</span>
        <span class="text-[16px] font-semibold">{{ counts[item.key] ?? 0 }}</span>
      </RouterLink>
    </div>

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
            option.isActive ? 'border-[#BFC9C3]/70 bg-white' : 'border-[#E3E8E5] bg-[#F8FAFC]',
          ]"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2
                :class="[
                  'text-[17px] font-semibold leading-[24px]',
                  option.isActive ? 'text-[#181C1B]' : 'text-[#9AA5A0]',
                ]"
              >
                {{ option.name }}
              </h2>
              <span
                v-if="!option.isActive"
                class="inline-flex items-center gap-[5px] rounded-full border border-[#BFC9C3]/70 bg-white px-2 py-[3px] text-[10px] leading-none text-[#707974]"
              >
                <span class="h-[5px] w-[5px] rounded-full bg-[#9AA5A0]" />
                ปิดใช้งาน
              </span>
            </div>

            <p
              :class="[
                'mt-[3px] text-[13px] leading-[19px]',
                option.isActive ? 'text-[#505F76]' : 'text-[#9AA5A0]',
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
          เพิ่มตัวเลือก
        </button>
      </EmptyState>
    </div>

    <MasterOptionModal
      v-if="formOpen"
      :kind="kind"
      :option="editing"
      :submitting="saving"
      :error="formError"
      @close="closeForm"
      @submit="handleSubmit"
    />

    <ConfirmDialog
      v-if="deleteTarget"
      title="ลบข้อมูลพื้นฐาน"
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
