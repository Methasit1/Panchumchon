<script setup>
import { reactive, ref } from 'vue'
import { currentBuddhistYear } from '@/shared/utils/buddhistYear'
import AdminIcon from './icons/AdminIcon.vue'

const props = defineProps({
  period: { type: Object, default: null },
  submitting: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['close', 'submit'])

const isEdit = Boolean(props.period)

const form = reactive({
  startYear: props.period?.startYear ?? currentBuddhistYear(),
  endYear: props.period?.endYear ?? currentBuddhistYear() + 4,
  isActive: props.period?.isActive ?? false,
})

const submitted = ref(false)
const yearError = ref('')

function submit() {
  submitted.value = true

  const start = Number(form.startYear)
  const end = Number(form.endYear)
  if (!start || !end) {
    yearError.value = 'กรุณากรอกปีเริ่มต้นและปีสิ้นสุด'
    return
  }
  if (start < 2400 || start > 2700 || end < 2400 || end > 2700) {
    yearError.value = 'ปีต้องอยู่ระหว่าง 2400–2700 (พ.ศ.)'
    return
  }
  if (end < start) {
    yearError.value = 'ปีสิ้นสุดต้องไม่น้อยกว่าปีเริ่มต้น'
    return
  }

  yearError.value = ''
  emit('submit', { startYear: start, endYear: end, isActive: form.isActive })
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
        class="relative my-4 w-full max-w-[520px] rounded-[12px] bg-white px-6 pb-6 pt-5 shadow-[0_16px_40px_rgba(15,23,42,0.18)]"
      >
        <header class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-[20px] font-semibold leading-[28px] text-[#181C1B]">
              {{ isEdit ? 'แก้ไขช่วงปีแผน' : 'เพิ่มช่วงปีแผน' }}
            </h2>
            <p class="mt-[2px] max-w-[420px] text-[11px] leading-[17px] text-[#505F76]">
              กำหนดปีเริ่มต้น–ปีสิ้นสุดของรอบแผน และเลือกว่าเป็นแผนปัจจุบันหรือไม่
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
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="plan-start-year" class="block text-[13px] font-medium text-[#181C1B]">
                ปีเริ่มต้น <span class="text-[#B91C1C]">*</span>
              </label>
              <input
                id="plan-start-year"
                v-model.number="form.startYear"
                type="number"
                min="2400"
                max="2700"
                class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                :class="submitted && yearError ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
              />
            </div>
            <div>
              <label for="plan-end-year" class="block text-[13px] font-medium text-[#181C1B]">
                ปีสิ้นสุด <span class="text-[#B91C1C]">*</span>
              </label>
              <input
                id="plan-end-year"
                v-model.number="form.endYear"
                type="number"
                min="2400"
                max="2700"
                class="mt-1 h-11 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
                :class="submitted && yearError ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
              />
            </div>
          </div>

          <p v-if="submitted && yearError" class="mt-2 text-[11px] text-[#B91C1C]">
            {{ yearError }}
          </p>

          <div class="mt-4 rounded-[8px] border border-[#E3E8E5] bg-[#F8FAFC] px-3 py-2.5">
            <label class="flex cursor-pointer items-center gap-2">
              <input
                v-model="form.isActive"
                type="checkbox"
                class="h-4 w-4 rounded border-[#BFC9C3] text-[#1D5C48] focus:ring-[#1D5C48]/20"
              />
              <span class="text-[12px] font-medium text-[#181C1B]">ตั้งเป็นแผนปัจจุบัน (Active)</span>
            </label>
            <p class="mt-1 pl-6 text-[10px] leading-[15px] text-[#707974]">
              แผนปัจจุบันจะถูกใช้เป็นค่าเริ่มต้นบนแดชบอร์ด หากติก แผนเดิมจะถูกยกเลิกสถานะอัตโนมัติ
            </p>
          </div>

          <p
            v-if="error"
            role="alert"
            class="mt-3 rounded-[7px] bg-red-50 px-3 py-2 text-[11px] leading-[17px] text-red-700"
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
</template>
