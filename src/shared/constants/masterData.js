// ข้อมูลพื้นฐาน (Dropdown) ที่ใช้ในฟอร์มโครงการ — F10
export const MASTER_KINDS = Object.freeze({
  planPeriod: {
    key: 'planPeriod',
    path: '/admin/master-data/plan-periods',
    pageTitle: 'ช่วงปีแผน',
    summaryLabel: 'ช่วงปีแผน',
    fieldLabel: 'ช่วงปีแผน (พ.ศ.)',
    placeholder: 'เช่น 2566–2570',
    emptyLabel: 'ยังไม่มีช่วงปีแผน',
  },
  village: {
    key: 'village',
    path: '/admin/villages',
    pageTitle: 'หมู่บ้าน',
    summaryLabel: 'หมู่บ้าน',
    fieldLabel: 'ชื่อหมู่บ้าน',
    placeholder: 'เช่น บ้านหลวง',
    emptyLabel: 'ยังไม่มีหมู่บ้าน',
  },
  infra: {
    key: 'infra',
    path: '/admin/master-data/infra-types',
    pageTitle: 'ประเภทโครงสร้างพื้นฐาน',
    summaryLabel: 'ประเภทโครงสร้างพื้นฐาน',
    fieldLabel: 'ชื่อประเภทโครงสร้างพื้นฐาน',
    placeholder: 'เช่น ถนน, ระบบน้ำ, ไฟฟ้าส่องสว่าง',
    emptyLabel: 'ยังไม่มีประเภทโครงสร้างพื้นฐาน',
  },
  agency: {
    key: 'agency',
    path: '/admin/master-data/agencies',
    pageTitle: 'หน่วยงานผู้รับผิดชอบ',
    summaryLabel: 'หน่วยงานผู้รับผิดชอบ',
    fieldLabel: 'ชื่อหน่วยงานผู้รับผิดชอบ',
    placeholder: 'เช่น กองช่าง',
    emptyLabel: 'ยังไม่มีหน่วยงานผู้รับผิดชอบ',
  },
  funding: {
    key: 'funding',
    path: '/admin/master-data/funding-sources',
    pageTitle: 'แหล่งเงิน',
    summaryLabel: 'แหล่งเงิน',
    fieldLabel: 'ชื่อแหล่งเงิน',
    placeholder: 'เช่น งบประมาณองค์การบริหารส่วนตำบล',
    emptyLabel: 'ยังไม่มีแหล่งเงิน',
  },
  strategy: {
    key: 'strategy',
    path: '/admin/master-data/strategies',
    pageTitle: 'ยุทธศาสตร์',
    summaryLabel: 'ยุทธศาสตร์',
    fieldLabel: 'ชื่อยุทธศาสตร์',
    placeholder: 'เช่น พัฒนาโครงสร้างพื้นฐาน',
    emptyLabel: 'ยังไม่มียุทธศาสตร์',
  },
})

// ลำดับการแสดงผลบนหน้า (ตรงกับเมนู sidebar)
// ช่วงปีแผนอยู่บนสุด เพราะเป็นค่าตั้งต้นที่กำหนดตัวเลือกปีของทุกโครงการ
export const MASTER_ORDER = Object.freeze([
  'planPeriod',
  'village',
  'infra',
  'agency',
  'funding',
  'strategy',
])

export const MASTER_SUBTITLE =
  'ตัวเลือกที่ใช้ในรายการเลือกตอนกรอกโครงการ สำหรับเจ้าหน้าที่ท้องถิ่นและผู้นำชุมชน'
