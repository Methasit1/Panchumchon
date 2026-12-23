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

// เมนูนำทางฝั่งประชาชน (ไม่มี sidebar) — ใช้ทั้งแถบบนจอใหญ่และแท็บเลื่อนแนวนอนบนมือถือ
const publicNavItems = [
  {
    label: 'หน้าแรก',
    to: '/public/villages',
    isActive: (path) => path === '/public/villages',
  },
  {
    label: 'โครงการทั้งหมด',
    to: '/public/projects',
    isActive: (path) => path === '/public/projects' || path.startsWith('/public/projects/'),
  },
  {
    label: 'สถิติและภาพรวม',
    to: '/public/statistics',
    isActive: (path) => path === '/public/statistics' || path.startsWith('/public/statistics/'),
  },
]

function isNavActive(item) {
  return item.isActive(route.path)
}

function navLinkClass(item) {
  return [
    'inline-flex h-[32px] shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[12.5px] font-medium leading-none transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 sm:text-[13px]',
    isNavActive(item)
      ? 'bg-[#EAF2EE] text-[#1D5C48]'
      : 'text-[#505F76] hover:bg-[#F1F4F2] hover:text-[#181C1B]',
  ]
}
</script>

<template>
  <div class="min-h-screen bg-[#F8FAFC] text-slate-800">
    <RouterView v-if="isStandaloneLayout" />

    <template v-else>
      <header class="sticky top-0 z-20 border-b border-[#BFC9C3]/60 bg-white/80 backdrop-blur-[4px]">
        <div class="mx-auto flex h-[51px] w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <RouterLink
            to="/public/villages"
            class="flex min-w-0 items-center gap-[7px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 rounded-[6px]"
          >
            <img :src="logo" alt="" class="h-[29px] w-[29px] shrink-0" />
            <span class="truncate text-[14px] font-normal leading-none text-[#181C1B] sm:text-[15px]">
              แผนชุมชนเทศบาลตำบลเชียงม่วน
            </span>
          </RouterLink>

          <div class="flex shrink-0 items-center gap-1.5">
            <nav class="hidden items-center gap-1 md:flex" aria-label="เมนูหลัก">
              <RouterLink
                v-for="item in publicNavItems"
                :key="item.to"
                :to="item.to"
                :class="navLinkClass(item)"
                :aria-current="isNavActive(item) ? 'page' : undefined"
              >
                {{ item.label }}
              </RouterLink>
            </nav>
            <ThemeToggle />
          </div>
        </div>

        <!-- มือถือ/จอแคบ: แท็บเลื่อนแนวนอนได้ ไม่กินพื้นที่แนวตั้ง -->
        <nav
          class="border-t border-[#BFC9C3]/40 px-4 sm:px-6 md:hidden"
          aria-label="เมนูหลัก (มือถือ)"
        >
          <div class="flex gap-1.5 overflow-x-auto py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <RouterLink
              v-for="item in publicNavItems"
              :key="item.to"
              :to="item.to"
              :class="navLinkClass(item)"
              :aria-current="isNavActive(item) ? 'page' : undefined"
            >
              {{ item.label }}
            </RouterLink>
          </div>
        </nav>
      </header>

      <main class="mx-auto max-w-6xl ">
        <RouterView />
      </main>
    </template>

    <AppUpdateBanner />
  </div>
</template>
