// ป้ายภาษาไทยสำหรับหน้า "ประวัติการเปลี่ยนแปลง" (audit_log)
export const AUDIT_TABLE_LABEL = Object.freeze({
  project: 'ข้อมูลโครงการ',
  project_location_budget: 'พื้นที่และงบประมาณ',
  project_plan: 'แผนการดำเนินงาน',
  project_budget_year: 'ปีงบประมาณ',
  project_agency: 'หน่วยงานผู้รับผิดชอบ',
  project_attachment: 'ไฟล์แนบ',
  project_note: 'หมายเหตุ',
})

export const AUDIT_FIELD_LABEL = Object.freeze({
  // project
  project_code: 'รหัสโครงการ',
  project_name: 'ชื่อโครงการ',
  infra_type_id: 'ประเภทโครงสร้างพื้นฐาน',
  village_id: 'หมู่บ้าน',
  objective: 'วัตถุประสงค์',
  structure_status: 'สถานะโครงสร้าง',
  progress_status: 'สถานะโครงการ',
  plan_year: 'ปีเริ่มต้นของแผน',
  plan_end_year: 'ปีสิ้นสุดของแผน',
  strategy_id: 'ยุทธศาสตร์',
  cancel_reason: 'เหตุผลการยกเลิก',
  is_deleted: 'สถานะการลบ',

  // project_location_budget
  latitude: 'ละติจูด',
  longitude: 'ลองจิจูด',
  location_text: 'ที่ตั้งโครงการ',
  budget_amount: 'งบประมาณรวม',
  fiscal_year: 'ปีงบประมาณ',
  funding_source_id: 'แหล่งเงิน',

  // project_budget_year
  amount: 'จำนวนเงิน',

  // project_plan
  planned_start: 'วันที่คาดว่าจะเริ่ม',
  planned_end: 'วันที่คาดว่าจะสิ้นสุด',
  actual_start: 'วันที่เริ่มจริง',
  actual_end: 'วันที่สิ้นสุดจริง',

  // project_agency
  agency_role: 'บทบาทหน่วยงาน',

  // project_attachment
  doc_type_id: 'ประเภทเอกสาร',
  file_name: 'ชื่อไฟล์',
  file_path: 'ที่เก็บไฟล์',

  // project_note
  note_type: 'ประเภทหมายเหตุ',
  content: 'เนื้อหา',
})

export const AUDIT_NOTE_TYPE_LABEL = Object.freeze({
  UPDATE: 'ความคืบหน้า',
  PROBLEM: 'ปัญหา',
  SOLUTION: 'แนวทางแก้ไข',
})
