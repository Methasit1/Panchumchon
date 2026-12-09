<script setup>
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { getCachedVillages, listVillages } from '@/services/public'
import { formatNumber } from '@/shared/utils/format'
import { PROJECT_STATUS, STATUS_LABEL } from '@/shared/constants/status'

const STATUS_META = {
  [PROJECT_STATUS.PENDING_APPROVAL]: { label: STATUS_LABEL[PROJECT_STATUS.PENDING_APPROVAL], dot: 'bg-[#F59E0B]' },
  [PROJECT_STATUS.IN_PROGRESS]: { label: STATUS_LABEL[PROJECT_STATUS.IN_PROGRESS], dot: 'bg-[#3B82F6]' },
  [PROJECT_STATUS.COMPLETED]: { label: STATUS_LABEL[PROJECT_STATUS.COMPLETED], dot: 'bg-[#22A06A]' },
  [PROJECT_STATUS.CANCELLED]: { label: STATUS_LABEL[PROJECT_STATUS.CANCELLED], dot: 'bg-[#9CA3AF]' },
}

const STATUS_ORDER = [
  PROJECT_STATUS.PENDING_APPROVAL,
  PROJECT_STATUS.IN_PROGRESS,
  PROJECT_STATUS.COMPLETED,
  PROJECT_STATUS.CANCELLED,
]

const cached = getCachedVillages()
const villages = ref(cached ?? [])
const loading = ref(!villages.value.length)
const errorMessage = ref('')

const totalStats = computed(() => {
  const acc = {
    projectCount: 0,
    budgetTotal: 0,
    statusCounts: {
      [PROJECT_STATUS.PENDING_APPROVAL]: 0,
      [PROJECT_STATUS.IN_PROGRESS]: 0,
      [PROJECT_STATUS.COMPLETED]: 0,
      [PROJECT_STATUS.CANCELLED]: 0,
    },
    completedCount: 0,
  }

  for (const village of villages.value) {
    acc.projectCount += Number(village.projectCount) || 0
    acc.budgetTotal += Number(village.budgetTotal) || 0
    acc.completedCount += Number(village.completedCount) || 0
    const counts = village.statusCounts || {}
    for (const key of STATUS_ORDER) {
      acc.statusCounts[key] += Number(counts[key]) || 0
    }
  }
  return acc
})

function formatBudget(value) {
  const n = Number(value) || 0
  if (n <= 0) return '-'
  return `${formatNumber(n)} บาท`
}

function statusItems(stats) {
  const counts = stats?.statusCounts || {}
  return STATUS_ORDER
    .filter((status) => status !== PROJECT_STATUS.CANCELLED || Number(counts[status]) > 0)
    .map((status) => ({
      status,
      label: STATUS_META[status].label,
      dot: STATUS_META[status].dot,
      count: Number(counts[status]) || 0,
    }))
}

function villageTitle(village) {
  const no = village?.no ?? '-'
  const name = String(village?.rawName || '').trim()
  return name ? `หมู่ที่ ${no} ${name}` : `หมู่ที่ ${no}`
}

async function loadVillages({ force = false } = {}) {
  const hasData = villages.value.length > 0
  if (!hasData) loading.value = true
  errorMessage.value = ''

  try {
    villages.value = await listVillages({ force })
  } catch (error) {
    errorMessage.value = error?.message || 'ไม่สามารถโหลดรายชื่อหมู่บ้านได้'
    if (!hasData) villages.value = []
  } finally {
    loading.value = false
  }
}

onMounted(() => loadVillages())
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAFC] text-[#181C1B]">
    <main class="mx-auto w-full max-w-6xl px-4 py-6 pb-10 sm:px-6 sm:pt-10 lg:px-8">
      <section aria-labelledby="village-heading">
        <h1 id="village-heading" class="text-[24px] font-semibold leading-tight text-[#181C1B] sm:text-[30px]">
          เลือกหมู่บ้าน
        </h1>
        <p class="mt-2 max-w-2xl text-[14px] leading-6 text-[#64748B] sm:text-[15px]">
          เลือกหมู่บ้านเพื่อดูรายการโครงการและความคืบหน้าการดำเนินงาน
        </p>

        <div class="mt-5 flex items-center justify-between gap-3">
          <p class="text-[13px] text-[#64748B]">
            <span v-if="loading">กำลังโหลดรายชื่อหมู่บ้าน...</span>
            <span v-else>พบ {{ villages.length }} หมู่บ้าน</span>
          </p>
        </div>

        <div
          v-if="errorMessage"
          class="mt-4 rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-[14px] text-red-700"
          role="alert"
        >
          <p>{{ errorMessage }}</p>
          <button
            type="button"
            class="mt-2 rounded border border-red-300 px-3 py-1 text-[12px] font-medium text-red-700 hover:bg-red-100"
            @click="loadVillages({ force: true })"
          >
            ลองใหม่
          </button>
        </div>

        <div v-else-if="loading" class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          <div v-for="n in 6" :key="n" class="h-[220px] animate-pulse rounded-[14px] border border-[#BFC9C3]/70 bg-white" />
        </div>

        <p
          v-else-if="villages.length === 0"
          class="mt-4 rounded-[12px] border border-slate-200 bg-white px-4 py-8 text-center text-[14px] text-[#64748B]"
        >
          ไม่พบข้อมูลหมู่บ้าน
        </p>

        <div v-else class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <!-- ทุกหมู่บ้าน -->
          <RouterLink
            :to="{ name: 'public-all-projects' }"
            class="group flex h-full flex-col rounded-[14px] border border-[#BFC9C3]/70 bg-white p-4 transition hover:border-[#1D5C48]/40 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:p-5"
          >
            <div class="flex items-start justify-between gap-3">
              <h2 class="min-w-0 text-[18px] font-semibold leading-snug text-[#181C1B]">
                ทุกหมู่บ้าน
              </h2>
              <div class="shrink-0 text-right">
                <span class="whitespace-nowrap text-[24px] font-semibold leading-none tracking-tight text-[#181C1B]">
                  {{ formatNumber(totalStats.projectCount) }}
                </span>
                <span class="ml-1 text-[13px] text-[#64748B]">โครงการ</span>
              </div>
            </div>

            <div class="mt-4 flex-1 border-t border-slate-200 pt-3">
              <div class="flex items-baseline justify-between gap-3 text-[14px]">
                <span class="text-[#64748B]">งบประมาณรวม:</span>
                <span class="font-semibold text-[#181C1B]">{{ formatBudget(totalStats.budgetTotal) }}</span>
              </div>

              <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[#475569]">
                <template v-if="statusItems(totalStats).some((i) => i.count > 0)">
                  <span v-for="item in statusItems(totalStats)" :key="item.status" class="inline-flex items-center gap-1.5">
                    <span class="h-2.5 w-2.5 rounded-full" :class="item.dot"></span>
                    <span>{{ item.label }}</span>
                    <span class="font-medium text-[#111827]">{{ formatNumber(item.count) }}</span>
                  </span>
                </template>
                <span v-else class="italic text-[#707974]">ยังไม่มีโครงการในแผน/ปีที่เลือก</span>
              </div>
            </div>

            <div class="mt-5 flex items-center justify-end border-t border-slate-200 pt-3 text-[14px] font-medium text-[#1D5C48]">
              <span class="inline-flex items-center gap-1 group-hover:text-[#174C3B]">
                ดูโครงการ
                <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
            </div>
          </RouterLink>

          <!-- รายหมู่บ้าน -->
          <RouterLink
            v-for="village in villages"
            :key="village.id"
            :to="{ name: 'public-projects', params: { villageId: village.id } }"
            class="group flex h-full flex-col rounded-[14px] border border-[#BFC9C3]/70 bg-white p-4 transition hover:border-[#1D5C48]/40 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:p-5"
          >
            <div class="flex items-start justify-between gap-3">
              <h2 class="min-w-0 text-[17px] font-semibold leading-snug text-[#181C1B]">
                {{ villageTitle(village) }}
              </h2>
              <div class="shrink-0 text-right">
                <span class="whitespace-nowrap text-[20px] font-semibold leading-none tracking-tight text-[#181C1B]">
                  {{ formatNumber(village.projectCount || 0) }}
                </span>
                <span class="ml-1 text-[13px] text-[#64748B]">โครงการ</span>
              </div>
            </div>

            <div class="mt-4 flex-1 border-t border-slate-200 pt-3">
              <div class="flex items-baseline justify-between gap-3 text-[14px]">
                <span class="text-[#64748B]">งบประมาณรวม:</span>
                <span class="font-semibold text-[#181C1B]">{{ formatBudget(village.budgetTotal) }}</span>
              </div>

              <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[#475569]">
                <template v-if="statusItems(village).some((i) => i.count > 0)">
                  <span v-for="item in statusItems(village)" :key="item.status" class="inline-flex items-center gap-1.5">
                    <span class="h-2.5 w-2.5 rounded-full" :class="item.dot"></span>
                    <span>{{ item.label }}</span>
                    <span class="font-medium text-[#111827]">{{ formatNumber(item.count) }}</span>
                  </span>
                </template>
                <span v-else class="italic text-[#707974]">ยังไม่มีโครงการในแผน/ปีที่เลือก </span>
              </div>
            </div>

            <div class="mt-5 flex items-center justify-end border-t border-slate-200 pt-3 text-[14px] font-medium text-[#1D5C48]">
              <span class="inline-flex items-center gap-1 group-hover:text-[#174C3B]">
                ดูโครงการ
                <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                  <path d="m9 6 6 6-6 6" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
            </div>
          </RouterLink>
        </div>
      </section>
    </main>
  </div>
</template>
