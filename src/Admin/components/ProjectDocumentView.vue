<script setup>
import { computed, onMounted, ref } from 'vue'
import { formatNumber } from '@/shared/utils/format'
import { formatThaiDate } from '@/shared/utils/thaiDate'
import { villageLabel } from '@/shared/utils/village'
import { fetchProjectAuditLog } from '@/services/auditLog'
import AdminIcon from './icons/AdminIcon.vue'
import AuditTimeline from './AuditTimeline.vue'
import StatusBadge from './StatusBadge.vue'

const props = defineProps({
  project: { type: Object, required: true },
})

defineEmits(['back'])

const attachments = computed(() => props.project.attachments ?? [])

function isImage(attachment) {
  return /\.(jpe?g|png|gif|webp|bmp)$/i.test(attachment.fileName ?? '')
}

const beforePhotos = computed(() =>
  attachments.value.filter(
    (item) => /ก่อนทำ/.test(item.docTypeName) && isImage(item) && item.previewUrl,
  ),
)
const afterPhotos = computed(() =>
  attachments.value.filter(
    (item) => /หลังทำ/.test(item.docTypeName) && isImage(item) && item.previewUrl,
  ),
)
const documents = computed(() =>
  attachments.value.filter((item) => !/ก่อนทำ|หลังทำ/.test(item.docTypeName)),
)

const mainAgency = computed(
  () => (props.project.agencies ?? []).find((agency) => agency.role === 'MAIN') ?? null,
)
const secondaryAgencies = computed(() =>
  (props.project.agencies ?? []).filter((agency) => agency.role !== 'MAIN'),
)

const planYearLabel = computed(() => {
  const start = props.project.planYear
  const end = props.project.planEndYear
  if (!start) return '—'
  return end && end !== start ? `${start}–${end}` : String(start)
})

const budgetYearLabel = computed(() => {
  const years = (props.project.budgetYears ?? []).filter(Boolean)
  return years.length ? years.join(', ') : '—'
})

const gpsLabel = computed(() => {
  const lat = props.project.location?.latitude
  const lng = props.project.location?.longitude
  const hasLat = lat !== null && lat !== undefined && lat !== ''
  const hasLng = lng !== null && lng !== undefined && lng !== ''
  if (!hasLat && !hasLng) return '—'
  return `${hasLat ? lat : '—'}, ${hasLng ? lng : '—'}`
})

const notes = computed(() => props.project.notes ?? [])

// ประวัติการเปลี่ยนแปลง (audit_log)
const auditEntries = ref([])
const auditLoading = ref(false)

onMounted(async () => {
  if (!props.project?.id) return
  auditLoading.value = true
  try {
    auditEntries.value = await fetchProjectAuditLog(props.project.id)
  } catch (err) {
    auditEntries.value = []
  } finally {
    auditLoading.value = false
  }
})

function printDocument() {
  window.print()
}
</script>

<template>
  <article class="doc-sheet mx-auto max-w-[900px] rounded-[14px] border border-[#BFC9C3]/70 bg-white p-8 shadow-[0_4px_16px_rgba(15,23,42,0.06)]">
    <div class="no-print mb-5 flex flex-wrap items-center justify-between gap-2">
      <button
        type="button"
        class="flex h-9 items-center gap-2 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2]"
        @click="$emit('back')"
      >
        <AdminIcon name="chevron-left" class="h-4 w-4" />
        ย้อนกลับ
      </button>
      <button
        type="button"
        class="flex h-9 items-center gap-2 rounded-[8px] bg-[#1D5C48] px-4 text-[12px] font-medium text-white transition hover:bg-[#174C3B]"
        @click="printDocument"
      >
        <AdminIcon name="print" class="h-4 w-4" />
        พิมพ์ / ส่งออก
      </button>
    </div>

    <header class="border-b-2 border-[#1D5C48] pb-4">
      <p class="text-[11px] font-medium uppercase tracking-[0.08em] text-[#1D5C48]">
        เอกสารสรุปโครงการ
      </p>
      <h1 class="mt-1 text-[24px] font-semibold leading-[32px] text-[#181C1B]">
        {{ project.name }}
      </h1>
      <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[12px] text-[#505F76]">
        <span v-if="project.code" class="font-medium text-[#181C1B]">{{ project.code }}</span>
        <StatusBadge :status="project.status" />
        <span>{{ villageLabel(project.villageName) }} หมู่ {{ project.mooNo }}</span>
      </div>
    </header>

    <section class="mt-5">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">ข้อมูลโครงการ</h2>
      <dl class="mt-2 grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">ประเภทโครงสร้างพื้นฐาน</dt>
          <dd class="text-[#181C1B]">{{ project.typeName || '—' }}</dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">ยุทธศาสตร์</dt>
          <dd class="text-[#181C1B]">{{ project.strategyName || '—' }}</dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">ช่วงปีแผน (พ.ศ.)</dt>
          <dd class="text-[#181C1B]">{{ planYearLabel }}</dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">ปีที่อนุมัติงบประมาณ</dt>
          <dd class="text-[#181C1B]">{{ budgetYearLabel }}</dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">งบประมาณรวม</dt>
          <dd class="text-[#181C1B]">
            {{ project.budget > 0 ? `${formatNumber(project.budget)} บาท` : '—' }}
          </dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">แหล่งเงิน</dt>
          <dd class="text-[#181C1B]">{{ project.location?.fundingSourceName || '—' }}</dd>
        </div>
      </dl>
    </section>

    <section class="mt-5">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">วัตถุประสงค์</h2>
      <p class="mt-2 whitespace-pre-wrap text-[13px] leading-[21px] text-[#181C1B]">
        {{ project.objective || '—' }}
      </p>
    </section>

    <section class="mt-5">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">พื้นที่ดำเนินงาน</h2>
      <dl class="mt-2 grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
        <div class="flex gap-2 sm:col-span-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">ที่ตั้ง</dt>
          <dd class="text-[#181C1B]">{{ project.location?.text || '—' }}</dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">พิกัด GPS</dt>
          <dd class="text-[#181C1B]">{{ gpsLabel }}</dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">หมู่บ้าน</dt>
          <dd class="text-[#181C1B]">
            {{ villageLabel(project.villageName) }} หมู่ {{ project.mooNo }}
          </dd>
        </div>
      </dl>
    </section>

    <section class="mt-5">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">หน่วยงานผู้รับผิดชอบ</h2>
      <dl class="mt-2 grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">หน่วยงานหลัก</dt>
          <dd class="text-[#181C1B]">{{ mainAgency?.name || '—' }}</dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">หน่วยงานรอง</dt>
          <dd class="text-[#181C1B]">
            {{ secondaryAgencies.length ? secondaryAgencies.map((a) => a.name).join(', ') : '—' }}
          </dd>
        </div>
      </dl>
    </section>

    <section class="mt-5">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">แผนการดำเนินงาน</h2>
      <dl class="mt-2 grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">คาดว่าจะเริ่ม</dt>
          <dd class="text-[#181C1B]">
            {{ project.plan?.plannedStart ? formatThaiDate(project.plan.plannedStart) : '—' }}
          </dd>
        </div>
        <div class="flex gap-2">
          <dt class="w-[132px] shrink-0 text-[#707974]">คาดว่าจะสิ้นสุด</dt>
          <dd class="text-[#181C1B]">
            {{ project.plan?.plannedEnd ? formatThaiDate(project.plan.plannedEnd) : '—' }}
          </dd>
        </div>
      </dl>
    </section>

    <section v-if="notes.length" class="mt-5">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">หมายเหตุ</h2>
      <ul class="mt-2 space-y-2">
        <li
          v-for="note in notes"
          :key="note.id"
          class="rounded-[8px] border border-[#E3E8E5] bg-[#F8FAFC] px-3 py-2 text-[12px] leading-[19px] text-[#181C1B]"
        >
          <p class="whitespace-pre-wrap">{{ note.content }}</p>
          <p class="mt-1 text-[10px] text-[#707974]">{{ formatThaiDate(note.createdAt) }}</p>
        </li>
      </ul>
    </section>

    <section v-if="beforePhotos.length || afterPhotos.length" class="mt-6">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">ภาพถ่ายประกอบ</h2>
      <div class="mt-2 grid gap-4 sm:grid-cols-2">
        <div>
          <h3 class="text-[12px] font-medium text-[#505F76]">ก่อนปรับปรุง</h3>
          <div v-if="beforePhotos.length" class="mt-1 grid gap-2">
            <img
              v-for="photo in beforePhotos"
              :key="photo.id"
              :src="photo.previewUrl"
              :alt="photo.fileName"
              class="w-full rounded-[8px] border border-[#E3E8E5] object-cover"
            />
          </div>
          <p v-else class="mt-1 text-[12px] text-[#9AA5A0]">ไม่มีภาพ</p>
        </div>
        <div>
          <h3 class="text-[12px] font-medium text-[#505F76]">หลังปรับปรุง</h3>
          <div v-if="afterPhotos.length" class="mt-1 grid gap-2">
            <img
              v-for="photo in afterPhotos"
              :key="photo.id"
              :src="photo.previewUrl"
              :alt="photo.fileName"
              class="w-full rounded-[8px] border border-[#E3E8E5] object-cover"
            />
          </div>
          <p v-else class="mt-1 text-[12px] text-[#9AA5A0]">ไม่มีภาพ</p>
        </div>
      </div>
    </section>

    <section v-if="documents.length" class="mt-6">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">เอกสารประกอบ</h2>
      <ul class="mt-2 list-inside list-disc space-y-1 text-[12px] text-[#181C1B]">
        <li v-for="doc in documents" :key="doc.id">
          <a
            v-if="doc.previewUrl"
            :href="doc.previewUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="text-[#1D5C48] underline-offset-2 hover:underline"
          >
            {{ doc.fileName }}
          </a>
          <span v-else>{{ doc.fileName }}</span>
        </li>
      </ul>
    </section>

    <section class="mt-6 border-t border-[#E3E8E5] pt-4">
      <h2 class="text-[14px] font-semibold text-[#1D5C48]">ประวัติการเปลี่ยนแปลง</h2>
      <AuditTimeline :entries="auditEntries" :loading="auditLoading" />
    </section>
  </article>
</template>

<style scoped>
@media print {
  :global(body) * {
    visibility: hidden;
  }

  .doc-sheet,
  .doc-sheet * {
    visibility: visible;
  }

  .doc-sheet {
    position: absolute;
    inset: 0;
    width: 100%;
    max-width: none;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
    box-shadow: none;
  }

  .no-print {
    display: none !important;
  }
}
</style>
