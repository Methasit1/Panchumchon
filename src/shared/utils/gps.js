// แปลงข้อความ (พิกัด หรือลิงก์ Google Maps) เป็น { latitude, longitude }
// ไม่เรียกบริการภายนอก — ทำงานได้แม้ออฟไลน์

// ลิงก์ย่อของ Google Maps เปิดอ่านจากเบราว์เซอร์ไม่ได้ (ติด CORS)
const SHORT_LINK_PATTERNS = [/maps\.app\.goo\.gl/i, /goo\.gl\/maps/i, /g\.co\/kgs/i]

export function isShortMapLink(value) {
  const text = String(value ?? '').trim()
  if (!text) return false
  return SHORT_LINK_PATTERNS.some((pattern) => pattern.test(text))
}

function toCoordinates(latText, lngText) {
  const latitude = Number(latText)
  const longitude = Number(lngText)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  if (latitude < -90 || latitude > 90) return null
  if (longitude < -180 || longitude > 180) return null
  return { latitude, longitude }
}

// รูปแบบที่รองรับ: @lat,lng / ?q=lat,lng / !3d..!4d.. / ll= / center= / "lat, lng"
const COORDINATE_PATTERNS = [
  /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
  /[?&](?:q|query|ll|center|destination|daddr)=(?:loc:)?(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i,
  /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  /(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/,
]

export function parseGpsInput(value) {
  const text = String(value ?? '').trim()
  if (!text) return { latitude: null, longitude: null }

  for (const pattern of COORDINATE_PATTERNS) {
    const match = text.match(pattern)
    if (!match) continue
    const coords = toCoordinates(match[1], match[2])
    if (coords) return coords
  }

  return { latitude: null, longitude: null }
}

function safeDecode(text) {
  try {
    return decodeURIComponent(String(text ?? '').replace(/\+/g, ' '))
  } catch (e) {
    return String(text ?? '').replace(/\+/g, ' ')
  }
}

function isCoordinateText(text) {
  return /^-?\d+(?:\.\d+)?\s*[, ]\s*-?\d+(?:\.\d+)?$/.test(text.trim())
}

// ดึงชื่อสถานที่จากลิงก์ Google Maps (ถ้าลิงก์มีชื่ออยู่)
export function extractPlaceName(value) {
  const text = String(value ?? '').trim()
  if (!text || isShortMapLink(text)) return ''

  const placeMatch =
    text.match(/\/maps\/place\/([^/@?]+)/i) || text.match(/\/place\/([^/@?]+)/i)
  if (placeMatch) {
    const name = safeDecode(placeMatch[1]).trim()
    if (name && !isCoordinateText(name)) return name
  }

  const searchMatch =
    text.match(/\/maps\/search\/([^/@?]+)/i) || text.match(/\/search\/([^/@?]+)/i)
  if (searchMatch) {
    const name = safeDecode(searchMatch[1]).trim()
    if (name && !isCoordinateText(name)) return name
  }

  const queryMatch = text.match(/[?&](?:q|query)=([^&]+)/i)
  if (queryMatch) {
    const name = safeDecode(queryMatch[1]).replace(/^loc:/i, '').trim()
    if (name && !isCoordinateText(name)) return name
  }

  return ''
}

// ผลลัพธ์เดียวที่ฟอร์มใช้: พิกัด + ชื่อสถานที่ (ถ้ามี) + ธงลิงก์ย่อ
export function parseMapInput(value) {
  const text = String(value ?? '').trim()
  return {
    ...parseGpsInput(text),
    placeName: extractPlaceName(text),
    isShort: isShortMapLink(text),
  }
}
