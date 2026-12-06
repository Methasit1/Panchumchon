<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { MODE_LABEL, useTheme } from '@/shared/composables/useTheme'
import AdminIcon from './icons/AdminIcon.vue'

const { theme, set } = useTheme()

const open = ref(false)
const root = ref(null)

const options = [
  { value: 'light', label: 'โหมดสว่าง', icon: 'sun' },
  { value: 'dark', label: 'โหมดมืด', icon: 'moon' },
  { value: 'system', label: 'ตามระบบ', icon: 'monitor' },
]

const currentIcon = computed(
  () => options.find((option) => option.value === theme.value)?.icon ?? 'sun',
)
const currentLabel = computed(() => MODE_LABEL[theme.value] ?? 'โหมดสว่าง')

function choose(value) {
  set(value)
  open.value = false
}

function handleDocumentClick(event) {
  if (root.value && !root.value.contains(event.target)) open.value = false
}

function handleKeydown(event) {
  if (event.key === 'Escape') open.value = false
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  document.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div ref="root" class="relative">
    <button
      type="button"
      :aria-label="`ธีม: ${currentLabel} — เปลี่ยนธีม`"
      :title="currentLabel"
      aria-haspopup="menu"
      :aria-expanded="open"
      class="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#505F76] transition hover:bg-[#F1F4F2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
      @click.stop="open = !open"
    >
      <AdminIcon :name="currentIcon" class="h-[18px] w-[18px]" />
    </button>

    <div
      v-if="open"
      role="menu"
      class="absolute right-0 top-[calc(100%+6px)] z-50 w-[152px] overflow-hidden rounded-[10px] border border-[#E3E8E5] bg-white py-1 shadow-[0_10px_30px_rgba(15,23,42,0.18)]"
    >
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        role="menuitemradio"
        :aria-checked="theme === option.value"
        class="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition hover:bg-[#F1F4F2]"
        :class="theme === option.value ? 'font-medium text-[#1D5C48]' : 'text-[#505F76]'"
        @click="choose(option.value)"
      >
        <AdminIcon :name="option.icon" class="h-4 w-4 shrink-0" />
        <span class="flex-1">{{ option.label }}</span>
        <AdminIcon
          v-if="theme === option.value"
          name="seal-check"
          class="h-4 w-4 shrink-0 text-[#1D5C48]"
        />
      </button>
    </div>
  </div>
</template>
