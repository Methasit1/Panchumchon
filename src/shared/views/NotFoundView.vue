<script setup>
import { useRouter } from 'vue-router'
import { authReady, isAdmin, refreshAuth } from '@/store/auth'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'

const router = useRouter()

async function goHome() {
  // เปิดหน้านี้ตรง ๆ แล้ว auth อาจยังโหลดไม่เสร็จ
  if (!authReady.value) await refreshAuth()

  router.push(isAdmin.value ? '/admin/dashboard' : '/')
}

function goBack() {
  // เปิด URL ตรง ๆ จะไม่มี history ก่อนหน้า → กลับหน้าแรกแทน
  if (window.history.state?.back) {
    router.back()
  } else {
    router.push('/')
  }
}
</script>

<template>
  <div class="flex min-h-screen w-full items-center justify-center bg-[#F8FAFC] px-4 py-10">
    <section
      aria-labelledby="not-found-title"
      class="w-full max-w-md rounded-[16px] border border-[#BFC9C3]/70 bg-white px-6 py-8 text-center shadow-[0_10px_30px_rgba(15,23,42,0.06)] sm:px-8"
    >
      <div
        class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EAF2EE] text-[#1D5C48]"
        aria-hidden="true"
      >
        <AdminIcon name="search" class="h-7 w-7" />
      </div>

      <p class="mt-4 text-[56px] font-bold leading-none tracking-tight text-[#1D5C48]">
        404
      </p>

      <h1
        id="not-found-title"
        class="mt-4 text-[20px] font-semibold leading-[26px] text-[#181C1B]"
      >
        ไม่พบหน้าที่คุณต้องการ
      </h1>

      <p class="mt-2 text-[14px] leading-[22px] text-[#505F76]">
        ขออภัย ไม่พบหน้าเว็บที่คุณกำลังค้นหา ลิงก์อาจไม่ถูกต้อง
        หรือหน้านี้ถูกย้ายออกจากระบบแล้ว
      </p>

      <div class="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <button
          type="button"
          class="inline-flex h-10 items-center justify-center rounded-[8px] bg-[#1D5C48] px-5 text-[14px] font-medium leading-none text-white transition hover:bg-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
          @click="goHome"
        >
          กลับหน้าหลัก
        </button>

        <button
          type="button"
          class="inline-flex h-10 items-center justify-center rounded-[8px] border border-[#BFC9C3] bg-white px-5 text-[14px] font-medium leading-none text-[#505F76] transition hover:bg-[#F1F4F2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/20"
          @click="goBack"
        >
          ย้อนกลับ
        </button>
      </div>

      <footer class="mt-7 border-t border-[#E3E8E5] pt-4 text-[11px] leading-[16px] text-[#707974]">
        แผนชุมชนเทศบาลตำบลเชียงม่วน
      </footer>
    </section>
  </div>
</template>
