<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { MASTER_KINDS, MASTER_ORDER } from '@/shared/constants/masterData'
import {
  createPlanPeriod,
  fetchPlanPeriodsWithFallback,
  updatePlanPeriod,
} from '@/services/planPeriods'
import { fetchMasterCounts } from '@/services/masterData'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import EmptyState from '@/Admin/components/EmptyState.vue'
import PlanPeriodModal from '@/Admin/components/PlanPeriodModal.vue'

const summaryItems = MASTER_ORDER.map((key) => MASTER_KINDS[key])

const periods = ref([])
const counts = ref({})
const loading = ref(true)
const error = ref('')

const formOpen = ref(false)
const editing = ref(null)
const saving = ref(false)
const formError = ref('')

const notice = ref('')
let noticeTimer = null

// ข้อมูลชั่วคราวที่สรุปจาก project ยังเขียน/แก้ไม่ได้จนกว่าจะรัน migration
const isDerived = computed(() => periods.value.some((period) => period.isDerived))

function showNotice(message) {
  notice.value = message
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => {
    notice.value = ''
  }, 4000)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [list, countMap] = await Promise.all([
      fetchPlanPeriodsWithFallback(),
      fetchMasterCounts(),
    ])
    periods.value = list
    counts.value = { ...countMap, planPeriod: countMap.planPeriod || list.length }
  } catch (err) {
    error.value = err.message
    periods.value = []
  } finally {
    loading.value = false
  }
}

onMounted(load)

onBeforeUnmount(() => {
  if (noticeTimer) clearTimeout(noticeTimer)
})

function openCreate() {
  if (isDerived.value) return
  editing.value = null
  formError.value = ''
  formOpen.value = true
}

function openEdit(period) {
  if (isDerived.value) return
  editing.value = period
  formError.value = ''
  formOpen.value = true
}

function closeForm() {
  if (saving.value) return
  formOpen.value = false
  editing.value = null
  formError.value = ''
}

async function handleSubmit(payload) {
  if (isDerived.value) return
  saving.value = true
  formError.value = ''
  try {
    if (editing.value) {
      await updatePlanPeriod(editing.value.id, payload)
      showNotice(`บันทึกช่วงปีแผน ${payload.startYear}–${payload.endYear} แล้ว`)
    } else {
      await createPlanPeriod(payload)
      showNotice(`เพิ่มช่วงปีแผน ${payload.startYear}–${payload.endYear} แล้ว`)
    }

    formOpen.value = false
    editing.value = null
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
        <h1 class="text-[20px] font-semibold leading-[28px]">ช่วงปีแผน</h1>
        <p class="mt-[2px] max-w-[640px] text-[11px] leading-[17px] text-[#505F76]">
          กำหนดรอบแผนและเลือกแผนปัจจุบัน เพื่อใช้เป็นค่าเริ่มต้นบนแดชบอร์ด (ไม่ต้องแก้โค้ด)
        </p>
      </div>

      <button
        type="button"
        :disabled="isDerived"
        class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[13px] font-medium text-white transition hover:bg-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 disabled:cursor-not-allowed disabled:opacity-50"
        @click="openCreate"
      >
        <AdminIcon name="plus" class="h-4 w-4" />
        เพิ่มช่วงปีแผน
      </button>
    </div>

    <p
      v-if="isDerived"
      role="status"
      class="mt-3 rounded-[8px] border border-[#FEF3C7] bg-[#FEF3C7] px-4 py-2 text-[12px] leading-[18px] text-[#92400E]"
    >
      กำลังแสดงช่วงปีแผนที่สรุปจากโครงการเดิม (ยังไม่บันทึกในระบบ) — กรุณารัน
      <code class="rounded bg-white/70 px-1">supabase_migration_plan_period.sql</code>
      ใน Supabase SQL Editor ก่อน จึงจะเพิ่มหรือตั้งแผนปัจจุบันได้
    </p>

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

    <!-- แท็บข้อมูลพื้นฐาน (ใช้ component เดียวกับหน้าอื่น) -->
    <div class="mt-3 grid gap-3 sm:grid-cols-3">
      <RouterLink
        v-for="item in summaryItems"
        :key="item.key"
        :to="item.path"
        :aria-current="item.key === 'planPeriod' ? 'page' : undefined"
        :class="[
          'flex items-center justify-between gap-3 rounded-[10px] border bg-white px-5 py-[14px] text-[14px] leading-none transition',
          item.key === 'planPeriod'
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

      <template v-else-if="periods.length">
        <article
          v-for="period in periods"
          :key="period.id"
          :class="[
            'flex flex-wrap items-center justify-between gap-3 rounded-[14px] border px-5 py-[18px] transition',
            period.isActive ? 'border-[#1D5C48]/60 bg-white' : 'border-[#BFC9C3]/70 bg-white',
          ]"
        >
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-[17px] font-semibold leading-[24px] text-[#181C1B]">
                {{ period.label }}
              </h2>
              <span
                v-if="period.isActive"
                class="inline-flex items-center gap-[5px] rounded-full border border-[#1D5C48]/30 bg-[#EAF2EE] px-2 py-[3px] text-[10px] leading-none text-[#1D5C48]"
              >
                <span class="h-[5px] w-[5px] rounded-full bg-[#1D5C48]" />
                แผนปัจจุบัน
              </span>
              <span
                v-if="period.isDerived"
                class="inline-flex items-center rounded-full border border-[#FCD34D] bg-[#FEF3C7] px-2 py-[3px] text-[10px] leading-none text-[#92400E]"
              >
                จากข้อมูลเดิม (ยังไม่บันทึก)
              </span>
            </div>

            <p class="mt-[3px] text-[13px] leading-[19px] text-[#505F76]">
              {{ period.projectCount }} โครงการ
            </p>
          </div>

          <button
            type="button"
            :disabled="isDerived"
            class="h-9 shrink-0 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2] disabled:cursor-not-allowed disabled:opacity-50"
            @click="openEdit(period)"
          >
            การจัดการ
          </button>
        </article>
      </template>

      <EmptyState
        v-else
        title="ยังไม่มีช่วงปีแผน"
        description="เพิ่มช่วงปีแผนแรก เช่น รอบแผนที่สรุปจากโครงการที่มีอยู่เดิม"
      >
        <button
          type="button"
          class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[12px] font-medium text-white transition hover:bg-[#174C3B]"
          @click="openCreate"
        >
          <AdminIcon name="plus" class="h-4 w-4" />
          เพิ่มช่วงปีแผน
        </button>
      </EmptyState>
    </div>

    <PlanPeriodModal
      v-if="formOpen"
      :period="editing"
      :submitting="saving"
      :error="formError"
      @close="closeForm"
      @submit="handleSubmit"
    />
  </section>
</template>
