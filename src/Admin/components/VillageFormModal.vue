<script setup>
import { reactive, ref } from 'vue'
import { normalizeVillageName, villageLabel } from '@/shared/utils/village'
import AdminIcon from './icons/AdminIcon.vue'
import ConfirmDialog from './ConfirmDialog.vue'

const props = defineProps({
  // null = สร้างใหม่, มีค่า = แก้ไขหมู่บ้านเดิม
  village: { type: Object, default: null },
  // รายการหมู่บ้านทั้งหมด ใช้เช็คเลขหมู่ซ้ำทันทีในฟอร์ม
  villages: { type: Array, default: () => [] },
  submitting: { type: Boolean, default: false },
  error: { type: String, default: '' },
})

const emit = defineEmits(['close', 'submit'])

const isEdit = Boolean(props.village)

const form = reactive({
  name: props.village?.name ?? '',
  mooNo: props.village?.mooNo ? String(props.village.mooNo) : '',
  isActive: props.village?.isActive ?? true,
})

const submitted = ref(false)
const errors = reactive({ name: '', mooNo: '' })
const confirmSubmit = ref(false)

function validate() {
  errors.name = normalizeVillageName(form.name) ? '' : 'กรุณากรอกชื่อหมู่บ้าน'

  const moo = String(form.mooNo).trim()
  if (!moo) {
    errors.mooNo = 'กรุณากรอกหมู่ที่'
  } else if (!/^\d{1,3}$/.test(moo) || Number(moo) < 1) {
    errors.mooNo = 'กรอกเฉพาะตัวเลข 1–999'
  } else {
    const duplicated = props.villages.some(
      (item) => item.id !== props.village?.id && Number(item.mooNo) === Number(moo),
    )
    errors.mooNo = duplicated ? `หมู่ที่ ${moo} มีอยู่แล้ว กรุณาเปลี่ยนเลขหมู่` : ''
  }

  return !errors.name && !errors.mooNo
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
    name: form.name.trim(),
    mooNo: Number(String(form.mooNo).trim()),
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
        :aria-label="isEdit ? 'แก้ไขหมู่บ้าน' : 'เพิ่มหมู่บ้าน'"
        class="relative my-4 w-full max-w-[560px] rounded-[12px] bg-white px-6 pb-6 pt-5 shadow-[0_16px_40px_rgba(15,23,42,0.18)]"
      >
        <header class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-[20px] font-semibold leading-[28px] text-[#181C1B]">
              {{ isEdit ? 'แก้ไขหมู่บ้าน' : 'เพิ่มหมู่บ้าน' }}
            </h2>
            <p class="mt-[2px] max-w-[420px] text-[11px] leading-[17px] text-[#505F76]">
              {{
                isEdit
                  ? 'แก้ไขชื่อหมู่บ้านและหมู่ที่ ข้อมูลโครงการเดิมจะยังอยู่กับหมู่บ้านนี้'
                  : 'บันทึกข้อมูลเพื่อใช้กำหนดพื้นที่โครงการและแบ่งเขตตรวจราชการ (หากเลือกผิดสามารถแก้ไขภายหลังได้)'
              }}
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
          <!-- ชื่อหมู่บ้าน -->
          <div>
            <label for="village-name" class="block text-[13px] font-medium text-[#181C1B]">
              ชื่อหมู่บ้าน <span class="text-[#B91C1C]">*</span>
            </label>
            <input
              id="village-name"
              v-model="form.name"
              type="text"
              maxlength="120"
              placeholder="บ้านสันป่าตึง"
              class="mt-1 h-11 w-full rounded-[8px] border bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              :class="submitted && errors.name ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
            />
            <p v-if="submitted && errors.name" class="mt-1 text-[11px] text-[#B91C1C]">
              {{ errors.name }}
            </p>
            <p v-else class="mt-[5px] text-[10px] leading-[15px] text-[#707974]">
              ใส่หรือไม่ใส่คำว่า "บ้าน" ก็ได้ ระบบจะแสดงเป็น "{{ villageLabel(form.name || 'ชื่อหมู่บ้าน') }}"
            </p>
          </div>

          <!-- หมู่ที่ -->
          <div class="mt-3">
            <label for="village-moo" class="block text-[13px] font-medium text-[#181C1B]">
              หมู่ที่ <span class="text-[#B91C1C]">*</span>
            </label>
            <input
              id="village-moo"
              v-model="form.mooNo"
              type="text"
              inputmode="numeric"
              maxlength="3"
              placeholder="กรอกเฉพาะตัวเลขลำดับหมู่ เช่น 1, 2, 3"
              class="mt-1 h-11 w-full rounded-[8px] border bg-white px-3 text-[13px] text-[#181C1B] outline-none placeholder:text-[#707974] focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              :class="submitted && errors.mooNo ? 'border-[#B91C1C]' : 'border-[#BFC9C3]'"
            />
            <p v-if="submitted && errors.mooNo" class="mt-1 text-[11px] text-[#B91C1C]">
              {{ errors.mooNo }}
            </p>
          </div>

          <div
            v-if="isEdit"
            class="mt-4 rounded-[10px] border border-[#E3E8E5] bg-[#F8FAFC] px-4 py-3"
          >
            <div class="flex items-center justify-between gap-3">
              <div>
                <p class="text-[13px] font-medium text-[#181C1B]">เปิดใช้งานหมู่บ้านนี้</p>
                <p class="mt-[2px] text-[10px] leading-[15px] text-[#707974]">
                  ปิดใช้งานแล้วหมู่บ้านจะไม่แสดงในฟอร์มสร้างโครงการ แต่ข้อมูลเดิมยังอยู่ครบ
                </p>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="form.isActive"
                :class="[
                  'relative h-6 w-11 shrink-0 rounded-full transition',
                  form.isActive ? 'bg-[#1D5C48]' : 'bg-[#BFC9C3]',
                ]"
                @click="form.isActive = !form.isActive"
              >
                <span
                  :class="[
                    'absolute top-[2px] h-5 w-5 rounded-full bg-white shadow transition',
                    form.isActive ? 'left-[22px]' : 'left-[2px]',
                  ]"
                />
              </button>
            </div>
          </div>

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
    :title="isEdit ? 'ยืนยันการบันทึกการแก้ไข' : 'ยืนยันการเพิ่มหมู่บ้าน'"
    :message="isEdit ? 'ยืนยันบันทึกการแก้ไขข้อมูลหมู่บ้านนี้?' : 'ยืนยันบันทึกหมู่บ้านใหม่?'"
    confirm-label="ยืนยัน"
    :loading="submitting"
    @cancel="confirmSubmit = false"
    @confirm="confirmSubmitRun"
  />
</template>
