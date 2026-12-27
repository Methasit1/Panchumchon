<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import VillageArt from '@/Public/components/VillageArt.vue'
import PublicMap from '@/Public/components/PublicMap.vue'
import { PROJECT_STATUS } from '@/shared/constants/status'
import { getVillageLocation } from '@/shared/constants/villageLocations'
import { formatNumber } from '@/shared/utils/format'
import { villageLabel } from '@/shared/utils/village'
import { getPublicProjectById, listAllProjects, listVillages } from '@/services/public'

const WORK_COUNT = 3

const villages = ref([])
const villagesLoading = ref(true)
const villagesError = ref('')

const works = ref([])
const worksLoading = ref(true)
const worksError = ref('')

const projectCount = ref(0)
const completedCount = ref(0)

// Mobile: แสดงทีละตำบลเพื่อลดการเลื่อนยาว
const mobileDistrict = ref('เชียงม่วน')

// จัดกลุ่มหมู่บ้านตามตำบล (เรียงตาม compareVillageOrder จาก listVillages อยู่แล้ว)
const villageGroups = computed(() => {
  const groups = []
  villages.value.forEach((village, index) => {
    const key = village.subdistrict || 'อื่น ๆ'
    let group = groups.find((item) => item.key === key)
    if (!group) {
      group = {
        key,
        label: village.subdistrict ? `ต.${village.subdistrict}` : 'อื่น ๆ',
        items: [],
      }
      groups.push(group)
    }
    group.items.push({ village, variant: index + 1 })
  })
  return groups
})

const activeMobileGroup = computed(() => {
  const groups = villageGroups.value
  if (!groups.length) return null
  return groups.find((group) => group.key === mobileDistrict.value) || groups[0]
})

// ถ้าข้อมูลตำบลจริงไม่ตรงกับค่าเริ่มต้น ให้เลือกกลุ่มแรกที่มีอยู่จริง
watch(
  villageGroups,
  (groups) => {
    if (!groups.length) return
    if (!groups.some((group) => group.key === mobileDistrict.value)) {
      mobileDistrict.value = groups[0].key
    }
  },
  { immediate: true },
)

const mapMarkers = computed(() =>
  villages.value
    .map((village) => {
      const location = getVillageLocation(village)
      if (!location) return null
      return {
        id: village.id,
        latitude: location.latitude,
        longitude: location.longitude,
        label: village.name,
      }
    })
    .filter(Boolean),
)

const statCards = computed(() => [
  {
    label: 'หมู่บ้านในเขตเทศบาล',
    value: villagesLoading.value ? '—' : formatNumber(villages.value.length),
    unit: 'แห่ง',
  },
  {
    label: 'โครงการในแผนชุมชน',
    value: worksLoading.value ? '—' : formatNumber(projectCount.value),
    unit: 'โครงการ',
  },
  {
    label: 'ดำเนินการเสร็จสิ้น',
    value: worksLoading.value ? '—' : formatNumber(completedCount.value),
    unit: 'โครงการ',
  },
])

function shuffle(list) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

async function buildWorks(projects) {
  const completed = (projects || []).filter(
    (project) => String(project?.status ?? '') === PROJECT_STATUS.COMPLETED,
  )
  if (!completed.length) {
    works.value = []
    return
  }

  // สุ่มใหม่ทุกครั้งที่เปิดหน้า แล้วค่อยดึงรูปหลังปรับปรุงของเฉพาะโครงการที่ถูกสุ่ม
  const picked = shuffle(completed).slice(0, WORK_COUNT)
  works.value = await Promise.all(
    picked.map(async (project) => {
      let imageUrl = ''
      try {
        const detail = await getPublicProjectById(project.id)
        imageUrl = detail?.afterImages?.[0]?.url || ''
      } catch {
        // ไม่มีรูปก็แสดงภาพประกอบแทนได้
      }
      return { ...project, imageUrl }
    }),
  )
}

async function loadData() {
  villagesLoading.value = true
  worksLoading.value = true
  villagesError.value = ''
  worksError.value = ''

  const [villageResult, projectResult] = await Promise.allSettled([
    listVillages(),
    listAllProjects(),
  ])

  if (villageResult.status === 'fulfilled') {
    villages.value = villageResult.value || []
  } else {
    villagesError.value = villageResult.reason?.message || 'ไม่สามารถโหลดรายชื่อหมู่บ้านได้'
  }
  villagesLoading.value = false

  if (projectResult.status === 'fulfilled') {
    try {
      const projects = projectResult.value || []
      projectCount.value = projects.length
      completedCount.value = projects.filter(
        (project) => String(project?.status ?? '') === PROJECT_STATUS.COMPLETED,
      ).length
      await buildWorks(projects)
    } catch (error) {
      works.value = []
      worksError.value = error?.message || 'ไม่สามารถโหลดผลงานในชุมชนได้'
    }
  } else {
    works.value = []
    worksError.value = projectResult.reason?.message || 'ไม่สามารถโหลดผลงานในชุมชนได้'
  }
  worksLoading.value = false
}

onMounted(loadData)
</script>

<template>
  <div class="min-h-screen w-full bg-[#F8FAF9] text-[#181C1B]">
    <!-- Hero -->
    <section class="public-hero relative isolate overflow-hidden border-b border-[#DCE5E1]/70">
      <div
        class="public-hero-inner relative z-10 mx-auto w-full max-w-6xl px-4 pb-10 pt-8 sm:px-6 sm:pb-14 sm:pt-12 lg:px-8 lg:pb-16 lg:pt-16"
      >
        <div class="public-hero-copy relative z-10">
          <span
            class="inline-flex items-center gap-2 rounded-full border border-[#DCE5E1] bg-white/80 px-3 py-1.5 text-[11.5px] font-semibold leading-none text-[#086449] shadow-[0_1px_2px_#153c2c08] sm:text-[12.5px]"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-[#086449]" aria-hidden="true" />
            แผนชุมชนเทศบาลตำบลเชียงม่วน
          </span>

          <h1
            class="mt-4 max-w-[700px] text-[clamp(27px,4.2vw,47px)] font-bold leading-[1.3] tracking-[-0.03em] text-[#163a33]"
          >
            เรื่องที่หมู่บ้านเราเสนอไป
            <em class="block not-italic text-[#086449]">ถึงไหนแล้ว?</em>
          </h1>

          <p class="mt-4 max-w-[540px] text-[15px] leading-[1.75] text-[#354f47] sm:text-[18px]">
            ดูข้อเสนอของชุมชนที่อยู่ในแผนพัฒนาท้องถิ่น
            <span class="public-hero-sub block"
              >ติดตามความคืบหน้าและงบประมาณของแต่ละโครงการ</span
            >
          </p>

          <div class="mt-6 flex flex-wrap items-center gap-3">
            <a
              href="#villages"
              class="inline-flex h-11 items-center gap-2 rounded-[12px] bg-[#1D5C48] px-5 text-[14px] font-semibold text-white shadow-[0_8px_18px_#1d5c4829] transition hover:bg-[#174C3B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 focus-visible:ring-offset-2"
            >
              เลือกหมู่บ้าน
              <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 5v14m0 0 6-6m-6 6-6-6" />
              </svg>
            </a>
            <RouterLink
              :to="{ name: 'public-statistics' }"
              class="inline-flex h-11 items-center gap-2 rounded-[12px] border border-[#CFE2D7] bg-white/85 px-5 text-[14px] font-semibold text-[#1D5C48] shadow-[0_1px_2px_#153c2c08] transition hover:border-[#86B79C] hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 focus-visible:ring-offset-2"
            >
              <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 20V10M10 20V4M16 20v-7M20 20H4" />
              </svg>
              ดูกราฟภาพรวม
            </RouterLink>
          </div>

          <!-- ตัวเลขจริงจากข้อมูล -->
          <dl class="mt-8 grid max-w-[480px] grid-cols-3 gap-3 border-t border-[#CFE2D7] pt-5">
            <div v-for="card in statCards" :key="card.label" class="min-w-0">
              <dt class="text-[11px] leading-snug text-[#4f685f] sm:text-[12px]">
                {{ card.label }}
              </dt>
              <dd class="mt-1 flex flex-wrap items-baseline gap-x-1.5">
                <span class="text-[22px] font-bold leading-none tracking-[-0.02em] text-[#163a33] sm:text-[26px]">
                  {{ card.value }}
                </span>
                <span class="text-[11px] font-medium text-[#4f685f]">{{ card.unit }}</span>
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <svg
        class="public-panorama"
        viewBox="0 0 760 240"
        preserveAspectRatio="xMaxYMax meet"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="public-landing-hill" x2=".2" y2="1">
            <stop stop-color="#78b7a0" />
            <stop offset="1" stop-color="#a1c99a" />
          </linearGradient>
          <linearGradient id="public-landing-soft-edge">
            <stop stop-color="white" stop-opacity="0" />
            <stop offset=".38" stop-color="white" />
          </linearGradient>
          <mask id="public-landing-edge">
            <rect width="760" height="240" fill="url(#public-landing-soft-edge)" />
          </mask>
          <g id="public-landing-birds" stroke="#285b51" stroke-width="2.2" fill="none" stroke-linecap="round">
            <path d="M0 5Q6 4 10 10Q13 2 21 1M26 16Q31 15 34 20Q38 14 43 14" />
          </g>
          <g id="public-landing-tree">
            <path fill="currentColor" d="M0-69C-19-68-26-14-1-15C30-15 14-69 0-69Z" />
            <path fill="#124a422b" d="M-7-66Q-11-25 13-25Q2-7-13-22Q-23-43-7-66" />
            <path d="M0 0V-48M0-30L8-39M0-24L-10-37" stroke="#205649" stroke-width="3" stroke-linecap="round" fill="none" />
          </g>
          <g id="public-landing-oak">
            <path fill="currentColor" d="M-16-12C-37-13-32-40-21-42C-20-66 10-72 17-46C38-45 36-14 15-12Z" />
            <path fill="#113f3629" d="M-19-49Q-14-17 28-21Q20-7-16-12Q-42-17-19-49" />
            <path d="M0 0v-39M0-19l-13-11M0-26l11-11" stroke="#254d3d" stroke-width="3.5" stroke-linecap="round" fill="none" />
          </g>
          <g id="public-landing-house">
            <path d="M-43 0v-35l20-22 20 24V0" fill="#fff4cb" />
            <path d="M-3-33H44V0H-3" fill="#e6b979" />
            <path d="M-49-29l26-35 28 35h-11l-17-22-17 22Z" fill="#873f2c" />
            <path d="M-23-64q27 5 48 1Q40-34 52-29H3Z" fill="currentColor" />
            <path d="M-23-64Q4-60 25-63M-48-29l25-35L3-29h49" stroke="#7f4131" stroke-width="2.5" fill="none" />
            <path fill="#674431" d="M-30 0v-22h14V0M7-22h9v13H7zm19 0h9v13h-9z" />
            <path stroke="#874f2f" d="M-43 0H44" stroke-width="4" />
            <circle cx="-23" cy="-36" r="3.3" fill="#ac673f" />
          </g>
          <g id="public-landing-rice" fill="none" stroke="#59883d" stroke-width="2" stroke-linecap="round">
            <path d="M0 0l-4-7m4 7 1-10m-1 10 5-5M13 2l-3-5m3 5 4-7" />
          </g>
          <g id="public-landing-ridge">
            <path d="M0 160L55 130Q78 106 99 122L168 92Q192 75 210 90L244 103L283 81Q302 68 318 79L355 94L404 63Q427 48 452 64L509 94L560 68Q589 48 626 83L678 56L714 63L760 31V215H0" fill="#b2d6c4" />
            <path d="M43 169Q111 146 143 148Q200 92 254 114L310 131Q347 118 386 95Q424 72 458 99L520 123Q573 114 627 88Q651 74 688 91L760 71V199H0" fill="url(#public-landing-hill)" />
            <path d="M132 184Q195 152 254 157Q319 107 366 124Q406 131 444 161Q547 118 595 130Q672 80 760 91V198H130" fill="#47977b" />
          </g>
        </defs>
        <circle cx="532" cy="70" r="43" fill="#ffcd65" />
        <path fill="#fffdf3" d="M294 59q1-11 20-10 10-23 34-9 9 1 13 10 18-3 24 9M562 69q6-9 17-8 6-17 23-11 17-19 35 6 26-4 30 13" />
        <use href="#public-landing-birds" transform="translate(405 17) scale(.87)" />
        <g mask="url(#public-landing-edge)">
          <use href="#public-landing-ridge" />
          <path d="M0 200Q120 159 226 175Q312 140 407 168Q483 123 553 157Q661 123 760 128V240H0" fill="#338365" />
          <path d="M0 198Q118 185 259 175T537 183Q664 172 760 156V240H0" fill="#bdd86f" />
          <path d="M0 223Q217 151 468 198L0 235Z" fill="#e6d673" />
          <path d="M0 240Q219 198 546 177L760 180V240" fill="#84bb61" />
          <path d="M276 240Q452 171 760 179V240" fill="#edd578" />
          <path d="M0 208Q154 180 305 188M0 228Q137 206 382 190M162 240Q267 213 426 200M304 240Q421 202 630 193M406 240Q525 214 631 209" fill="none" stroke="#ffefae" stroke-width="4" />
          <path d="M603 180Q416 191 497 211Q552 224 452 240H568Q633 221 536 207Q469 192 619 180" fill="#fcf4c5" />
          <use href="#public-landing-tree" transform="translate(273 177) scale(.6)" color="#2b7054" />
          <use href="#public-landing-house" transform="translate(317 178) scale(.46)" color="#c47846" />
          <use href="#public-landing-oak" transform="translate(355 179) scale(.57)" color="#52974a" />
          <use href="#public-landing-tree" transform="translate(468 180) scale(1.1)" color="#1d674e" />
          <use href="#public-landing-tree" transform="translate(448 181) scale(.7)" color="#427f42" />
          <use href="#public-landing-house" transform="translate(522 180) scale(.84)" color="#c56740" />
          <use href="#public-landing-oak" transform="translate(566 182) scale(.7)" color="#739e45" />
          <use href="#public-landing-house" transform="translate(637 184) scale(1.26)" color="#dc7040" />
          <use href="#public-landing-tree" x="694" y="185" color="#62953d" />
          <use href="#public-landing-oak" transform="translate(740 187) scale(1.77)" color="#226945" />
          <path d="M560 240Q625 197 760 177V240" fill="#7ca745" />
          <path d="M0 240Q144 228 288 232L372 240M588 240Q607 219 634 224Q636 209 660 213Q669 186 696 199Q720 160 760 175V240" fill="#35784d" />
          <path d="M647 240Q659 213 686 224Q694 208 712 212Q732 182 760 198V240" fill="#155d49" />
          <use href="#public-landing-rice" x="247" y="222" />
          <use href="#public-landing-rice" x="294" y="213" />
          <use href="#public-landing-rice" x="389" y="233" />
          <use href="#public-landing-rice" x="203" y="201" />
        </g>
      </svg>
    </section>

    <!-- เลือกหมู่บ้าน -->
    <section
      id="villages"
      class="scroll-mt-24 w-full bg-[#F8FAF9]"
      aria-labelledby="village-heading"
    >
      <div class="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div class="text-center">
          <p class="text-[12px] font-semibold tracking-[0.08em] text-[#086449]">
            สำรวจหมู่บ้าน
          </p>
          <h2
            id="village-heading"
            class="mt-2 flex items-center justify-center gap-3 text-center text-[23px] font-bold leading-snug text-[#163a33] sm:text-[28px]"
          >
            <span class="hidden h-px w-10 bg-[#B6CDBB] sm:block" aria-hidden="true" />
            เลือกหมู่บ้านของคุณ
            <span class="hidden h-px w-10 bg-[#B6CDBB] sm:block" aria-hidden="true" />
          </h2>
          <p class="mx-auto mt-2 max-w-xl text-[13px] leading-6 text-[#505F76] sm:text-[14px]">
            เลือกหมู่บ้านเพื่อดูรายการโครงการ งบประมาณ และความคืบหน้า
          </p>
        </div>

        <div
          v-if="villagesError"
          class="mt-6 rounded-[18px] border border-red-200 bg-red-50 px-4 py-6 text-center text-[14px] text-red-700"
          role="alert"
        >
          <p>{{ villagesError }}</p>
          <button
            type="button"
            class="mt-2 rounded border border-red-300 px-3 py-1 text-[12px] font-medium text-red-700 hover:bg-red-100"
            @click="loadData"
          >
            ลองใหม่
          </button>
        </div>

        <div
          v-else-if="villagesLoading"
          class="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
          aria-hidden="true"
        >
          <div
            v-for="n in 8"
            :key="n"
            class="h-[168px] animate-pulse rounded-[22px] border border-[#DCE5E1] bg-white sm:h-[196px]"
          />
        </div>

        <p
          v-else-if="villages.length === 0"
          class="mt-6 rounded-[18px] border border-[#DCE5E1] bg-white px-4 py-8 text-center text-[14px] text-[#505F76]"
        >
          ยังไม่มีข้อมูลหมู่บ้าน
        </p>

        <template v-else>
          <!-- Desktop: แสดงทุกตำบลจัดกลุ่ม -->
          <div class="mt-8 hidden space-y-8 sm:block">
            <div v-for="group in villageGroups" :key="group.key">
              <h3
                class="mb-3 flex items-center gap-2 text-[13px] font-semibold text-[#505F76] sm:text-[14px]"
              >
                <span class="h-1.5 w-1.5 rounded-full bg-[#1D5C48]" aria-hidden="true" />
                {{ group.label }}
                <span class="font-normal text-[#707974]"
                  >· {{ group.items.length }} หมู่บ้าน</span
                >
              </h3>
              <div class="flex flex-wrap justify-center gap-4">
                <RouterLink
                  v-for="{ village, variant } in group.items"
                  :key="village.id"
                  :to="{ name: 'public-projects', params: { villageId: village.id } }"
                  class="group relative flex w-[calc((100%-2rem)/3)] flex-col items-center justify-center gap-2 rounded-[22px] border border-[#DCE5E1] bg-white px-3 pb-[18px] pt-4 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] transition duration-200 hover:-translate-y-1 hover:border-[#86B79C] hover:shadow-[0_12px_26px_#184e3614] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30 lg:w-[calc((100%-3rem)/4)]"
                >
                  <VillageArt
                    :moo="village.mooNo"
                    :variant="variant"
                    class="h-[62px] w-[98px] sm:h-[72px] sm:w-[112px] lg:h-[82px] lg:w-[128px]"
                  />
                  <span class="text-[12px] font-semibold leading-none text-[#1D5C48] sm:text-[13px]">
                    หมู่ที่ {{ village.mooNo }}
                  </span>
                  <span
                    class="text-center text-[16px] font-semibold leading-snug text-[#181C1B] sm:text-[18px]"
                  >
                    {{ villageLabel(village.rawName || village.name) }}
                  </span>
                  <span class="text-[11px] leading-none text-[#505F76] sm:text-[12px]">
                    ต.{{ village.subdistrict }}
                  </span>
                  <span
                    class="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full bg-[#EAF2EE] text-[#1D5C48] transition group-hover:bg-[#1D5C48] group-hover:text-white"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M4 12h15m-6-6 6 6-6 6" />
                    </svg>
                  </span>
                </RouterLink>
              </div>
            </div>
          </div>

          <!-- Mobile: แท็บเลือกตำบล + การ์ด 3 คอลัมน์กะทัดรัด -->
          <div class="mt-6 sm:hidden">
            <div
              class="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              role="tablist"
              aria-label="เลือกตำบล"
            >
              <button
                v-for="group in villageGroups"
                :key="group.key"
                type="button"
                role="tab"
                :aria-selected="activeMobileGroup?.key === group.key"
                class="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
                :class="
                  activeMobileGroup?.key === group.key
                    ? 'border-[#1D5C48] bg-[#1D5C48] text-white'
                    : 'border-[#D6E1DC] bg-white text-[#4B5B57]'
                "
                @click="mobileDistrict = group.key"
              >
                {{ group.label }}
                <span
                  class="rounded-full px-1.5 py-0.5 text-[11px] leading-none"
                  :class="
                    activeMobileGroup?.key === group.key
                      ? 'bg-white/20 text-white'
                      : 'bg-[#EDF6ED] text-[#1D5C48]'
                  "
                >
                  {{ group.items.length }}
                </span>
              </button>
            </div>

            <div
              v-if="activeMobileGroup"
              class="mt-4 grid grid-cols-3 gap-2.5"
              role="tabpanel"
            >
              <RouterLink
                v-for="{ village, variant } in activeMobileGroup.items"
                :key="village.id"
                :to="{ name: 'public-projects', params: { villageId: village.id } }"
                class="group relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-[16px] border border-[#DCE5E1] bg-white px-1.5 pb-3 pt-3 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
              >
                <VillageArt
                  :moo="village.mooNo"
                  :variant="variant"
                  class="h-[46px] w-[70px]"
                />
                <span class="text-[10.5px] font-semibold leading-none text-[#1D5C48]">
                  หมู่ที่ {{ village.mooNo }}
                </span>
                <span
                  class="line-clamp-2 min-h-[32px] text-center text-[12.5px] font-semibold leading-[1.3] text-[#181C1B]"
                >
                  {{ villageLabel(village.rawName || village.name) }}
                </span>
                <span
                  class="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-[#EAF2EE] text-[#1D5C48]"
                  aria-hidden="true"
                >
                  <svg viewBox="0 0 24 24" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M4 12h15m-6-6 6 6-6 6" />
                  </svg>
                </span>
              </RouterLink>
            </div>
          </div>
        </template>
      </div>
    </section>

    <!-- แผนที่ 13 หมู่บ้าน -->
    <section class="w-full border-y border-[#DCE5E1]/70 bg-white" aria-labelledby="map-heading">
      <div class="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p class="text-[12px] font-semibold tracking-[0.08em] text-[#086449]">
              แผนที่ชุมชน
            </p>
            <h2
              id="map-heading"
              class="mt-1.5 text-[22px] font-bold leading-snug text-[#163a33] sm:text-[28px]"
            >
              แผนที่หมู่บ้านในเขตเทศบาล
            </h2>
            <p class="mt-1.5 max-w-2xl text-[13px] leading-6 text-[#505F76] sm:text-[14px]">
              แสดงตำแหน่งที่ตั้งของหมู่บ้านทั้งหมดในเขตเทศบาลตำบลเชียงม่วน
            </p>
          </div>
          <div v-if="!villagesLoading && !villagesError" class="flex flex-wrap items-center gap-2">
            <span
              v-for="group in villageGroups"
              :key="group.key"
              class="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5E1] bg-[#F8FAF9] px-3 py-1.5 text-[12px] font-medium text-[#354f47]"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-[#086449]" aria-hidden="true" />
              {{ group.label }} {{ group.items.length }}
            </span>
            <span class="inline-flex items-center gap-1.5 rounded-full bg-[#EAF2EE] px-3 py-1.5 text-[12px] font-semibold text-[#1D5C48]">
              {{ mapMarkers.length }} หมู่บ้าน
            </span>
          </div>
        </div>

        <div
          class="rounded-[24px] border border-[#DCE5E1] bg-white p-2 shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] sm:p-3"
        >
          <PublicMap
            :markers="mapMarkers"
            :fit="true"
            height-class="h-[300px] sm:h-[420px]"
            label="แผนที่แสดงที่ตั้งหมู่บ้านทั้ง 13 แห่งในเขตเทศบาลตำบลเชียงม่วน"
            :empty-text="villagesLoading ? 'กำลังโหลดแผนที่...' : 'ยังไม่มีข้อมูลพิกัดที่ตั้งของหมู่บ้าน'"
          />
        </div>
        <p class="mt-3 text-[11px] leading-5 text-[#505F76]">
          แผนที่แสดงแบบดูอย่างเดียว ไม่สามารถเลื่อนหรือซูมได้ · ข้อมูลแผนที่ © OpenStreetMap contributors
        </p>
      </div>
    </section>

    <!-- เกี่ยวกับแผนชุมชน (2 ย่อหน้า) -->
    <section id="about" class="scroll-mt-24 w-full bg-white" aria-labelledby="about-heading">
      <div
        class="mx-auto grid w-full max-w-6xl items-center gap-6 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[0.82fr_1.18fr] lg:gap-12 lg:px-8"
      >
        <div
          class="relative overflow-hidden rounded-[26px] border border-[#D3E4D6] bg-[#EDF6ED] p-6 shadow-[0_3px_8px_#153c2c06] sm:p-9"
        >
          <span
            class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[#FFCD65]/35 blur-2xl"
            aria-hidden="true"
          />
          <span
            class="absolute -bottom-10 -left-8 h-36 w-36 rounded-full bg-[#78B7A0]/30 blur-2xl"
            aria-hidden="true"
          />
          <div class="relative z-10 flex flex-col items-center text-center">
            <VillageArt :moo="5" :variant="3" class="h-auto w-full max-w-[250px]" />
            <span
              class="mt-4 inline-flex items-center gap-2 rounded-full border border-[#D3E4D6] bg-white/70 px-3 py-1.5 text-[11.5px] font-semibold text-[#086449]"
            >
              <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              แผนชุมชนเพื่อคนในท้องถิ่น
            </span>
          </div>
        </div>

        <div>
          <p class="flex items-center gap-2 text-[12px] font-semibold tracking-[0.08em] text-[#086449]">
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5M12 8h.01" />
            </svg>
            เกี่ยวกับแผนชุมชน
          </p>
          <h2
            id="about-heading"
            class="mt-2 text-[24px] font-bold leading-snug text-[#163a33] sm:text-[30px]"
          >
            เสียงของชุมชน สู่แผนพัฒนาท้องถิ่น
          </h2>
          <div class="mt-4 space-y-4 text-[15px] leading-[1.85] text-[#354f47] sm:text-[17px]">
            <p class="font-medium">
              แผนชุมชนรวบรวมสิ่งที่คนในหมู่บ้านอยากให้พัฒนา และจัดลำดับความสำคัญเพื่อเสนอให้เทศบาลพิจารณา
            </p>
            <p class="text-[#4f685f]">
              เว็บไซต์นี้แสดงข้อเสนอของชุมชนที่อยู่ในแผนพัฒนาท้องถิ่น
              เพื่อติดตามความคืบหน้าและงบประมาณของแต่ละโครงการ
              เลือกหมู่บ้านเพื่อดูรายการโครงการ แล้วเลือกชื่อโครงการเพื่อดูรายละเอียด
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- ผลงานในชุมชน (สุ่มจากโครงการที่เสร็จสิ้น) -->
    <section
      class="w-full bg-[#F8FAF9]"
      aria-labelledby="work-heading"
    >
      <div class="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <div class="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p class="text-[12px] font-semibold tracking-[0.08em] text-[#086449]">
              ผลงานในชุมชน
            </p>
            <h2
              id="work-heading"
              class="mt-1.5 text-[22px] font-bold leading-snug text-[#163a33] sm:text-[28px]"
            >
              ผลงานในชุมชน
            </h2>
            <p class="mt-1.5 text-[13px] leading-6 text-[#505F76] sm:text-[14px]">
              ตัวอย่างโครงการที่ดำเนินการเสร็จสิ้นแล้ว
            </p>
          </div>
          <RouterLink
            :to="{ name: 'public-statistics' }"
            class="inline-flex items-center gap-1.5 rounded-full text-[13px] font-semibold text-[#1D5C48] transition hover:text-[#174C3B] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
          >
            ดูกราฟสถิติทั้งหมด
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 12h14m-6-6 6 6-6 6" />
            </svg>
          </RouterLink>
        </div>

        <div
          v-if="worksError"
          class="rounded-[18px] border border-red-200 bg-red-50 px-4 py-6 text-center text-[14px] text-red-700"
          role="alert"
        >
          <p>{{ worksError }}</p>
          <button
            type="button"
            class="mt-2 rounded border border-red-300 px-3 py-1 text-[12px] font-medium text-red-700 hover:bg-red-100"
            @click="loadData"
          >
            ลองใหม่
          </button>
        </div>

        <div
          v-else-if="worksLoading"
          class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          aria-hidden="true"
        >
          <div
            v-for="n in 3"
            :key="n"
            class="h-[320px] animate-pulse rounded-[22px] border border-[#DCE5E1] bg-white"
          />
        </div>

        <p
          v-else-if="works.length === 0"
          class="rounded-[18px] border border-[#DCE5E1] bg-white px-4 py-8 text-center text-[14px] text-[#505F76]"
        >
          ยังไม่มีผลงานที่ดำเนินการเสร็จสิ้น
        </p>

        <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <RouterLink
            v-for="work in works"
            :key="work.id"
            :to="{ name: 'public-project-detail', params: { projectId: work.id } }"
            class="group min-w-0 overflow-hidden rounded-[22px] border border-[#DCE5E1] bg-white shadow-[0_3px_8px_#153c2c06,0_1px_2px_#153c2c08] transition duration-200 hover:-translate-y-1 hover:border-[#86B79C] hover:shadow-[0_12px_26px_#184e3614] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D5C48]/30"
          >
            <div class="relative aspect-[16/10] w-full overflow-hidden bg-[#EAF2EE]">
              <img
                v-if="work.imageUrl"
                :src="work.imageUrl"
                :alt="`ภาพโครงการ ${work.name}`"
                class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                loading="lazy"
                @error="work.imageUrl = ''"
              />
              <div v-else class="flex h-full w-full items-center justify-center">
                <VillageArt :moo="work.mooNo || 1" :variant="work.mooNo || 1" class="h-full w-auto" />
              </div>
              <span
                class="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[#166534] shadow-[0_1px_3px_#153c2c1a]"
              >
                <span class="h-1.5 w-1.5 rounded-full bg-[#2E9E5B]" aria-hidden="true" />
                ดำเนินการเสร็จสิ้น
              </span>
            </div>

            <div class="flex items-start justify-between gap-3 p-5">
              <div class="min-w-0">
                <h3
                  class="text-[17px] font-semibold leading-snug text-[#181C1B] group-hover:text-[#1D5C48]"
                >
                  {{ work.name }}
                </h3>
                <p class="mt-2 flex items-center gap-1.5 text-[12.5px] leading-snug text-[#505F76]">
                  <svg viewBox="0 0 24 24" class="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11Z" />
                    <circle cx="12" cy="10" r="2.5" />
                  </svg>
                  {{ work.villageName }}
                </p>
              </div>
              <span
                class="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#EAF2EE] text-[#1D5C48] transition group-hover:bg-[#1D5C48] group-hover:text-white"
                aria-hidden="true"
              >
                <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 12h15m-6-6 6 6-6 6" />
                </svg>
              </span>
            </div>
          </RouterLink>
        </div>
      </div>
    </section>

    <!-- Footer -->
    <footer class="w-full border-t border-[#DCE5E1] bg-white">
      <div
        class="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-center text-[12px] text-[#505F76] sm:flex-row sm:px-6 sm:text-left lg:px-8"
      >
        <p class="font-medium text-[#354f47]">แผนชุมชนเทศบาลตำบลเชียงม่วน</p>
        <nav class="flex flex-wrap items-center justify-center gap-x-5 gap-y-1" aria-label="ลิงก์ส่วนท้าย">
          <RouterLink
            :to="{ path: '/', hash: '#villages' }"
            class="transition hover:text-[#1D5C48] hover:underline"
          >
            เลือกหมู่บ้าน
          </RouterLink>
          <RouterLink
            :to="{ path: '/', hash: '#about' }"
            class="transition hover:text-[#1D5C48] hover:underline"
          >
            เกี่ยวกับแผนชุมชน
          </RouterLink>
          <RouterLink
            :to="{ name: 'public-statistics' }"
            class="transition hover:text-[#1D5C48] hover:underline"
          >
            ดูกราฟสถิติ
          </RouterLink>
        </nav>
      </div>
    </footer>
  </div>
</template>

<style scoped>
.public-hero {
  background:
    radial-gradient(circle at 82% 18%, rgba(255, 205, 101, 0.24), transparent 30%),
    linear-gradient(110deg, #edf6eb 5%, #f5f8e9 47%, #e4f3ef);
}

.public-panorama {
  position: absolute;
  right: 0;
  bottom: 0;
  z-index: 0;
  width: min(52%, 850px);
  height: auto;
  max-height: 100%;
  pointer-events: none;
}

@media (max-width: 700px) {
  .public-panorama {
    width: 48%;
  }

  .public-hero-copy p {
    max-width: 72%;
  }
}

@media (max-width: 640px) {
  .public-hero-inner {
    padding-bottom: 84px;
  }

  .public-hero-copy p {
    max-width: 100%;
  }

  .public-panorama {
    width: 280px;
    max-width: 76%;
    max-height: 86px;
  }

  .public-hero-sub {
    display: inline;
  }
}
</style>
