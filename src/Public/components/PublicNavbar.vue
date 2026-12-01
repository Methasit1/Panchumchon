<script setup>
import { RouterLink } from 'vue-router'
import logo from '@/assets/logo.png'
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-[#BFC9C3]/60 bg-white/80 backdrop-blur-[4px]">
    <div class="mx-auto flex h-[51px] w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
      <RouterLink to="/public/villages" class="flex min-w-0 items-center gap-[7px]">
        <img :src="logo" alt="" class="h-[29px] w-[29px] shrink-0" />
        <span class="truncate text-[14px] font-normal leading-none text-[#181C1B] sm:text-[15px]">
          ระบบติดตามโครงการ
        </span>
      </RouterLink>

      <RouterLink
        to="/admin/login"
        class="inline-flex h-[34px] shrink-0 items-center justify-center rounded-[8px] bg-[#1D5C48] px-3 text-[12px] font-medium leading-none text-white transition hover:bg-[#174C3B] focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/30 focus:ring-offset-2 sm:px-4 sm:text-[13px]"
      >
        สำหรับเจ้าหน้าที่
      </RouterLink>
    </div>
  </header>
</template>
