<script setup>
import { computed } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { PROJECT_STATUS } from '@/shared/constants/status'
import { formatNumber } from '@/shared/utils/format'
import PaginationBar from '@/Admin/components/PaginationBar.vue'
import StatusBadge from '@/Admin/components/StatusBadge.vue'

const props = defineProps({
  projects: { type: Array, default: () => [] },
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 10 },
  emptyText: { type: String, default: 'ไม่พบโครงการตามเงื่อนไขที่เลือก' },
})

const emit = defineEmits(['update:page'])

const router = useRouter()

const lastPage = computed(() => Math.max(1, Math.ceil(props.projects.length / props.pageSize)))
const safePage = computed(() => Math.min(Math.max(1, props.page), lastPage.value))

const rows = computed(() => {
  const start = (safePage.value - 1) * props.pageSize
  return props.projects.slice(start, start + props.pageSize)
})

function detailRoute(project) {
  return { name: 'public-project-detail', params: { projectId: project.id } }
}

function openProject(project) {
  router.push(detailRoute(project))
}

function budgetText(project) {
  const amount = Number(project?.budgetAmount)
  return Number.isFinite(amount) && amount > 0 ? formatNumber(amount) : '-'
}
</script>

<template>
  <div>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[760px] border-collapse text-left">
        <thead class="bg-[#F1F4F2] text-[13px] font-medium text-[#505F76]">
          <tr>
            <th scope="col" class="w-[70px] px-4 py-[10px] font-medium">ลำดับ</th>
            <th scope="col" class="px-4 py-[10px] font-medium">ชื่อโครงการ / ปัญหา/ความต้องการ</th>
            <th scope="col" class="w-[140px] px-4 py-[10px] text-right font-medium">
              ปีที่เสนอแผน (พ.ศ.)
            </th>
            <th scope="col" class="w-[150px] px-4 py-[10px] text-right font-medium">
              งบประมาณ (บาท)
            </th>
            <th scope="col" class="w-[160px] px-4 py-[10px] font-medium">สถานะโครงการ</th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="project in rows"
            :key="project.id"
            tabindex="0"
            role="link"
            :aria-label="`ดูรายละเอียดโครงการ ${project.name}`"
            class="cursor-pointer border-t border-[#E3E8E5] align-top transition hover:bg-[#F8FAFC] focus:bg-[#F8FAFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1D5C48]/30"
            @click="openProject(project)"
            @keydown.enter.self.prevent="openProject(project)"
            @keydown.space.self.prevent="openProject(project)"
          >
            <td class="px-4 py-[14px] text-[13px] tabular-nums text-[#181C1B]">
              {{ project.ranking == null ? '-' : project.ranking }}
            </td>

            <td class="px-4 py-[14px]">
              <RouterLink
                :to="detailRoute(project)"
                class="text-[15px] font-semibold leading-[19px] text-[#181C1B] hover:text-[#1D5C48] focus:outline-none focus-visible:underline"
                @click.stop
              >
                {{ project.name }}
              </RouterLink>
              <p
                v-if="project.objective"
                class="mt-[3px] line-clamp-2 max-w-[460px] text-[13px] leading-[18px] text-[#505F76]"
              >
                {{ project.objective }}
              </p>
            </td>

            <td class="px-4 py-[14px] text-right text-[13px] tabular-nums text-[#181C1B]">
              {{ project.proposedYear ?? '-' }}
            </td>

            <td
              class="px-4 py-[14px] text-right text-[15px] font-semibold leading-[18px]"
              :class="project.status === PROJECT_STATUS.CANCELLED ? 'text-[#9AA5A0]' : 'text-[#181C1B]'"
            >
              <span
                :class="
                  project.status === PROJECT_STATUS.CANCELLED && Number(project.budgetAmount) > 0
                    ? 'line-through'
                    : ''
                "
              >
                {{ budgetText(project) }}
              </span>
            </td>

            <td class="px-4 py-[14px]">
              <StatusBadge :status="project.status" />
            </td>
          </tr>

          <tr v-if="rows.length === 0">
            <td colspan="5" class="border-t border-[#E3E8E5] px-4 py-12 text-center">
              <p class="text-[14px] text-[#505F76]">{{ emptyText }}</p>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <PaginationBar
      v-if="projects.length > 0"
      :total="projects.length"
      :page="safePage"
      :page-size="pageSize"
      @update:page="emit('update:page', $event)"
    />
  </div>
</template>
