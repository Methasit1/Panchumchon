// แปลงพิกัดเป็นข้อความที่อยู่ภาษาไทยด้วย Photon (OpenStreetMap)
// ฟรี ไม่ต้อง API key และเปิด CORS ให้เรียกจากเบราว์เซอร์ได้

const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse'
const REQUEST_TIMEOUT_MS = 6000

function formatThaiAddress(properties) {
  const candidates = [
    properties.name,
    properties.street,
    properties.district,
    properties.county,
    properties.state,
    properties.postcode,
  ]

  const parts = []
  for (const raw of candidates) {
    const value = String(raw ?? '').trim()
    if (!value) continue
    // กันข้อความซ้ำ เช่น name กับ street เป็นชื่อถนนเดียวกัน
    const duplicated = parts.some(
      (part) => part === value || part.includes(value) || value.includes(part),
    )
    if (duplicated) continue
    parts.push(value)
  }
  return parts.join(' ')
}

// คืนข้อความที่อยู่ หรือ '' เมื่อไม่พบ/เรียกไม่สำเร็จ
export async function reverseGeocode(latitude, longitude) {
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return ''

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(`${PHOTON_REVERSE_URL}?lat=${lat}&lon=${lng}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return ''

    const data = await response.json()
    const feature = Array.isArray(data?.features) ? data.features[0] : null
    if (!feature) return ''
    return formatThaiAddress(feature.properties ?? {})
  } catch (err) {
    return ''
  } finally {
    clearTimeout(timer)
  }
}
