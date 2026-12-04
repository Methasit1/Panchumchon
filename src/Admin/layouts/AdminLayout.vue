<script setup>
import { ref, watch } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import logo from '@/assets/logo.png'
import AdminIcon from '@/Admin/components/icons/AdminIcon.vue'
import AdminSidebar from '@/Admin/components/AdminSidebar.vue'
import ThemeToggle from '@/Admin/components/ThemeToggle.vue'

const SIDEBAR_KEY = 'panchumchon-sidebar-open'

function readSidebarOpen() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) !== 'false'
  } catch {
    return true
  }
}

const route = useRoute()
const mobileOpen = ref(false)
// จอคอม: เปิดไว้ก่อน แล้วจำค่าที่ผู้ใช้เลือก
const desktopOpen = ref(readSidebarOpen())

watch(desktopOpen, (value) => {
  try {
    localStorage.setItem(SIDEBAR_KEY, String(value))
  } catch {
    // localStorage ใช้ไม่ได้ (private mode) — ใช้ค่าในหน่วยความจำแทน
  }
})

watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false
  },
)
</script>

<template>
  <div class="min-h-screen bg-[#F8FAFC] text-[#181C1B]">
    <header
      class="sticky top-0 z-30 flex h-[58px] items-center justify-between border-b border-[#BFC9C3]/60 bg-white px-4"
    >
      <div class="flex items-center gap-2">
        <!-- จอเล็ก: เปิด drawer -->
        <button
          type="button"
          class="-ml-1 flex h-8 w-8 items-center justify-center rounded-[8px] text-[#505F76] hover:bg-[#F1F4F2] lg:hidden"
          aria-label="เปิดเมนู"
          @click="mobileOpen = true"
        >
          <AdminIcon name="menu" class="h-5 w-5" />
        </button>
        <!-- จอคอม: พับ/กาง sidebar -->
        <button
          type="button"
          class="-ml-1 hidden h-8 w-8 items-center justify-center rounded-[8px] text-[#505F76] hover:bg-[#F1F4F2] lg:flex"
          :aria-label="desktopOpen ? 'ซ่อนเมนู' : 'แสดงเมนู'"
          :aria-expanded="desktopOpen"
          aria-controls="admin-sidebar-desktop"
          @click="desktopOpen = !desktopOpen"
        >
          <AdminIcon name="menu" class="h-5 w-5" />
        </button>
        <img :src="logo" alt="" class="h-[29px] w-[29px]" />
        <span class="text-[14px] leading-none text-[#181C1B]">แผนชุมชนเทศบาลตำบลเชียงม่วน</span>
      </div>

      <div class="flex items-center gap-2">
        <ThemeToggle />
      </div>
    </header>

    <div class="flex">
      <!-- จอคอม: sidebar พับได้ด้วยความกว้างที่ยุบลง + เลื่อนออกซ้าย -->
      <div
        class="sticky top-[58px] hidden h-[calc(100vh-58px)] shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out lg:block"
        :class="desktopOpen ? 'w-[214px]' : 'w-0'"
      >
        <AdminSidebar
          id="admin-sidebar-desktop"
          class="flex h-full w-[214px] transition-transform duration-300 ease-in-out"
          :class="desktopOpen ? 'translate-x-0' : '-translate-x-full'"
          :inert="!desktopOpen"
        />
      </div>

      <main class="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-7">
        <RouterView />
      </main>
    </div>

    <!-- จอเล็ก: sidebar แบบ drawer -->
    <div v-if="mobileOpen" class="fixed inset-0 z-40 lg:hidden">
      <button
        type="button"
        class="absolute inset-0 bg-black/40"
        aria-label="ปิดเมนู"
        @click="mobileOpen = false"
      />
      <AdminSidebar class="relative flex h-full w-[214px] shadow-xl" />
    </div>
  </div>
</template>
