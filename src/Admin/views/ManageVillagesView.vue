<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { villageLabel } from '@/shared/utils/village'
import { MASTER_KINDS, MASTER_ORDER } from '@/shared/constants/masterData'
import { fetchMasterCounts } from '@/services/masterData'
import { RouterLink } from 'vue-router'
import {
  createVillage,
  deleteVillage,
  fetchVillagesWithCounts,
  updateVillage,
} from '@/services/villages'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import ConfirmDialog from '@/Admin/components/ConfirmDialog.vue'
import EmptyState from '@/Admin/components/EmptyState.vue'
import VillageFormModal from '@/Admin/components/VillageFormModal.vue'

const route = useRoute()
const router = useRouter()

const villages = ref([])
const counts = ref({})
const loading = ref(true)
const error = ref('')

const formOpen = ref(false)
const editing = ref(null) // null = สร้างใหม่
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

async function loadVillages() {
  error.value = ''
  try {
    const [villageList, countMap] = await Promise.all([
      fetchVillagesWithCounts(),
      fetchMasterCounts(),
    ])
    villages.value = villageList
    counts.value = countMap ?? {}
  } catch (err) {
    error.value = err.message
    villages.value = []
  } finally {
    loading.value = false
  }
}

const summaryItems = MASTER_ORDER.map((key) => MASTER_KINDS[key])

onMounted(async () => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleEscape)
  if (route.query.create === '1') openCreate()
  await loadVillages()
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleEscape)
  if (noticeTimer) clearTimeout(noticeTimer)
})

watch(
  () => route.query.create,
  (value) => {
    if (value === '1') openCreate()
  },
  { immediate: true },
)

function openCreate() {
  closeMenu()
  editing.value = null
  formError.value = ''
  formOpen.value = true
}

function openEdit(village) {
  closeMenu()
  editing.value = village
  formError.value = ''
  formOpen.value = true
}

// เมนู "ลบ" = ลบข้อมูลจริงออกจากฐานข้อมูล (ห้ามลบถ้ามีโครงการใช้งานอยู่)
const deleteTarget = ref(null)
const deleting = ref(false)
const deleteError = ref('')

function villageLabelOf(village) {
  return `${villageLabel(village.name)} หมู่ ${village.mooNo}`
}

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target) return

  deleting.value = true
  deleteError.value = ''
  try {
    await deleteVillage(target.id)
    showNotice(`ลบ "${villageLabelOf(target)}" ออกจากระบบแล้ว`)
    deleteTarget.value = null
    await loadVillages()
  } catch (err) {
    deleteError.value = err.message
  } finally {
    deleting.value = false
  }
}

function askDelete(village) {
  closeMenu()
  deleteError.value = ''
  deleteTarget.value = village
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
    `ต้องการลบ "${villageLabelOf(target)}" ออกจากฐานข้อมูลหรือไม่?`,
    'การลบไม่สามารถย้อนกลับได้',
  ]
  if (target.projectCount > 0) {
    lines.push('', `หมู่บ้านนี้มีโครงการใช้งานอยู่ ${target.projectCount} โครงการ จึงจะลบไม่ได้`)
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
      await updateVillage(editing.value.id, {
        name: payload.name,
        mooNo: payload.mooNo,
      })
      showNotice(`บันทึกการแก้ไข "${villageLabel(payload.name)} หมู่ ${payload.mooNo}" แล้ว`)
    } else {
      await createVillage(payload)
      showNotice(`เพิ่ม "${villageLabel(payload.name)} หมู่ ${payload.mooNo}" เรียบร้อยแล้ว`)
    }
    formOpen.value = false
    editing.value = null

    if (route.query.create) {
      const query = { ...route.query }
      delete query.create
      router.replace({ query })
    }

    await loadVillages()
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
        <h1 class="text-[20px] font-semibold leading-[28px]">หมู่บ้าน</h1>
        <p class="mt-[2px] text-[11px] leading-[17px] text-[#505F76]">
          จัดการรายชื่อหมู่บ้านและสถานะการดำเนินงานโครงการ
        </p>
      </div>

      <button
        type="button"
        class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[13px] font-medium text-white transition hover:bg-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
        @click="openCreate"
      >
        <AdminIcon name="plus" class="h-4 w-4" />
        เพิ่มหมู่บ้าน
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
        @click="loadVillages"
      >
        ลองอีกครั้ง
      </button>
    </p>

    <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <RouterLink
        v-for="item in summaryItems"
        :key="item.key"
        :to="item.path"
        :aria-current="item.key === 'village' ? 'page' : undefined"
        :class="[
          'flex items-center justify-between gap-3 rounded-[10px] border bg-white px-5 py-[14px] text-[14px] leading-none transition',
          item.key === 'village'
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

      <template v-else-if="villages.length">
        <article
          v-for="village in villages"
          :key="village.id"
          :class="[
            'flex flex-wrap items-center justify-between gap-3 rounded-[14px] border px-5 py-[18px] transition',
            village.isActive
              ? 'border-[#BFC9C3]/70 bg-white'
              : 'border-[#E3E8E5] bg-[#F8FAFC]',
          ]"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2
                :class="[
                  'text-[17px] font-semibold leading-[24px]',
                  village.isActive ? 'text-[#181C1B]' : 'text-[#9AA5A0]',
                ]"
              >
                {{ villageLabel(village.name) }} หมู่ {{ village.mooNo }}
              </h2>
              <span
                v-if="!village.isActive"
                class="inline-flex items-center gap-[5px] rounded-full border border-[#BFC9C3]/70 bg-white px-2 py-[3px] text-[10px] leading-none text-[#707974]"
              >
                <span class="h-[5px] w-[5px] rounded-full bg-[#9AA5A0]" />
                ปิดใช้งาน
              </span>
            </div>

            <p
              :class="[
                'mt-[3px] text-[13px] leading-[19px]',
                village.isActive ? 'text-[#505F76]' : 'text-[#9AA5A0]',
              ]"
            >
              {{ village.projectCount }} โครงการ
            </p>
          </div>

          <div class="relative shrink-0" data-row-menu>
            <button
              type="button"
              class="flex h-9 items-center gap-1.5 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
              aria-haspopup="menu"
              :aria-expanded="openMenuId === village.id"
              @click="toggleMenu(village.id)"
            >
              การจัดการ
              <AdminIcon name="chevron-down" class="h-3.5 w-3.5 text-[#707974]" />
            </button>

            <div
              v-if="openMenuId === village.id"
              role="menu"
              class="absolute right-0 top-[38px] z-20 w-[148px] overflow-hidden rounded-[8px] border border-[#BFC9C3] bg-white py-1 shadow-[0_8px_20px_rgba(15,23,42,0.12)]"
            >
              <button
                type="button"
                role="menuitem"
                class="flex w-full items-center px-3 py-2 text-left text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
                @click="openEdit(village)"
              >
                แก้ไข
              </button>
              <button
                type="button"
                role="menuitem"
                class="flex w-full items-center border-t border-[#E3E8E5] px-3 py-2 text-left text-[12px] text-[#B91C1C] transition hover:bg-red-50"
                @click="askDelete(village)"
              >
                ลบ
              </button>
            </div>
          </div>
        </article>
      </template>

      <EmptyState
        v-else
        title="ยังไม่มีหมู่บ้านในระบบ"
        description="เพิ่มหมู่บ้านก่อน เพื่อให้สร้างโครงการและกำหนดพื้นที่ดำเนินงานได้"
      >
        <button
          type="button"
          class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[12px] font-medium text-white transition hover:bg-[#174C3B]"
          @click="openCreate"
        >
          <AdminIcon name="plus" class="h-4 w-4" />
          เพิ่มหมู่บ้าน
        </button>
      </EmptyState>
    </div>

    <VillageFormModal
      v-if="formOpen"
      :village="editing"
      :villages="villages"
      :submitting="saving"
      :error="formError"
      @close="closeForm"
      @submit="handleSubmit"
    />

    <ConfirmDialog
      v-if="deleteTarget"
      title="ลบหมู่บ้าน"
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
