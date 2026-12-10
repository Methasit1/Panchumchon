<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getSession, signOut, updatePassword } from '@/services/auth'
import ThemeToggle from '@/Admin/components/ThemeToggle.vue'
import logo from '@/assets/logo.png'

const router = useRouter()

const password = ref('')
const confirmPassword = ref('')
const error = ref('')
const loading = ref(false)
const ready = ref(false)

onMounted(async () => {
  try {
    const session = await getSession()
    if (!session?.user) {
      error.value = 'ลิงก์ไม่ถูกต้องหรือหมดอายุ กรุณาขอรับลิงก์ใหม่จากหน้าเข้าสู่ระบบ'
      return
    }
    ready.value = true
  } catch (err) {
    error.value = err?.message || 'ตรวจสอบลิงก์ไม่สำเร็จ กรุณาลองใหม่'
  }
})

async function handleSubmit() {
  error.value = ''
  if (password.value !== confirmPassword.value) {
    error.value = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน'
    return
  }
  if (password.value.length < 6) {
    error.value = 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร'
    return
  }
  loading.value = true
  try {
    await updatePassword(password.value)
    await signOut()
    router.push('/admin/login?reset=1')
  } catch (err) {
    error.value = err?.message || 'เปลี่ยนรหัสผ่านไม่สำเร็จ กรุณาลองใหม่'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section class="min-h-screen bg-[#F8FAFC] text-[#181C1B]">
    <header
      class="flex h-[58px] items-center border-b border-[#BFC9C3]/60 bg-white/80 px-4 backdrop-blur-[4px]"
    >
      <img :src="logo" alt="" class="h-[29px] w-[29px]" />
      <span class="ml-[7px] text-[14px] font-normal leading-none text-[#181C1B]">
        แผนชุมชนเทศบาลตำบลเชียงม่วน
      </span>
      <ThemeToggle class="ml-auto" />
    </header>

    <main class="mx-auto w-full max-w-[1440px] px-4 pb-10">
      <div class="mx-auto mt-[120px] w-full max-w-[440px]">
        <div
          class="rounded-[20px] border border-[#BFC9C3] bg-white px-[32px] pb-[32px] pt-[40px] shadow-[0_4px_10px_rgba(15,23,42,0.06)]"
        >
          <div class="flex flex-col items-center">
            <img :src="logo" alt="" class="h-[59px] w-[59px]" />
            <h1 class="mt-[8px] text-center text-[23px] font-medium leading-[31px]">
              ตั้งรหัสผ่านใหม่
            </h1>
            <p class="mt-[9px] text-center text-[12px] leading-[16px] text-[#505F76]">
              กรอกรหัสผ่านใหม่สำหรับบัญชีเจ้าหน้าที่ของคุณ
            </p>
          </div>

          <form v-if="ready" class="mt-[25px]" @submit.prevent="handleSubmit">
            <div>
              <label for="new-password" class="block text-[13px] font-medium">รหัสผ่านใหม่</label>
              <input
                id="new-password"
                v-model="password"
                type="password"
                required
                minlength="6"
                autocomplete="new-password"
                placeholder="••••••••"
                class="mt-[6px] h-10 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[12px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              />
            </div>

            <div class="mt-[16px]">
              <label for="confirm-password" class="block text-[13px] font-medium">ยืนยันรหัสผ่านใหม่</label>
              <input
                id="confirm-password"
                v-model="confirmPassword"
                type="password"
                required
                minlength="6"
                autocomplete="new-password"
                placeholder="••••••••"
                class="mt-[6px] h-10 w-full rounded-[8px] border border-[#BFC9C3] bg-white px-3 text-[12px] text-[#181C1B] outline-none focus:border-[#1D5C48] focus:ring-2 focus:ring-[#1D5C48]/10"
              />
            </div>

            <p v-if="error" role="alert" class="mt-[10px] rounded-[8px] bg-red-50 px-3 py-2 text-[12px] text-red-700">
              {{ error }}
            </p>

            <button
              type="submit"
              :disabled="loading"
              class="mt-[25px] flex h-10 w-full items-center justify-center rounded-[8px] bg-[#1D5C48] text-[14px] font-medium text-white transition hover:bg-[#174C3B] focus:outline-none focus:ring-2 focus:ring-[#1D5C48]/30 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ loading ? 'กำลังบันทึก…' : 'ตั้งรหัสผ่านใหม่' }}
            </button>
          </form>

          <p v-else-if="error" role="alert" class="mt-6 rounded-[8px] bg-red-50 px-3 py-2 text-[12px] text-red-700">
            {{ error }}
          </p>
          <p v-else class="mt-6 text-center text-[12px] text-[#505F76]">กำลังตรวจสอบลิงก์…</p>
        </div>

        <RouterLink
          to="/admin/login"
          class="mt-[27px] flex items-center justify-center text-[12px] text-[#505F76] hover:underline"
        >
          กลับไปหน้าเข้าสู่ระบบ
        </RouterLink>
      </div>
    </main>
  </section>
</template>
