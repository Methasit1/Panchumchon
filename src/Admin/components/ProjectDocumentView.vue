<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { formatNumber } from '@/shared/utils/format'
import { formatThaiDateTime } from '@/shared/utils/thaiDate'
import { villageFullLabel } from '@/shared/utils/village'
import { isImageFile } from '@/shared/utils/file'
import { getAttachmentSignedUrl } from '@/services/projects'

const props = defineProps({
  project: { type: Object, required: true },
})

const attachments = computed(() => props.project.attachments ?? [])

function isImage(attachment) {
  return isImageFile(attachment.fileName || attachment.filePath || '')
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
const secondaryAgencies = computed(() => [
  ...(props.project.agencies ?? [])
    .filter((agency) => agency.role !== 'MAIN')
    .map((agency) => agency.name)
    .filter(Boolean),
  ...(props.project.externalAgencies ?? []).filter(Boolean),
])

const fundingSourceLabel = computed(() => {
  const list = (props.project.fundingSources ?? []).filter(Boolean)
  if (list.length) return list.join(' / ')
  return props.project.location?.fundingSourceName || ''
})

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

const hasLocation = computed(() => {
  const lat = props.project.location?.latitude
  const lng = props.project.location?.longitude
  return lat !== null && lat !== undefined && lat !== '' && lng !== null && lng !== undefined && lng !== ''
})

const notes = computed(() => props.project.notes ?? [])

const lightbox = ref(null)

function googleMapsLink(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`
}

function openImage(photo, title) {
  if (!photo?.previewUrl) return
  lightbox.value = {
    url: photo.previewUrl,
    name: photo.fileName || '',
    title,
  }
}

function closeImage() {
  lightbox.value = null
}

// ขอ signed URL พร้อมชื่อไฟล์เดิม เพื่อให้ไฟล์ที่ดาวน์โหลดเป็นชื่อภาษาไทย
async function downloadDocument(doc) {
  if (!doc?.filePath) return
  try {
    const url = await getAttachmentSignedUrl(doc.filePath, 3600, doc.fileName || '')
    const link = document.createElement('a')
    link.href = url
    link.download = doc.fileName || ''
    link.rel = 'noopener'
    document.body.appendChild(link)
    link.click()
    link.remove()
  } catch (err) {
    window.alert('ดาวน์โหลดไฟล์ไม่สำเร็จ: ' + (err?.message || err))
  }
}

function handleKeydown(event) {
  if (event.key === 'Escape' && lightbox.value) closeImage()
}

watch(lightbox, (value) => {
  document.body.style.overflow = value ? 'hidden' : ''
})

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="space-y-4">
    <section class="rounded-[14px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <h2 class="flex items-center gap-2 text-[14px] font-semibold text-[#1D5C48]">
        <span class="h-4 w-1 rounded-full bg-[#1D5C48]" aria-hidden="true" />
        ข้อมูลโครงการ
      </h2>
      <dl class="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">ประเภทโครงสร้างพื้นฐาน</dt>
          <dd class="min-w-0 break-words text-[14px] leading-6 text-[#181C1B]">{{ project.typeName || '—' }}</dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">ยุทธศาสตร์</dt>
          <dd class="min-w-0 break-words text-[14px] leading-6 text-[#181C1B]">{{ project.strategyName || '—' }}</dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">ช่วงปีแผน (พ.ศ.)</dt>
          <dd class="text-[14px] leading-6 text-[#181C1B]">{{ planYearLabel }}</dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">ปีที่เสนอแผน (พ.ศ.)</dt>
          <dd class="text-[14px] leading-6 text-[#181C1B]">{{ project.proposedYear ?? '—' }}</dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">ปีที่อนุมัติงบประมาณ</dt>
          <dd class="text-[14px] leading-6 text-[#181C1B]">{{ budgetYearLabel }}</dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">งบประมาณรวม</dt>
          <dd class="text-[14px] leading-6 text-[#181C1B]">
            {{ Number(project.budget) > 0 ? `${formatNumber(project.budget)} บาท` : '—' }}
          </dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">แหล่งเงิน</dt>
          <dd class="min-w-0 break-words text-[14px] leading-6 text-[#181C1B]">
            {{ fundingSourceLabel || '—' }}
          </dd>
        </div>
      </dl>
    </section>

    <section class="rounded-[14px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <h2 class="flex items-center gap-2 text-[14px] font-semibold text-[#1D5C48]">
        <span class="h-4 w-1 rounded-full bg-[#1D5C48]" aria-hidden="true" />
        ปัญหา/ความต้องการ
      </h2>
      <p class="mt-3 whitespace-pre-wrap text-[14px] leading-7 text-[#181C1B]">
        {{ project.objective || '—' }}
      </p>
    </section>

    <section class="rounded-[14px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <h2 class="flex items-center gap-2 text-[14px] font-semibold text-[#1D5C48]">
        <span class="h-4 w-1 rounded-full bg-[#1D5C48]" aria-hidden="true" />
        วัตถุประสงค์
      </h2>
      <p class="mt-3 whitespace-pre-wrap text-[14px] leading-7 text-[#181C1B]">
        {{ project.purpose || '—' }}
      </p>
    </section>

    <section class="rounded-[14px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <h2 class="flex items-center gap-2 text-[14px] font-semibold text-[#1D5C48]">
        <span class="h-4 w-1 rounded-full bg-[#1D5C48]" aria-hidden="true" />
        พื้นที่ดำเนินงาน
      </h2>
      <dl class="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <div class="grid gap-1 sm:col-span-2 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">ที่ตั้ง</dt>
          <dd class="min-w-0 break-words text-[14px] leading-6 text-[#181C1B]">
            {{ project.location?.text || '—' }}
          </dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">พิกัด GPS</dt>
          <dd class="text-[14px] leading-6 text-[#181C1B]">
            <span>{{ gpsLabel }}</span>
            <a
              v-if="hasLocation"
              :href="googleMapsLink(project.location.latitude, project.location.longitude)"
              target="_blank"
              rel="noopener noreferrer"
              class="ml-2 text-[13px] font-medium text-[#1D5C48] underline-offset-2 hover:underline"
            >
              เปิดใน Google Maps
            </a>
          </dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">หมู่บ้าน</dt>
          <dd class="text-[14px] leading-6 text-[#181C1B]">
            {{ villageFullLabel(project.villageName, project.mooNo, project.subdistrict) }}
          </dd>
        </div>
      </dl>
    </section>

    <section class="rounded-[14px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <h2 class="flex items-center gap-2 text-[14px] font-semibold text-[#1D5C48]">
        <span class="h-4 w-1 rounded-full bg-[#1D5C48]" aria-hidden="true" />
        หน่วยงานผู้รับผิดชอบ
      </h2>
      <dl class="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">หน่วยงานหลัก</dt>
          <dd class="min-w-0 break-words text-[14px] leading-6 text-[#181C1B]">{{ mainAgency?.name || '—' }}</dd>
        </div>
        <div class="grid gap-1 sm:grid-cols-[176px_minmax(0,1fr)] sm:items-baseline">
          <dt class="text-[13px] text-[#707974] sm:whitespace-nowrap">หน่วยงานรอง</dt>
          <dd class="min-w-0 break-words text-[14px] leading-6 text-[#181C1B]">
            {{ secondaryAgencies.length ? secondaryAgencies.join(', ') : '—' }}
          </dd>
        </div>
      </dl>
    </section>

    <section
      v-if="notes.length"
      class="rounded-[14px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6"
    >
      <h2 class="flex items-center gap-2 text-[14px] font-semibold text-[#1D5C48]">
        <span class="h-4 w-1 rounded-full bg-[#1D5C48]" aria-hidden="true" />
        หมายเหตุ
      </h2>
      <ul class="mt-4 space-y-2">
        <li
          v-for="note in notes"
          :key="note.id"
          class="rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3"
        >
          <p class="whitespace-pre-wrap text-[14px] leading-6 text-[#181C1B]">{{ note.content }}</p>
          <p v-if="formatThaiDateTime(note.createdAt)" class="mt-1 text-[12px] text-[#707974]">
            เมื่อ {{ formatThaiDateTime(note.createdAt) }}
          </p>
        </li>
      </ul>
    </section>

    <section class="rounded-[14px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <h2 class="flex items-center gap-2 text-[14px] font-semibold text-[#1D5C48]">
        <span class="h-4 w-1 rounded-full bg-[#1D5C48]" aria-hidden="true" />
        รูปภาพก่อน–หลังปรับปรุง
      </h2>
      <div class="mt-4 grid gap-5 sm:grid-cols-2">
        <div>
          <h3 class="text-[13px] font-medium text-[#505F76]">ก่อนปรับปรุง</h3>
          <div v-if="beforePhotos.length" class="mt-3 grid gap-3">
            <button
              v-for="(photo, index) in beforePhotos"
              :key="photo.id"
              type="button"
              class="group relative block overflow-hidden rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
              :aria-label="`ขยายรูปก่อนปรับปรุง ${index + 1}`"
              @click="openImage(photo, 'ก่อนปรับปรุง')"
            >
              <img
                :src="photo.previewUrl"
                :alt="photo.fileName || `รูปก่อนปรับปรุง ${index + 1}`"
                class="aspect-[4/3] w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                loading="lazy"
              />
              <span class="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white transition sm:opacity-0 sm:group-hover:opacity-100">
                แตะเพื่อขยาย
              </span>
            </button>
          </div>
          <div v-else class="mt-3 flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#E5E7EB] bg-[#F8FAFC] px-4 py-6 text-center">
            <span class="text-[13px] text-[#707974]">ยังไม่มีรูปภาพ</span>
          </div>
        </div>

        <div>
          <h3 class="text-[13px] font-medium text-[#505F76]">หลังปรับปรุง</h3>
          <div v-if="afterPhotos.length" class="mt-3 grid gap-3">
            <button
              v-for="(photo, index) in afterPhotos"
              :key="photo.id"
              type="button"
              class="group relative block overflow-hidden rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
              :aria-label="`ขยายรูปหลังปรับปรุง ${index + 1}`"
              @click="openImage(photo, 'หลังปรับปรุง')"
            >
              <img
                :src="photo.previewUrl"
                :alt="photo.fileName || `รูปหลังปรับปรุง ${index + 1}`"
                class="aspect-[4/3] w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                loading="lazy"
              />
              <span class="pointer-events-none absolute bottom-2 right-2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white transition sm:opacity-0 sm:group-hover:opacity-100">
                แตะเพื่อขยาย
              </span>
            </button>
          </div>
          <div v-else class="mt-3 flex min-h-[160px] flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#E5E7EB] bg-[#F8FAFC] px-4 py-6 text-center">
            <span class="text-[13px] text-[#707974]">ยังไม่มีรูปภาพ</span>
          </div>
        </div>
      </div>
    </section>

    <section class="rounded-[14px] border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-6">
      <h2 class="flex items-center gap-2 text-[14px] font-semibold text-[#1D5C48]">
        <span class="h-4 w-1 rounded-full bg-[#1D5C48]" aria-hidden="true" />
        ไฟล์แนบ / เอกสารประกอบ
      </h2>

      <div v-if="documents.length" class="mt-4 space-y-2">
        <div
          v-for="doc in documents"
          :key="doc.id"
          class="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAFC] px-4 py-3"
        >
          <div class="flex min-w-0 items-center gap-2.5">
            <svg viewBox="0 0 24 24" class="h-5 w-5 shrink-0 text-[#1D5C48]" fill="none" aria-hidden="true">
              <path
                d="M6 3h9l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path d="M15 3v5h5M9 12h7M9 16h5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <div class="min-w-0">
              <p class="truncate text-[14px] font-medium text-[#181C1B]">{{ doc.fileName || 'ไม่ระบุชื่อไฟล์' }}</p>
              <p v-if="doc.docTypeName" class="mt-0.5 text-[12px] text-[#707974]">{{ doc.docTypeName }}</p>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <template v-if="doc.previewUrl">
              <a
                :href="doc.previewUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex h-8 items-center rounded-[6px] border border-[#BFC9C3] bg-white px-3 text-[12px] font-medium text-[#505F76] transition hover:border-[#1D5C48]/40 hover:text-[#1D5C48]"
              >
                เปิดดู
              </a>
              <button
                type="button"
                class="inline-flex h-8 items-center rounded-[6px] bg-[#1D5C48] px-3 text-[12px] font-medium text-white transition hover:bg-[#174C3B]"
                @click="downloadDocument(doc)"
              >
                ดาวน์โหลด
              </button>
            </template>
            <span v-else class="text-[12px] text-[#9AA5A0]">ไม่สามารถเปิดไฟล์ได้</span>
          </div>
        </div>
      </div>

      <p v-else class="mt-3 text-[13px] text-[#9AA5A0]">ไม่มีไฟล์แนบ</p>
    </section>

    <Teleport to="body">
      <div
        v-if="lightbox"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 sm:p-8"
        role="dialog"
        aria-modal="true"
        :aria-label="`รูป${lightbox.title}`"
        @click.self="closeImage"
      >
        <button
          type="button"
          class="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
          aria-label="ปิดรูป"
          @click="closeImage"
        >
          <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>

        <figure class="max-h-full w-full max-w-5xl text-center">
          <img
            :src="lightbox.url"
            :alt="lightbox.name || lightbox.title"
            class="mx-auto max-h-[85vh] w-auto max-w-[95vw] rounded-lg bg-white object-contain shadow-xl"
          />
          <figcaption class="mt-3 text-[13px] text-white/80">
            {{ lightbox.title }} · {{ lightbox.name || 'ไม่ระบุชื่อไฟล์' }}
          </figcaption>
        </figure>
      </div>
    </Teleport>
  </div>
</template>
