<script setup>
import { useAppUpdate } from '@/shared/composables/useAppUpdate'

const { showBanner, dismiss, reload } = useAppUpdate()
</script>

<template>
  <div
    v-if="showBanner"
    class="fixed inset-x-0 bottom-4 z-[80] flex justify-center px-4"
    role="status"
    aria-live="polite"
  >
    <div
      class="flex w-full max-w-md items-center gap-3 rounded-[12px] border border-[#1D5C48]/20 bg-white px-4 py-3 text-[#181C1B] shadow-[0_12px_32px_rgba(15,23,42,0.18)] dark:border-[#3A4A42] dark:bg-[#1F2A26] dark:text-[#E8EFEA]"
    >
      <p class="min-w-0 flex-1 text-[12px] leading-[18px]">
        มีเวอร์ชันใหม่ของระบบ — กรุณาโหลดหน้าใหม่ก่อนใช้งานต่อ
      </p>
      <button
        type="button"
        class="shrink-0 rounded-[8px] bg-[#1D5C48] px-3 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#174C3B]"
        @click="reload"
      >
        โหลดใหม่
      </button>
      <button
        type="button"
        class="shrink-0 rounded-[8px] px-2 py-1.5 text-[12px] text-[#505F76] transition hover:bg-[#F1F4F2] dark:text-[#9AA5A0] dark:hover:bg-[#222A33]"
        aria-label="ปิดการแจ้งเตือน"
        @click="dismiss"
      >
        ✕
      </button>
    </div>
  </div>
</template>
