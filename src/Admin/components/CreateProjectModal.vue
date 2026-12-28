<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { STRUCTURE_STATUS_OPTIONS } from '@/shared/constants/project'
import { villageFullLabel } from '@/shared/utils/village'
import { buildProposedYearOptions, currentBuddhistYear } from '@/shared/utils/buddhistYear'
import AdminIcon from './icons/AdminIcon.vue'
import ConfirmDialog from './ConfirmDialog.vue'

const props = defineProps({
  villages: { type: Array, default: () => [] },
  infraTypes: { type: Array, default: () => [] },
  strategies: { type: Array, default: () => [] },
  planPeriods: { type: Array, default: () => [] },
  submitting: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['close', 'submit'])

const form = reactive({
  villageId: '',
  ranking: '',
  name: '',
  infraTypeId: '',
  strategyId: '',
  objective: '',
  purpose: '',
  planPeriodId: '',
  proposedYear: String(currentBuddhistYear()),
})

// dropdown ปีที่เสนอแผน — default ปีปัจจุบัน, ตัวเลือกเลื่อนตามปีปัจจุบันอัตโนมัติ
const proposedYearOptions = computed(() =>
  buildProposedYearOptions({
    planPeriods: props.planPeriods,
    currentValue: form.proposedYear,
  }),
)

const submitted = ref(false)
const confirmSubmit = ref(false)

const selectedPeriod = computed(
  () =>
    props.planPeriods.find((period) => String(period.id) === String(form.planPeriodId)) ?? null,
)

// ค่าเริ่มต้น: ช่วงปีแผนที่มีปีปัจจุบันอยู่ ถ้าไม่มีให้ใช้ช่วงล่าสุด
watch(
  () => props.planPeriods,
  (periods) => {
    if (!periods?.length) {
      form.planPeriodId = ''
      return
    }
    if (periods.some((period) => String(period.id) === String(form.planPeriodId))) return

    const year = currentBuddhistYear()
    const current = periods.find((period) => year >= period.startYear && year <= period.endYear)
    form.planPeriodId = String((current ?? periods[0]).id)
  },
  { immediate: true },
)

const errors = reactive({
  villageId: '',
  ranking: '',
  name: '',
  infraTypeId: '',
  strategyId: '',
  objective: '',
  purpose: '',
  planPeriodId: '',
})

const hasPlanPeriod = computed(() => props.planPeriods.length > 0)

// แจ้งเมื่อยังไม่มีข้อมูลหลักให้เลือก (ต้องไปเพิ่มที่หน้าหมู่บ้าน/ข้อมูลพื้นฐานก่อน)
const missingPrerequisites = computed(() => {
  const missing = []
  if (!props.villages.length) missing.push('หมู่บ้าน')
  if (!props.infraTypes.length) missing.push('ประเภทโครงสร้างพื้นฐาน')
  if (!missing.length) return ''
  return `ยังไม่มี${missing.join('และ')}ในระบบ — เพิ่มข้อมูลพื้นฐานก่อนสร้างโครงการ`
})

function validate() {
  errors.villageId = form.villageId ? '' : 'กรุณาเลือกหมู่บ้าน'
  errors.ranking = (() => {
    const text = String(form.ranking ?? '').trim()
    if (!text) return ''
    const value = Number(text)
    return Number.isInteger(value) && value >= 1 && value <= 10
      ? ''
      : 'ลำดับต้องเป็นเลข 1–10'
  })()
  errors.name = form.name.trim() ? '' : 'กรุณากรอกชื่อโครงการ'
  errors.infraTypeId = form.infraTypeId ? '' : 'กรุณาเลือกประเภทโครงสร้างพื้นฐาน'
  errors.strategyId = form.strategyId ? '' : 'กรุณาเลือกประเภทยุทธศาสตร์'
  errors.objective = form.objective.trim() ? '' : 'กรุณากรอกปัญหา/ความต้องการ'
  errors.purpose = form.purpose.trim() ? '' : 'กรุณากรอกวัตถุประสงค์'
  errors.planPeriodId = selectedPeriod.value ? '' : 'กรุณาเลือกช่วงปีแผน'

  return !Object.values(errors).some(Boolean)
}

function submit() {
  submitted.value = true
  if (!validate() || !selectedPeriod.value) return
  confirmSubmit.value = true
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
  const value = next === null ? String(form.ranking ?? '') : next
  form.ranking = value
  if (event.target && event.target.value !== value) event.target.value = value
  if (value) errors.ranking = ''
}

function confirmSubmitRun() {
  // ปิดการ์ดยืนยันทันที — ถ้าบันทึกไม่สำเร็จ error จะแสดงในฟอร์มด้านหลัง
  confirmSubmit.value = false
  if (!selectedPeriod.value) return
  emit('submit', {
    villageId: Number(form.villageId),
    ranking: form.ranking === '' ? null : Number(form.ranking),
    name: form.name,
    infraTypeId: Number(form.infraTypeId),
    strategyId: Number(form.strategyId),
    objective: form.objective,
    purpose: form.purpose,
    planYear: selectedPeriod.value.startYear,
    planEndYear: selectedPeriod.value.endYear,
    proposedYear: form.proposedYear,
    planPeriodId: selectedPeriod.value.id,
  })
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:items-center">
      <button
        type="button"
        class="fixed inset-0 bg-black/40"
        aria-label="ปิดหน้าต่าง"
        @click="!submitting && emit('close')"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="สร้างการ์ดโครงการ"
        class="relative my-4 flex max-h-[92vh] w-full max-w-[620px] flex-col rounded-[12px] bg-white shadow-[0_16px_40px_rgba(15,23,42,0.18)]"
      >
        <header class="flex items-start justify-between gap-3 px-6 pb-2 pt-5">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-[19px] font-semibold leading-[26px] text-[#181C1B]">สร้างการ์ดโครงการ</h2>
              <span
                class="inline-flex items-center gap-[5px] rounded-full border border-[#BFC9C3]/70 bg-[#F1F4F2] px-2 py-[3px] text-[10px] leading-none text-[#505F76]"
              >
                <span class="h-[5px] w-[5px] rounded-full bg-[#9AA5A0]" />
                สถานะเริ่มต้น: ฉบับร่าง
              </span>
            </div>
            <p class="mt-[3px] text-[11px] leading-[16px] text-[#505F76]">
              กรอกข้อมูลขั้นต้นเพื่อเผยแพร่แก่ประชาชน
            </p>
          </div>

          <button
            type="button"
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#505F76] transition hover:bg-[#F1F4F2]"
            aria-label="ปิด"
            :disabled="submitting"
            @click="emit('close')"
          >
            <AdminIcon name="close" class="h-4 w-4" />
          </button>
        </header>

        <form class="flex min-h-0 flex-1 flex-col" @submit.prevent="submit">
          <div class="min-h-0 flex-1 overflow-y-auto px-6 pb-2 pt-2 space-y-3">

            <!-- ชื่อโครงการ -->
            <div>
              <label for="project-name" class="block text-[13px] font-medium text-[#181C1B]">
                ชื่อโครงการ <span class="text-[#B91C1C]">*</span>
              </label>
              <input
                id="project-name"
                v-model="form.name"
                type="text"
                maxlength="200"
                placeholder="เช่น ติดตั้งไฟส่องสว่างซอย 2 หรือ ก่อสร้างฝายชะลอน้ำ"
                class="mt-1 h-11 w-full rounded-[8px] border bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                :class="submitted && errors.name ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
              />
              <p v-if="submitted && errors.name" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ errors.name }}
              </p>
            </div>

            <!-- หมู่บ้าน -->
            <div>
              <label for="project-village" class="block text-[13px] font-medium text-[#181C1B]">
                หมู่บ้าน <span class="text-[#B91C1C]">*</span>
              </label>
              <div class="relative mt-1">
                <select
                  id="project-village"
                  v-model="form.villageId"
                  class="h-11 w-full appearance-none rounded-[8px] border bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                  :class="submitted && errors.villageId ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
                >
                  <option value="">เลือกหมู่บ้าน</option>
                  <option v-for="village in villages" :key="village.village_id" :value="village.village_id">
                    {{ villageFullLabel(village.village_name, village.moo_no, village.subdistrict) }}
                  </option>
                </select>
                <AdminIcon
                  name="chevron-down"
                  class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                />
              </div>
              <p class="mt-[5px] flex items-start gap-1 text-[10px] leading-[15px] text-[#C2410C]">
                <span aria-hidden="true">⚠</span>
                <span>เลือกแล้วย้ายไม่ได้ กรุณาตรวจสอบให้ถูกต้องตรงตามพื้นที่จริง</span>
              </p>
              <p v-if="submitted && errors.villageId" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ errors.villageId }}
              </p>
            </div>

            <!-- ลำดับโครงการ -->
            <div>
              <label for="project-ranking" class="block text-[13px] font-medium text-[#181C1B]">
                ลำดับโครงการ
              </label>
              <input
                id="project-ranking"
                :value="form.ranking"
                type="text"
                inputmode="numeric"
                maxlength="2"
                pattern="[0-9]*"
                placeholder="เช่น 1"
                class="mt-1 h-11 w-full rounded-[8px] border bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#9AA5A0] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                :class="submitted && errors.ranking ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
                @input="onRankingInput"
              />
              <p class="mt-[5px] text-[10px] leading-[15px] text-[#707974]">
                บอกว่าชาวบ้านอยากให้ทำโครงการไหนก่อน — เลข 1 คือทำก่อน (กรอกได้ 1–10, เว้นว่างได้ = แสดง "-")
              </p>
              <p v-if="submitted && errors.ranking" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ errors.ranking }}
              </p>
            </div>

            <!-- ประเภทโครงสร้างพื้นฐาน -->
            <div>
              <label for="project-type" class="block text-[13px] font-medium text-[#181C1B]">
                ประเภทโครงสร้างพื้นฐาน <span class="text-[#B91C1C]">*</span>
              </label>
              <div class="relative mt-1">
                <select
                  id="project-type"
                  v-model="form.infraTypeId"
                  class="h-11 w-full appearance-none rounded-[8px] border bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                  :class="submitted && errors.infraTypeId ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
                >
                  <option value="">เลือกหมวดหมู่พื้นฐาน</option>
                  <option v-for="type in infraTypes" :key="type.infra_type_id" :value="type.infra_type_id">
                    {{ type.type_name }}
                  </option>
                </select>
                <AdminIcon
                  name="chevron-down"
                  class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                />
              </div>
              <p v-if="submitted && errors.infraTypeId" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ errors.infraTypeId }}
              </p>
            </div>

            <!-- ประเภทยุทธศาสตร์ -->
            <div>
              <label for="project-strategy" class="block text-[13px] font-medium text-[#181C1B]">
                ประเภทยุทธศาสตร์ <span class="text-[#B91C1C]">*</span>
              </label>
              <div class="relative mt-1">
                <select
                  id="project-strategy"
                  v-model="form.strategyId"
                  class="h-11 w-full appearance-none rounded-[8px] border bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                  :class="submitted && errors.strategyId ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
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
              <p v-if="submitted && errors.strategyId" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ errors.strategyId }}
              </p>
            </div>

            <!-- ปัญหา/ความต้องการ -->
            <div>
              <label for="project-objective" class="block text-[13px] font-medium text-[#181C1B]">
                ปัญหา/ความต้องการ <span class="text-[#B91C1C]">*</span>
              </label>
              <textarea
                id="project-objective"
                v-model="form.objective"
                rows="3"
                maxlength="1000"
                placeholder="ระบุปัญหาที่เกิดขึ้น ผลกระทบต่อชาวบ้าน และเหตุผลความจำเป็น…"
                class="mt-1 w-full resize-none rounded-[8px] border bg-white px-3 py-2 text-[13px] leading-[19px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                :class="submitted && errors.objective ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
              />
              <p class="mt-[4px] flex items-start gap-1 text-[10px] leading-[15px] text-[#707974]">
                <span aria-hidden="true">ⓘ</span>
                <span>ปัญหาที่ชุมชนอยากแก้ เพื่อให้กรรมการหมู่บ้านและประชาชนเข้าใจตรงกัน</span>
              </p>
              <p v-if="submitted && errors.objective" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ errors.objective }}
              </p>
            </div>

            <!-- วัตถุประสงค์ -->
            <div>
              <label for="project-purpose" class="block text-[13px] font-medium text-[#181C1B]">
                วัตถุประสงค์ <span class="text-[#B91C1C]">*</span>
              </label>
              <textarea
                id="project-purpose"
                v-model="form.purpose"
                rows="3"
                maxlength="1000"
                placeholder="ระบุเป้าหมายหรือผลลัพธ์ที่ต้องการให้เกิดจากโครงการ…"
                class="mt-1 w-full resize-none rounded-[8px] border bg-white px-3 py-2 text-[13px] leading-[19px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                :class="submitted && errors.purpose ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
              />
              <p class="mt-[4px] flex items-start gap-1 text-[10px] leading-[15px] text-[#707974]">
                <span aria-hidden="true">ⓘ</span>
                <span>สิ่งที่โครงการต้องการบรรลุ แยกจากปัญหา/ความต้องการของชุมชน</span>
              </p>
              <p v-if="submitted && errors.purpose" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ errors.purpose }}
              </p>
            </div>

            <!-- ช่วงปีแผน -->
            <div>
              <label for="project-plan-period" class="block text-[13px] font-medium text-[#181C1B]">
                ช่วงปีแผน (พ.ศ.) <span class="text-[#B91C1C]">*</span>
              </label>
              <div class="relative mt-1">
                <select
                  id="project-plan-period"
                  v-model="form.planPeriodId"
                  :disabled="!hasPlanPeriod"
                  class="h-11 w-full appearance-none rounded-[8px] border bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10 disabled:bg-[#F8FAFC] disabled:text-[#9AA5A0]"
                  :class="submitted && errors.planPeriodId ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
                  @change="errors.planPeriodId = ''"
                >
                  <option value="">{{ hasPlanPeriod ? 'เลือกช่วงปีแผน' : 'ยังไม่มีช่วงปีแผน' }}</option>
                  <option v-for="period in planPeriods" :key="period.id" :value="String(period.id)">
                    {{ period.label }}
                  </option>
                </select>
                <AdminIcon
                  name="chevron-down"
                  class="pointer-events-none absolute right-3 top-[13px] h-4 w-4 text-[#505F76]"
                />
              </div>
              <p v-if="submitted && errors.planPeriodId" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ errors.planPeriodId }}
              </p>
              <p v-else-if="!hasPlanPeriod" class="mt-[5px] text-[10px] leading-[15px] text-[#B91C1C]">
                ยังไม่มีช่วงปีแผนในระบบ —
                <RouterLink
                  to="/admin/master-data/plan-periods?create=1"
                  class="font-medium underline"
                  @click="emit('close')"
                >
                  ไปเพิ่มช่วงปีแผน
                </RouterLink>
              </p>
              <p v-else class="mt-[4px] text-[10px] leading-[15px] text-[#707974]">
                ช่วงปีแผนมาจากข้อมูลพื้นฐาน ใช้กำหนดปีงบประมาณที่เลือกได้
              </p>
            </div>

            <!-- ปีที่เสนอแผน -->
            <div>
              <label for="project-proposed-year" class="block text-[13px] font-medium text-[#181C1B]">
                ปีที่เสนอแผน (พ.ศ.)
              </label>
              <div class="relative mt-1">
                <select
                  id="project-proposed-year"
                  v-model="form.proposedYear"
                  class="h-11 w-full appearance-none rounded-[8px] border border-[#BFC9C3] bg-white pl-3 pr-8 text-[13px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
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
              <p class="mt-[4px] text-[10px] leading-[15px] text-[#707974]">
                ปี พ.ศ. ที่เสนอแผน
              </p>
            </div>

<p
              v-if="error"
              role="alert"
              class="mt-3 rounded-[7px] bg-red-50 px-3 py-2 text-[11px] text-red-700"
            >
              {{ error }}
            </p>

            <p
              v-if="missingPrerequisites"
              class="mt-3 rounded-[7px] bg-[#FDF6D8] px-3 py-2 text-[11px] leading-[17px] text-[#8A6A00]"
            >
              {{ missingPrerequisites }}
            </p>
          </div>

          <footer class="flex justify-end gap-2 border-t border-[#E3E8E5] px-6 py-3">
            <button
              type="button"
              class="h-9 rounded-[8px] border border-[#BFC9C3] bg-white px-4 text-[12px] text-[#181C1B] transition hover:bg-[#F1F4F2] disabled:opacity-50"
              :disabled="submitting"
              @click="emit('close')"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              class="h-9 rounded-[8px] bg-[#1D5C48] px-4 text-[12px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="submitting || !villages.length || !infraTypes.length || !hasPlanPeriod"
            >
              {{ submitting ? 'กำลังสร้าง…' : 'สร้างโครงการ' }}
            </button>
          </footer>
        </form>
      </div>
    </div>
  </Teleport>

  <ConfirmDialog
    v-if="confirmSubmit"
    title="ยืนยันการสร้างโครงการ"
    message="ยืนยันสร้างโครงการใหม่ด้วยข้อมูลที่กรอก?"
    confirm-label="ยืนยัน"
    :loading="submitting"
    @cancel="confirmSubmit = false"
    @confirm="confirmSubmitRun"
  />
</template>
