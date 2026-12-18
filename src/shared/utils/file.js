// ตัวช่วยตรวจชนิดไฟล์จากนามสกุล/พาธ — ใช้ร่วมกันทั้งฝั่งแอดมินและประชาชน
// จำเป็นเพราะไฟล์บางชนิด (เช่น .jfif) browser/Windows อาจส่ง file.type เป็นค่าว่างหรือ application/octet-stream

const MIME_BY_EXT = {
  jfif: 'image/jpeg',
  jpe: 'image/jpeg',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
}

const IMAGE_EXT_RE = /\.(png|jpe?g|jfif|webp|gif|svg|avif|bmp)$/i
const PDF_EXT_RE = /\.pdf$/i

export function fileExtension(nameOrPath) {
  const text = String(nameOrPath ?? '').split('?')[0].split('#')[0].trim()
  const dot = text.lastIndexOf('.')
  if (dot <= 0 || dot === text.length - 1) return ''
  return text.slice(dot + 1).toLowerCase()
}

export function guessMimeType(nameOrPath, declared = '') {
  const clean = String(declared ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase()
  if (clean && clean !== 'application/octet-stream') return clean
  const ext = fileExtension(nameOrPath)
  return MIME_BY_EXT[ext] || clean || 'application/octet-stream'
}

export function isImageFile(nameOrPath) {
  return IMAGE_EXT_RE.test(String(nameOrPath ?? '').trim())
}

export function isPdfFile(nameOrPath) {
  return PDF_EXT_RE.test(String(nameOrPath ?? '').trim())
}

// ใช้เลือกวิธีแสดงตัวอย่างในหน้าเว็บ: image → <img>, pdf → <iframe>, other → ปุ่มเปิดในแท็บใหม่
export function previewKind(nameOrPath, declared = '') {
  if (isImageFile(nameOrPath)) return 'image'
  if (isPdfFile(nameOrPath)) return 'pdf'
  const mime = guessMimeType(nameOrPath, declared)
  if (mime.startsWith('image/')) return 'image'
  if (mime === 'application/pdf') return 'pdf'
  return 'other'
}
