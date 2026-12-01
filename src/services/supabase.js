import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'ยังไม่ได้ตั้งค่า Supabase: ให้สร้างไฟล์ .env.local แล้วใส่ VITE_SUPABASE_URL และ VITE_SUPABASE_ANON_KEY',
  )
}

// ค่าเริ่มต้น (ยังไม่มี flag) = ใช้ localStorage เหมือนเดิม
// ถ้าไม่ติก "จดจำการเข้าสู่ระบบ" จะตั้ง flag เป็น 0 → ใช้ sessionStorage แทน
export const REMEMBER_LOGIN_KEY = 'panchumchon-remember-login'

function activeStorage() {
  try {
    return localStorage.getItem(REMEMBER_LOGIN_KEY) === '0' ? sessionStorage : localStorage
  } catch {
    return localStorage
  }
}

const authStorage = {
  getItem: (key) => activeStorage().getItem(key),
  setItem: (key, value) => activeStorage().setItem(key, value),
  removeItem: (key) => activeStorage().removeItem(key),
}

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storage: authStorage,
  },
})
