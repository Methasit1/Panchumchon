// แสดงวันที่แบบไทย + พ.ศ. เช่น "18 พฤษภาคม 2567"
const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
]

// รับค่า date (YYYY-MM-DD) หรือ timestamptz แล้วไม่ให้ timezone เลื่อนวัน
export function formatThaiDate(value) {
  if (!value) return ''

  const datePart = String(value).split('T')[0]
  const [year, month, day] = datePart.split('-').map(Number)
  if (!year || !month || !day || !THAI_MONTHS[month - 1]) return ''

  return `${day} ${THAI_MONTHS[month - 1]} ${year + 543}`
}

const BANGKOK_TIME_ZONE = 'Asia/Bangkok'

// แสดงวันเวลาแบบไทย + พ.ศ. ตามเวลาไทย เช่น "3 ธันวาคม 2569 18:34"
export function formatThaiDateTime(value) {
  if (!value) return ''

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BANGKOK_TIME_ZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const pick = (type) => parts.find((part) => part.type === type)?.value ?? ''
  const day = Number(pick('day'))
  const month = Number(pick('month'))
  const year = Number(pick('year'))
  const hour = pick('hour')
  const minute = pick('minute')

  if (!day || !month || !year || !THAI_MONTHS[month - 1] || !hour || !minute) return ''

  return `${day} ${THAI_MONTHS[month - 1]} ${year + 543} ${hour}:${minute}`
}
