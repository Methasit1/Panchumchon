<script setup>
import { RouterLink } from 'vue-router'

defineProps({
  items: { type: Array, default: () => [] },
  activeKey: { type: String, default: '' },
  counts: { type: Object, default: () => ({}) },
})
</script>

<template>
  <!-- แท็บข้อมูลพื้นฐาน — ใช้ร่วมกันทุกหน้า (ต้นแบบจากหน้าหมู่บ้าน) -->
  <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
    <RouterLink
      v-for="item in items"
      :key="item.key"
      :to="item.path"
      :aria-current="item.key === activeKey ? 'page' : undefined"
      :class="[
        'flex items-center justify-between gap-3 rounded-[10px] border bg-white px-5 py-[14px] text-[14px] leading-none transition',
        item.key === activeKey
          ? 'border-[#1D5C48] font-medium text-[#181C1B] shadow-[0_0_0_1px_rgba(29,92,72,0.15)]'
          : 'border-[#BFC9C3]/70 text-[#181C1B] hover:border-[#9AA5A0]',
      ]"
    >
      <span>{{ item.summaryLabel }}</span>
      <span class="text-[16px] font-semibold">{{ counts[item.key] ?? 0 }}</span>
    </RouterLink>
  </div>
</template>
