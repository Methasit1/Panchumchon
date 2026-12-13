<script setup>
import { reactive, ref } from 'vue'
import AdminIcon from './icons/AdminIcon.vue'
import ConfirmDialog from './ConfirmDialog.vue'

const props = defineProps({
  // null = สร้างใหม่, มีค่า = แก้ไข
  option: { type: Object, default: null },
  submitting: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['close', 'submit'])

const isEdit = Boolean(props.option)
const projectCount = Number(props.option?.projectCount ?? 0)

const form = reactive({
  startYear: props.option?.startYear ?? '',
  endYear: props.option?.endYear ?? '',
  isActive: props.option ? props.option.isActive !== false : true,
})

const submitted = ref(false)
const fieldErrors = reactive({ startYear: '', endYear: '' })
const confirmSubmit = ref(false)

function validate() {
  const start = Number(form.startYear)
  const end = Number(form.endYear)

  fieldErrors.startYear = !Number.isInteger(start) || start < 2400 || start > 2700
    ? 'กรุณากรอกปีเริ่มต้นเป็น พ.ศ. 4 หลัก (2400–2700)'
    : ''
  fieldErrors.endYear = !Number.isInteger(end) || end < 2400 || end > 2700
    ? 'กรุณากรอกปีสิ้นสุดเป็น พ.ศ. 4 หลัก (2400–2700)'
    : start && end < start
      ? 'ปีสิ้นสุดต้องไม่น้อยกว่าปีเริ่มต้น'
      : ''

  return !fieldErrors.startYear && !fieldErrors.endYear
}

function submit() {
  submitted.value = true
  if (!validate()) return
  confirmSubmit.value = true
}

function confirmSubmitRun() {
  // ปิดการ์ดยืนยันทันที — ถ้าบันทึกไม่สำเร็จ error จะแสดงในฟอร์มด้านหลัง
  confirmSubmit.value = false
  emit('submit', {
    startYear: Number(form.startYear),
    endYear: Number(form.endYear),
    isActive: form.isActive,
  })
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4">
      <button
        type="button"
        class="fixed inset-0 bg-black/40"
        aria-label="ปิดหน้าต่าง"
        @click="!submitting && emit('close')"
      />

      <div
        role="dialog"
        aria-modal="true"
        :aria-label="isEdit ? 'แก้ไขช่วงปีแผน' : 'เพิ่มช่วงปีแผน'"
        class="relative my-4 w-full max-w-[560px] rounded-[12px] bg-white px-6 pb-6 pt-5 shadow-[0_16px_40px_rgba(15,23,42,0.18)]"
      >
        <header class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-[20px] font-semibold leading-[28px] text-[#181C1B]">
              {{ isEdit ? 'แก้ไขช่วงปีแผน' : 'เพิ่มช่วงปีแผน' }}
            </h2>
            <p class="mt-[2px] max-w-[420px] text-[11px] leading-[17px] text-[#505F76]">
              ช่วงปีแผนจะไปปรากฏในรายการเลือกตอนสร้างและแก้ไขโครงการ
            </p>
          </div>

          <button
            type="button"
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-[#505F76] transition hover:bg-[#F1F4F2]"
            aria-label="ปิด"
            :disabled="submitting"
            @click="emit('close')"
          >
            <AdminIcon name="close" class="h-[18px] w-[18px]" />
          </button>
        </header>

        <form class="mt-4" @submit.prevent="submit">
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label for="plan-start-year" class="block text-[13px] font-medium text-[#181C1B]">
                ปีเริ่มต้น (พ.ศ.) <span class="text-[#B91C1C]">*</span>
              </label>
              <input
                id="plan-start-year"
                v-model.number="form.startYear"
                type="number"
                min="2400"
                max="2700"
                placeholder="เช่น 2566"
                class="mt-1 h-11 w-full rounded-[8px] border bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                :class="submitted && fieldErrors.startYear ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
                @input="fieldErrors.startYear = ''"
              />
              <p v-if="submitted && fieldErrors.startYear" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ fieldErrors.startYear }}
              </p>
            </div>

            <div>
              <label for="plan-end-year" class="block text-[13px] font-medium text-[#181C1B]">
                ปีสิ้นสุด (พ.ศ.) <span class="text-[#B91C1C]">*</span>
              </label>
              <input
                id="plan-end-year"
                v-model.number="form.endYear"
                type="number"
                min="2400"
                max="2700"
                placeholder="เช่น 2570"
                class="mt-1 h-11 w-full rounded-[8px] border bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                :class="submitted && fieldErrors.endYear ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
                @input="fieldErrors.endYear = ''"
              />
              <p v-if="submitted && fieldErrors.endYear" class="mt-1 text-[11px] text-[#B91C1C]">
                {{ fieldErrors.endYear }}
              </p>
            </div>
          </div>

          <p class="mt-[6px] text-[10px] leading-[15px] text-[#707974]">
            ตัวอย่างแผนพัฒนา 5 ปี: 2566–2570
          </p>

          <div class="mt-4 flex items-center justify-between gap-3 rounded-[8px] border border-[#E3E8E5] bg-[#F8FAFC] px-3 py-2.5">
            <div>
              <p class="text-[13px] font-medium text-[#181C1B]">เปิดใช้งานช่วงปีแผนนี้</p>
              <p class="mt-0.5 text-[11px] leading-[17px] text-[#505F76]">เมื่อปิด จะซ่อนจากตัวเลือกในฟอร์มโครงการและจากตัวกรอง (โครงการเดิมยังคงข้อมูลอยู่)</p>
            </div>
            <label class="relative inline-flex cursor-pointer items-center">
              <input v-model="form.isActive" type="checkbox" class="peer sr-only" />
              <span class="h-6 w-11 rounded-full bg-[#BFC9C3] transition peer-checked:bg-[#1D5C48]" />
              <span class="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
            </label>
          </div>

          <p
            v-if="isEdit && projectCount > 0"
            class="mt-3 rounded-[8px] border border-[#F3D9A4] bg-[#FDF6D8] px-3 py-2 text-[11px] leading-[17px] text-[#8A6A00]"
          >
            ช่วงปีนี้มีโครงการใช้งานอยู่ {{ projectCount }} โครงการ —
            แก้ไขปีได้ แต่โครงการเดิมจะยังคงปีเดิมที่บันทึกไว้ และจะลบช่วงปีนี้ไม่ได้จนกว่าจะย้ายโครงการออก
          </p>

          <p
            v-if="error"
            role="alert"
            class="mt-3 text-[11px] leading-[17px] text-red-700"
          >
            {{ error }}
          </p>

          <div class="mt-5 flex justify-end gap-2">
            <button
              type="button"
              class="h-10 rounded-[8px] border border-[#BFC9C3] bg-white px-5 text-[13px] text-[#181C1B] transition hover:bg-[#F1F4F2] disabled:opacity-50"
              :disabled="submitting"
              @click="emit('close')"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              class="h-10 rounded-[8px] bg-[#1D5C48] px-5 text-[13px] font-medium text-white transition hover:bg-[#174C3B] disabled:cursor-not-allowed disabled:opacity-60"
              :disabled="submitting"
            >
              {{ submitting ? 'กำลังบันทึก…' : 'บันทึก' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </Teleport>

  <ConfirmDialog
    v-if="confirmSubmit"
    :title="isEdit ? 'ยืนยันการบันทึกการแก้ไข' : 'ยืนยันการเพิ่มช่วงปีแผน'"
    :message="isEdit ? 'ยืนยันบันทึกการแก้ไขช่วงปีแผนนี้?' : 'ยืนยันบันทึกช่วงปีแผนใหม่?'"
    confirm-label="ยืนยัน"
    :loading="submitting"
    @cancel="confirmSubmit = false"
    @confirm="confirmSubmitRun"
  />
</template>
