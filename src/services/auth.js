import { REMEMBER_LOGIN_KEY, supabase } from './supabase'

export async function getSession() {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session
}

export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
  return data
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange(callback)
}

// เรียกก่อน signIn() เพื่อเลือกว่าจะเก็บ session แบบถาวรหรือเฉพาะแท็บ
export function setRememberLogin(remember) {
  try {
    localStorage.setItem(REMEMBER_LOGIN_KEY, remember ? '1' : '0')
    if (!remember) {
      // เคลียร์ session เก่าที่ค้างใน localStorage กันกลับมาโผล่ตอนติกในครั้งหน้า
      Object.keys(localStorage)
        .filter((key) => key.startsWith('sb-') && key.endsWith('-auth-token'))
        .forEach((key) => localStorage.removeItem(key))
    }
  } catch {
    // ไม่ได้ใช้ localStorage → ปล่อยให้ session อยู่เฉพาะในหน่วยความจำ
  }
}

export async function requestPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/reset-password`,
  })
  if (error) throw error
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

// F02 / BR-01: เฉพาะ user_account ที่ role = ADMIN, is_active = true และ role ยังใช้งานอยู่เท่านั้น
export async function fetchAdminProfile(user) {
  if (!user) return null

  const { data, error } = await supabase
    .from('user_account')
    .select('user_id, username, display_name, is_active, role:role_id ( role_name, is_active )')
    .eq('user_id', user.id)
    .maybeSingle()

  if (error) throw error
  return data
}

export function hasAdminRole(profile) {
  return Boolean(
    profile?.is_active === true &&
      profile.role?.is_active === true &&
      profile.role?.role_name === 'ADMIN',
  )
}
