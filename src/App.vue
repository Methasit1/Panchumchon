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
  router.push('/')
}

const isStatisticsRoute = computed(() => route.name === 'public-statistics')
</script>

<template>
  <div class="min-h-screen bg-[#F8FAF9] text-slate-800">
    <RouterView v-if="isStandaloneLayout" />

    <template v-else>
      <header class="sticky top-0 z-20 w-full border-b border-[#DBE5DC] bg-white/95 backdrop-blur">
        <div
          class="mx-auto flex h-[64px] w-full max-w-6xl items-center justify-between gap-2 px-4 sm:h-[74px] sm:gap-4 sm:px-6 lg:h-[78px] lg:px-8"
        >
          <RouterLink
            to="/"
            aria-label="แผนชุมชน เทศบาลตำบลเชียงม่วน กลับหน้าแรก"
            class="flex min-w-0 items-center gap-1.5 rounded-[10px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:gap-2.5"
          >
            <img
              :src="logo"
              alt=""
              class="h-9 w-9 shrink-0 sm:h-11 sm:w-11 lg:h-[52px] lg:w-[52px]"
            />
            <span
              class="flex min-w-0 flex-col items-start leading-none lg:flex-row lg:items-center lg:gap-4"
            >
              <b
                class="truncate text-[16px] font-bold leading-tight text-[#086449] sm:text-[20px] lg:text-[24px]"
              >
                แผนชุมชน
              </b>
              <small
                class="mt-0.5 truncate text-[10px] font-medium leading-tight text-[#163a33] max-[359px]:hidden sm:text-[13px] lg:mt-0 lg:border-l lg:border-[#CFDED4] lg:pl-4 lg:text-[16.5px] lg:font-normal"
              >
                เทศบาลตำบลเชียงม่วน
              </small>
            </span>
          </RouterLink>

          <div class="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <RouterLink
              :to="{ path: '/', hash: '#about' }"
              class="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-[12px] px-2 text-[12.5px] font-semibold text-[#086449] transition hover:bg-[#EDF6ED] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:h-11 sm:gap-1.5 sm:px-3 sm:text-[14px] lg:text-[15.5px]"
            >
              <svg
                viewBox="0 0 24 24"
                class="h-[18px] w-[18px] shrink-0 max-[399px]:hidden"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5M12 8h.01" />
              </svg>
              <span
                >เกี่ยวกับ<span class="hidden sm:inline">แผนชุมชน</span></span
              >
            </RouterLink>

            <RouterLink
              :to="{ name: 'public-statistics' }"
              class="inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-[12px] px-2 text-[12.5px] font-semibold text-[#086449] transition hover:bg-[#EDF6ED] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:h-11 sm:gap-1.5 sm:px-3 sm:text-[14px] lg:text-[15.5px]"
              :class="isStatisticsRoute ? 'bg-[#EDF6ED]' : ''"
              :aria-current="isStatisticsRoute ? 'page' : undefined"
            >
              <svg
                viewBox="0 0 24 24"
                class="h-[18px] w-[18px] shrink-0 max-[399px]:hidden"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M4 20V10M10 20V4M16 20v-7M20 20H4" />
              </svg>
              <span>ดูกราฟ</span>
            </RouterLink>

            <ThemeToggle />
          </div>
        </div>
      </header>

      <main class="w-full">
        <RouterView />
      </main>
    </template>

    <AppUpdateBanner />
  </div>
</template>
