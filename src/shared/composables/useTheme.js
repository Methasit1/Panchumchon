import { computed, ref } from 'vue'

const STORAGE_KEY = 'panchumchon-theme'

// โหมดที่ผู้ใช้เลือกได้: สว่าง / มืด / ตามระบบ
// ค่าเริ่มต้นเป็น "สว่าง" เพื่อไม่เปลี่ยนพฤติกรรมเดิมของผู้ใช้
export const THEME_MODES = Object.freeze(['light', 'dark', 'system'])
const DEFAULT_MODE = 'light'

const preference = ref(DEFAULT_MODE)
const systemDark = ref(false)
let mediaQuery = null

export const MODE_LABEL = Object.freeze({
  light: 'โหมดสว่าง',
  dark: 'โหมดมืด',
  system: 'ตามระบบ',
})

function prefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

// ธีมที่ใช้จริงหลังresolve "ตามระบบ" แล้ว
const resolvedTheme = computed(() => {
  if (preference.value === 'system') return systemDark.value ? 'dark' : 'light'
  return preference.value
})

export function applyTheme(value) {
  if (typeof document === 'undefined') return
  const isDark = value === 'dark'
  document.documentElement.classList.toggle('dark', isDark)
  document.documentElement.dataset.theme = value
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light'
}

function persist(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // localStorage อาจถูกบล็อก — ไม่เป็นไร
  }
}

function set(value) {
  if (!THEME_MODES.includes(value)) return
  preference.value = value
  persist(value)
  applyTheme(resolvedTheme.value)
}

// กดปุ่มครั้งเดียวสลับ สว่าง → มืด → ตามระบบ → สว่าง
function cycle() {
  const index = THEME_MODES.indexOf(preference.value)
  set(THEME_MODES[(index + 1) % THEME_MODES.length])
}

export function initTheme() {
  let initial = DEFAULT_MODE
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (THEME_MODES.includes(saved)) initial = saved
  } catch {
    // ใช้ค่าเริ่มต้น
  }

  systemDark.value = prefersDark()
  preference.value = initial
  applyTheme(resolvedTheme.value)

  // ติดตามการเปลี่ยนธีมของระบบแบบ real-time (เฉพาะโหมด "ตามระบบ")
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && !mediaQuery) {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = (event) => {
      systemDark.value = event.matches
      if (preference.value === 'system') applyTheme(resolvedTheme.value)
    }
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange)
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleChange)
    }
  }
}

export function useTheme() {
  return {
    // theme คือค่าที่ผู้ใช้เลือก (light/dark/system)
    theme: preference,
    preference,
    resolvedTheme,
    modes: THEME_MODES,
    labels: MODE_LABEL,
    set,
    cycle,
    // คงชื่อเดิมไว้ให้โค้ด/components เดิมเรียกใช้ได้
    toggle: cycle,
  }
}
