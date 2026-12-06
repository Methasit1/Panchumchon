<script setup>
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { displayName, isAdmin, logout } from '@/store/auth'
import ThemeToggle from '@/Admin/components/ThemeToggle.vue'
import AppUpdateBanner from '@/shared/components/AppUpdateBanner.vue'
import logo from '@/assets/logo.png'

const route = useRoute()
const router = useRouter()

// โซน admin มี AdminLayout (header + sidebar) ของตัวเอง จึงไม่ต้องใช้ header สาธารณะซ้ำ
// ส่วนหน้า standalone (เช่น 404) ให้แสดงเฉพาะเนื้อหาของหน้า
const isStandaloneLayout = computed(
  () => route.meta.area === 'admin' || route.meta.standaloneLayout === true,
)

async function handleLogout() {
  await logout()
  router.push('/public/villages')
}
</script>

<template>
  <div class="min-h-screen bg-[#F8FAFC] text-slate-800">
    <RouterView v-if="isStandaloneLayout" />

    <template v-else>
      <header class="sticky top-0 z-20 border-b border-[#BFC9C3]/60 bg-white/80 backdrop-blur-[4px]">
        <div class="mx-auto flex h-[51px] w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <RouterLink to="/public/villages" class="flex min-w-0 items-center gap-[7px]">
            <img :src="logo" alt="" class="h-[29px] w-[29px] shrink-0" />
            <span class="truncate text-[14px] font-normal leading-none text-[#181C1B] sm:text-[15px]">
              แผนชุมชนเทศบาลตำบลเชียงม่วน
            </span>
          </RouterLink>

          <ThemeToggle />
        </div>
      </header>

      <main class="mx-auto max-w-6xl ">
        <RouterView />
      </main>
    </template>

    <AppUpdateBanner />
  </div>
</template>
