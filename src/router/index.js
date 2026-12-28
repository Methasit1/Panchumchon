import { createRouter, createWebHistory } from 'vue-router'
import { refreshAuth } from '@/store/auth'
import RoutePlaceholder from '@/shared/views/RoutePlaceholder.vue'
import LoginView from '@/Admin/views/LoginView.vue'
import ResetPasswordView from '@/Admin/views/ResetPasswordView.vue'
import LandingView from '@/Public/views/LandingView.vue'
import VillageProjectsView from '@/Public/views/VillageProjectsView.vue'
import PublicStatisticsView from '@/Public/views/PublicStatisticsView.vue'
// หน้าสาธารณะที่ซ่อนไว้ชั่วคราว (ยังเก็บไฟล์ไว้ ไม่ได้ผูกเข้า router):
// VillageSelectView.vue, AllProjectsView.vue
import ProjectDetailView from '@/Public/views/ProjectDetailView.vue'
import NotFoundView from '@/shared/views/NotFoundView.vue'
import AdminLayout from '@/Admin/layouts/AdminLayout.vue'
import DashboardView from '@/Admin/views/DashboardView.vue'
import ManageProjectsView from '@/Admin/views/ManageProjectsView.vue'
import ManageVillagesView from '@/Admin/views/ManageVillagesView.vue'
import MasterDataView from '@/Admin/views/MasterDataView.vue'
import ProjectFormView from '@/Admin/views/ProjectFormView.vue'
import StatisticsView from '@/Admin/views/StatisticsView.vue'

// เส้นทางจัดตามหน้าจอในข้อ 12 ของ Proposal
// ฝั่ง admin ใช้ AdminLayout เป็นแม่ เพื่อให้ sidebar/header ใช้ร่วมทุกหน้า
const routes = [
  // หน้าแรกของเว็บไซต์ (ฝั่งประชาชน ดูอย่างเดียว ไม่ต้อง Login)
  {
    path: '/',
    name: 'public-home',
    component: LandingView,
    meta: {
      area: 'public',
      title: 'หน้าแรก',
      feature: 'F08 · หน้าแรกแผนชุมชน',
      description: 'หน้าแรกของเว็บไซต์: แนะนำแผนชุมชน เลือกหมู่บ้าน แผนที่หมู่บ้าน และผลงานในชุมชน',
      bareLayout: true,
    },
  },

  // เส้นทางเดิมที่ซ่อนไว้ชั่วคราว: redirect กลับหน้าแรก (ไฟล์หน้าจอยังเก็บไว้ครบ)
  { path: '/public/villages', name: 'public-villages', redirect: '/' },
  { path: '/public/projects', name: 'public-all-projects', redirect: '/' },

  // สถิติและภาพรวมฝั่งประชาชน — เปิดใช้อีกครั้งสำหรับเมนู “ดูกราฟ” และหน้าแรก
  {
    path: '/public/statistics',
    name: 'public-statistics',
    component: PublicStatisticsView,
    meta: {
      area: 'public',
      title: 'สถิติและภาพรวม',
      feature: 'สถิติและภาพรวมฝั่งประชาชน',
      description: 'สรุปจำนวนโครงการ งบประมาณ และความคืบหน้าของทุกหมู่บ้าน',
      bareLayout: true,
    },
  },

  // ฝั่งประชาชน (ข้อ 3): ดูอย่างเดียว ไม่ต้อง Login
  {
    path: '/public/villages/:villageId/projects',
    name: 'public-projects',
    component: VillageProjectsView,
    props: true,
    meta: {
      area: 'public',
      title: 'ติดตามโครงการหมู่บ้าน',
      feature: 'F08 · รายการโครงการ',
      description: 'การ์ดสรุป: ชื่อโครงการ + ปัญหา/ความต้องการ + แถบสถานะปัจจุบัน',
      notes: ['สีแถบสถานะต้องตรงกับสถานะจริง', 'ช่องที่ยังไม่กรอกต้องไม่แสดง (F08)'],
      bareLayout: true,
    },
  },
  {
    path: '/public/projects/:projectId',
    name: 'public-project-detail',
    component: ProjectDetailView,
    props: true,
    meta: {
      area: 'public',
      title: 'รายละเอียดโครงการ',
      feature: 'F08 · หน้ารายละเอียดโครงการ',
      description: 'แสดงรายละเอียดและความคืบหน้าของโครงการที่เลือก',
      notes: [
        'ประชาชนเห็นเฉพาะข้อมูลที่เปิดเผย',
        'ต้องไม่เห็นปุ่มหรือฟอร์มสำหรับแก้ไขข้อมูล (F08)',
      ],
      bareLayout: true,
    },
  },

  // ฝั่งเจ้าหน้าที่ (ข้อ 3, F02): ต้อง Login และต้องมี role ADMIN
  {
    path: '/admin/login',
    name: 'admin-login',
    component: LoginView,
    meta: {
      area: 'admin',
      title: 'เข้าสู่ระบบเจ้าหน้าที่',
      feature: 'F02 · หน้าเข้าสู่ระบบ',
      description: 'หน้า Login จะถูกสร้างตอนเริ่มทำเว็บฝั่ง Admin',
      notes: ['ระบบรองรับบัญชีผู้ดูแลเพียงบัญชีเดียว (ข้อ 14)'],
      bareLayout: true,
    },
  },

  // ตั้งรหัสผ่านใหม่จากลิงก์ในอีเมล (ไม่ต้อง Login ก่อน)
  {
    path: '/reset-password',
    name: 'reset-password',
    component: ResetPasswordView,
    meta: {
      area: 'admin',
      title: 'ตั้งรหัสผ่านใหม่',
      feature: 'F02 · รีเซ็ตรหัสผ่าน',
      bareLayout: true,
    },
  },

  // ทุกหน้าใต้ /admin ใช้ layout ร่วม (sidebar + header)
  {
    path: '/admin',
    component: AdminLayout,
    meta: { area: 'admin' },
    children: [
      { path: '', redirect: '/admin/dashboard' },
      {
        path: 'dashboard',
        name: 'admin-dashboard',
        component: DashboardView,
        meta: {
          title: 'แดชบอร์ดภาพรวม',
          feature: 'ภาพรวมโครงการและงบประมาณรายหมู่บ้าน',
          description: 'สรุปจำนวนโครงการ งบประมาณ และความคืบหน้าของปีงบประมาณที่เลือก',
        },
      },
      {
        path: 'statistics',
        name: 'admin-statistics',
        component: StatisticsView,
        meta: {
          title: 'สถิติและภาพรวม',
          feature: 'Executive Statistics',
          description: 'สถิติและภาพรวมโครงการแผนชุมชนสำหรับผู้บริหาร',
        },
      },
      {
        path: 'projects',
        name: 'admin-projects',
        component: ManageProjectsView,
        meta: {
          title: 'จัดการโครงการ',
          feature: 'F06 · หน้าจัดการโครงการ',
          description: 'บริหารจัดการสถานะ ความคืบหน้า และควบคุมโครงการโครงสร้างพื้นฐานทุกหมู่บ้าน',
        },
      },
      {
        path: 'projects/create',
        name: 'admin-project-create',
        redirect: (to) => ({ name: 'admin-projects', query: { ...to.query, create: '1' } }),
      },
      {
        path: 'projects/new',
        name: 'admin-project-create',
        component: ProjectFormView,
        meta: {
          title: 'สร้างโครงการใหม่ (แท็บ 1–3)',
          feature: 'F04 · F05 · สร้างการ์ดโครงการ',
          description: 'กรอกข้อมูลโครงการทั้งหมดในฟอร์ม 3 แท็บ',
        },
      },
      {
        path: 'projects/:projectId',
        name: 'admin-project-form',
        component: ProjectFormView,
        meta: {
          title: 'เริ่มดำเนินการ / แก้ไขโครงการ (แท็บ 1–3)',
          feature: 'F04 · F05 · พื้นที่ งบประมาณ และแผนการดำเนินงาน',
          description: 'กรอกพื้นที่และงบประมาณ พร้อมแผนการดำเนินงานและเอกสารประกอบ',
          notes: ['ต้องตรวจเงื่อนไขให้ครบก่อนเปลี่ยนสถานะ', 'หมายเหตุเพิ่มได้อย่างเดียว'],
        },
      },
      {
        path: 'villages',
        name: 'admin-villages',
        component: ManageVillagesView,
        meta: {
          title: 'หมู่บ้าน',
          feature: 'F01 · จัดการหมู่บ้าน',
          description: 'จัดการรายชื่อหมู่บ้านและสถานะการดำเนินงานโครงการ',
        },
      },
      {
        path: 'villages/create',
        name: 'admin-village-create',
        redirect: (to) => ({ name: 'admin-villages', query: { ...to.query, create: '1' } }),
      },
      {
        path: 'master-data',
        name: 'admin-master-data',
        redirect: '/admin/master-data/infra-types',
      },
      {
        path: 'master-data/plan-periods',
        name: 'admin-master-plan-periods',
        component: MasterDataView,
        meta: {
          masterKind: 'planPeriod',
          title: 'ช่วงปีแผน',
          feature: 'F10 · ข้อมูลพื้นฐาน',
          description: 'กำหนดช่วงปีแผนที่ใช้เป็นตัวเลือกในฟอร์มสร้างโครงการ',
        },
      },
      {
        path: 'master-data/infra-types',
        name: 'admin-master-infra-types',
        component: MasterDataView,
        meta: {
          masterKind: 'infra',
          title: 'ประเภทโครงสร้างพื้นฐาน',
          feature: 'F10 · ข้อมูลพื้นฐาน',
          description: 'ตัวเลือกประเภทงานที่ใช้ตอนกรอกโครงการ',
        },
      },
      {
        path: 'master-data/agencies',
        name: 'admin-master-agencies',
        component: MasterDataView,
        meta: {
          masterKind: 'agency',
          title: 'หน่วยงานผู้รับผิดชอบ',
          feature: 'F10 · ข้อมูลพื้นฐาน',
          description: 'ตัวเลือกหน่วยงานที่ใช้ตอนกรอกโครงการ',
        },
      },
      {
        path: 'master-data/funding-sources',
        name: 'admin-master-funding-sources',
        component: MasterDataView,
        meta: {
          masterKind: 'funding',
          title: 'แหล่งเงิน',
          feature: 'F10 · ข้อมูลพื้นฐาน',
          description: 'ตัวเลือกแหล่งเงินที่ใช้ตอนกรอกโครงการ',
        },
      },
      {
        path: 'master-data/strategies',
        name: 'admin-master-strategies',
        component: MasterDataView,
        meta: {
          masterKind: 'strategy',
          title: 'ยุทธศาสตร์เทศบาล',
          feature: 'F10 · ข้อมูลพื้นฐาน',
          description: 'ตัวเลือกยุทธศาสตร์เทศบาลที่ใช้ตอนกรอกโครงการ',
        },
      },
      {
        path: 'master-data/create',
        name: 'admin-master-create',
        redirect: '/admin/master-data/infra-types?create=1',
      },
      {
        path: 'history',
        name: 'admin-history',
        component: RoutePlaceholder,
        meta: {
          title: 'ประวัติการเปลี่ยนแปลง',
          feature: 'F09 · ประวัติการเปลี่ยนแปลง',
          description: 'ดูประวัติการเปลี่ยนข้อมูลสำคัญ (ค่าเดิม ค่าใหม่ ผู้ทำ เวลา)',
          notes: ['แก้ไขหรือลบประวัติไม่ได้'],
        },
      },
    ],
  },

  // URL/Path ที่ไม่มีในระบบ → หน้า 404 แบบเต็มจอ (ไม่ใช้ layout ของ admin/public)
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: NotFoundView,
    meta: {
      title: 'ไม่พบหน้า',
      standaloneLayout: true,
    },
  },
]

function sameRouteParams(a = {}, b = {}) {
  const keysA = Object.keys(a).sort()
  const keysB = Object.keys(b).sort()
  if (keysA.length !== keysB.length) return false
  return keysA.every((key, index) => key === keysB[index] && String(a[key]) === String(b[key]))
}

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) {
      return { el: to.hash, top: 88, behavior: 'smooth' }
    }
    // เปลี่ยนแค่ query (ตัวกรอง/ค้นหา/แบ่งหน้า) บนหน้าเดิม — คงตำแหน่ง scroll เดิม
    if (
      from.name &&
      to.name &&
      to.name === from.name &&
      sameRouteParams(to.params, from.params)
    ) {
      return false
    }
    return { top: 0 }
  },
})

// F02: ผู้ที่ไม่ได้ Login หรือไม่มีสิทธิ์ ADMIN เข้าถึงหน้าจัดการข้อมูลไม่ได้
router.beforeEach(async (to) => {
  const isAdminArea = to.matched.some((record) => record.meta.area === 'admin')
  if (!isAdminArea || to.name === 'admin-login' || to.name === 'reset-password') return true

  const allowed = await refreshAuth()
  if (!allowed) {
    return { name: 'admin-login', query: { redirect: to.fullPath } }
  }
  return true
})

export default router
