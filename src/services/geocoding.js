// แปลงพิกัดเป็นข้อความที่อยู่ภาษาไทยด้วย Photon (OpenStreetMap)
// ฟรี ไม่ต้อง API key และเปิด CORS ให้เรียกจากเบราว์เซอร์ได้

const PHOTON_REVERSE_URL = 'https://photon.komoot.io/reverse'
// ค้นหาสถานที่ใช้ Nominatim (OpenStreetMap) เพราะตอบเร็วกว่าและรองรับภาษาไทย
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search'
const REQUEST_TIMEOUT_MS = 6000
const SEARCH_TIMEOUT_MS = 8000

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

// ค้นหาสถานที่ด้วย Nominatim (OpenStreetMap) — ใช้ในช่องค้นหาบนแผนที่
// คืนรายการ [{ id, name, address, latitude, longitude }]; โยน error เมื่อเรียกเครือข่ายไม่สำเร็จ
export async function searchPlaces(query, options = {}) {
  const keyword = String(query ?? '').trim()
  if (keyword.length < 2) return []

  const limit = Number(options.limit) > 0 ? Math.min(Number(options.limit), 10) : 6
  const lat = Number(options.latitude)
  const lng = Number(options.longitude)

  const params = new URLSearchParams({
    q: keyword,
    format: 'jsonv2',
    addressdetails: '1',
    limit: String(limit),
    'accept-language': 'th',
  })
  // เอนเอียงผลลัพธ์ไปใกล้พิกัดปัจจุบันของแผนที่ (ไม่จำกัดพื้นที่)
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    const box = [lng - 0.75, lat + 0.75, lng + 0.75, lat - 0.75]
    params.set('viewbox', box.join(','))
    params.set('bounded', '0')
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SEARCH_TIMEOUT_MS)

  try {
    const response = await fetch(`${NOMINATIM_SEARCH_URL}?${params.toString()}`, {
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`ค้นหาสถานที่ไม่สำเร็จ (${response.status})`)

    const data = await response.json()
    const items = Array.isArray(data) ? data : []
    const seen = new Set()
    const results = []

    for (const item of items) {
      const latitude = Number(item?.lat)
      const longitude = Number(item?.lon)
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue
      if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) continue

      const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`
      if (seen.has(key)) continue
      seen.add(key)

      const displayName = String(item?.display_name ?? '').trim()
      const rawName = String(item?.name ?? '').trim()
      const fallbackName = displayName.split(',')[0]?.trim() ?? ''
      const name = rawName || fallbackName || 'ไม่ระบุชื่อ'
      const address = displayName && displayName !== name ? displayName : ''

      results.push({ id: key, name, address, latitude, longitude })
    }

    return results
  } finally {
    clearTimeout(timer)
  }
}
