import { computed, onMounted, onUnmounted, ref } from 'vue'

const CHECK_INTERVAL_MS = 5 * 60 * 1000
const MIN_CHECK_GAP_MS = 30 * 1000
const VERSION_META = 'meta[name="app-version"]'

function currentBundlePath() {
  const script = document.querySelector('script[type="module"][src]')
  if (!script) return ''
  try {
    return new URL(script.getAttribute('src'), window.location.href).pathname
  } catch {
    return ''
  }
}

function deployedBundlePath(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const script = doc.querySelector('script[type="module"][src]')
  if (!script) return ''
  try {
    return new URL(script.getAttribute('src'), window.location.href).pathname
  } catch {
    return ''
  }
}

// ตรวจว่า deploy ล่าสุดมีเวอร์ชันต่างจากที่หน้านี้กำลังรันอยู่หรือไม่
// ใช้ <meta name="app-version"> ก่อน แล้ว fallback เป็นชื่อไฟล์ bundle
export function useAppUpdate() {
  const updateAvailable = ref(false)
  const deployedVersion = ref('')
  const dismissedVersion = ref('')
  let timer = null
  let checking = false
  let lastCheckedAt = 0

  const showBanner = computed(
    () => updateAvailable.value && dismissedVersion.value !== deployedVersion.value,
  )

  async function check(force = false) {
    if (import.meta.env.DEV || checking || !navigator.onLine) return
    if (!force && Date.now() - lastCheckedAt < MIN_CHECK_GAP_MS) return
    checking = true
    lastCheckedAt = Date.now()
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}index.html?ts=${Date.now()}`, {
        cache: 'no-store',
      })
      if (!res.ok) return
      const html = await res.text()
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const nextVersion = doc.querySelector(VERSION_META)?.getAttribute('content') || ''
      const currentVersion =
        document.querySelector(VERSION_META)?.getAttribute('content') || ''

      if (currentVersion && nextVersion) {
        if (currentVersion !== nextVersion) {
          deployedVersion.value = nextVersion
          updateAvailable.value = true
        }
        return
      }

      // fallback สำหรับ build เก่าที่ไม่มี meta
      const currentPath = currentBundlePath()
      const nextPath = deployedBundlePath(html)
      if (currentPath && nextPath && currentPath !== nextPath) {
        deployedVersion.value = nextPath
        updateAvailable.value = true
      }
    } catch {
      // เน็ตหลุดชั่วคราวไม่ควรกวนผู้ใช้ — ตรวจรอบถัดไปแทน
    } finally {
      checking = false
    }
  }

  function dismiss() {
    dismissedVersion.value = deployedVersion.value
  }

  function reload() {
    window.location.reload()
  }

  function onVisible() {
    if (document.visibilityState === 'visible') check()
  }

  function onFocus() {
    check()
  }

  onMounted(() => {
    if (import.meta.env.DEV) return
    check(true)
    timer = window.setInterval(check, CHECK_INTERVAL_MS)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onFocus)
  })

  onUnmounted(() => {
    if (timer) window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onFocus)
  })

  return { showBanner, dismiss, reload }
}
