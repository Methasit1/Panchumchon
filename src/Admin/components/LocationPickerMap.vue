<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { searchPlaces } from '@/services/geocoding'

const props = defineProps({
  latitude: { type: [Number, String], default: null },
  longitude: { type: [Number, String], default: null },
  readonly: { type: Boolean, default: false },
})

const emit = defineEmits(['pick'])

// จุดเริ่มต้นเมื่อยังไม่มีพิกัด: เทศบาลเชียงม่วน อำเภอเชียงม่วน จังหวัดพะเยา
const DEFAULT_CENTER = [18.887657, 100.285766]
const MAX_ZOOM = 19

// ใช้ divIcon + SVG แทน PNG ของ Leaflet — กันปัญหา asset path เพี้ยนแล้วไอคอนหาย
const PIN_ICON = L.divIcon({
  className: 'pc-map-pin',
  html: `
    <svg xmlns="http://www.w3.org/2000/svg" width="30" height="42" viewBox="0 0 30 42" fill="none" aria-hidden="true">
      <path d="M15 39.5c0 0 11.5-11.7 11.5-22A11.5 11.5 0 1 0 3.5 17.5c0 10.3 11.5 22 11.5 22Z"
        fill="#1D5C48" stroke="#FFFFFF" stroke-width="2.2" />
      <circle cx="15" cy="17" r="4.3" fill="#FFFFFF" />
    </svg>
  `.trim(),
  iconSize: [30, 42],
  iconAnchor: [15, 40],
  popupAnchor: [0, -36],
})

const container = ref(null)
const searchWrap = ref(null)

let map = null
let marker = null
let streetLayer = null
let satelliteLayer = null
let layers = null
let skipPan = false
let searchTimer = null
let searchRequestId = 0

const activeLayer = ref('street')

const searchTerm = ref('')
const searchResults = ref([])
const searchOpen = ref(false)
const searching = ref(false)
const searchError = ref('')

const showSearch = computed(() => !props.readonly)

function currentPoint() {
  // ค่าว่างต้องถือว่า "ไม่มีพิกัด" ไม่ใช่ 0 — ไม่งั้นแผนที่จะเริ่มที่มหาสมุทรแอตแลนติก
  if (props.latitude === '' || props.latitude === null || props.latitude === undefined) return null
  if (props.longitude === '' || props.longitude === null || props.longitude === undefined) return null
  const lat = Number(props.latitude)
  const lng = Number(props.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null
  return [lat, lng]
}

function placeMarker(point) {
  if (!map) return
  if (!marker) {
    marker = L.marker(point, { icon: PIN_ICON, draggable: !props.readonly }).addTo(map)
    marker.on('dragend', () => {
      if (!marker) return
      const pos = marker.getLatLng()
      emit('pick', { latitude: pos.lat, longitude: pos.lng })
    })
  } else {
    marker.setLatLng(point)
  }
}

function onMapClick(event) {
  if (props.readonly) return
  const point = [event.latlng.lat, event.latlng.lng]
  placeMarker(point)
  emit('pick', { latitude: point[0], longitude: point[1] })
}

function setLayer(name) {
  if (!map || !layers || !layers[name] || name === activeLayer.value) return
  layers[activeLayer.value]?.remove()
  layers[name].addTo(map)
  activeLayer.value = name
}

function onSearchInput() {
  const keyword = searchTerm.value.trim()
  clearTimeout(searchTimer)
  searchError.value = ''
  searchRequestId += 1

  if (keyword.length < 2) {
    searchResults.value = []
    searchOpen.value = false
    searching.value = false
    return
  }

  searchOpen.value = true
  searching.value = true
  const requestId = searchRequestId
  searchTimer = setTimeout(() => runSearch(keyword, requestId), 700)
}

async function runSearch(keyword, requestId) {
  const center = map ? map.getCenter() : null

  let results = []
  let failed = false
  try {
    results = await searchPlaces(keyword, {
      limit: 6,
      latitude: center?.lat,
      longitude: center?.lng,
    })
  } catch (err) {
    failed = true
  }
  if (requestId !== searchRequestId) return

  searching.value = false
  searchResults.value = results
  searchError.value = failed
    ? 'ค้นหาสถานที่ไม่ได้ในขณะนี้ — ลองใหม่อีกครั้ง'
    : results.length
      ? ''
      : 'ไม่พบสถานที่ — ลองพิมพ์ชื่ออื่น'
}

function selectResult(item) {
  searchTerm.value = item.name
  searchResults.value = []
  searchOpen.value = false
  searchError.value = ''
  if (!map) return

  const point = [item.latitude, item.longitude]
  skipPan = true
  placeMarker(point)
  map.flyTo(point, 16, { duration: 0.6 })
  emit('pick', { latitude: item.latitude, longitude: item.longitude })
  setTimeout(() => {
    skipPan = false
  }, 0)
}

function selectFirstResult() {
  if (searchResults.value.length) selectResult(searchResults.value[0])
}

function clearSearch() {
  clearTimeout(searchTimer)
  searchRequestId += 1
  searchTerm.value = ''
  searchResults.value = []
  searchOpen.value = false
  searching.value = false
  searchError.value = ''
}

function closeSearch() {
  searchOpen.value = false
}

function onDocumentPointerDown(event) {
  if (!searchWrap.value) return
  if (!searchWrap.value.contains(event.target)) searchOpen.value = false
}

onMounted(() => {
  const start = currentPoint()
  map = L.map(container.value, {
    center: start ?? DEFAULT_CENTER,
    zoom: start ? 15 : 13,
    scrollWheelZoom: true,
    zoomControl: false,
  })

  streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: MAX_ZOOM,
    attribution: '&copy; OpenStreetMap contributors',
    // ใช้คลาสนี้เพื่อกลับสีแผนที่ในโหมดมืด (ดู main.css)
    className: 'pc-map-street-tiles',
  })
  satelliteLayer = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: MAX_ZOOM,
      attribution: 'Tiles &copy; Esri',
    },
  )
  layers = { street: streetLayer, satellite: satelliteLayer }
  layers[activeLayer.value].addTo(map)

  L.control.zoom({ position: 'bottomright' }).addTo(map)
  L.control.scale({ position: 'bottomleft', imperial: false }).addTo(map)

  if (start) placeMarker(start)
  // ผูก click ไว้ตลอด แล้วเช็ค readonly ใน handler — รองรับกรณีสลับโหมดอ่าน/แก้ไขภายหลัง
  map.on('click', onMapClick)

  document.addEventListener('pointerdown', onDocumentPointerDown)
})

watch(
  () => [props.latitude, props.longitude],
  () => {
    const point = currentPoint()
    if (!map) return
    if (!point) {
      if (marker) {
        map.removeLayer(marker)
        marker = null
      }
      return
    }
    placeMarker(point)
    if (!skipPan) map.panTo(point)
  },
)

watch(
  () => props.readonly,
  (value) => {
    if (value) {
      searchOpen.value = false
      clearTimeout(searchTimer)
    }
    if (!marker?.dragging) return
    if (value) marker.dragging.disable()
    else marker.dragging.enable()
  },
)

onBeforeUnmount(() => {
  clearTimeout(searchTimer)
  document.removeEventListener('pointerdown', onDocumentPointerDown)
  if (!map) return
  map.remove()
  map = null
  marker = null
  streetLayer = null
  satelliteLayer = null
  layers = null
})
</script>

<template>
  <div class="relative z-0">
    <div class="relative">
      <div
        ref="container"
        class="h-[360px] w-full overflow-hidden rounded-[10px] border border-[#BFC9C3] bg-[#F1F4F2] sm:h-[420px]"
      />

      <!-- ช่องค้นหาสถานที่ (ลอยบนแผนที่) -->
      <div
        v-if="showSearch"
        ref="searchWrap"
        class="absolute left-3 top-3 z-[1000] w-[min(320px,calc(100%-7rem))]"
      >
        <div
          class="flex items-center gap-2 rounded-[8px] border border-[#BFC9C3] bg-white px-3 py-2 shadow-sm"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0 text-[#505F76]" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2" />
            <path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
          <input
            v-model="searchTerm"
            type="text"
            maxlength="120"
            placeholder="ค้นหาสถานที่ เช่น วัดเชียงม่วน, โรงเรียน..."
            class="h-6 min-w-0 flex-1 bg-transparent text-[12px] text-[#181C1B] outline-none placeholder:text-[#707974]"
            aria-label="ค้นหาสถานที่บนแผนที่"
            @input="onSearchInput"
            @keydown.enter.prevent="selectFirstResult"
            @keydown.esc.prevent="closeSearch"
            @focus="searchOpen = searchResults.length > 0 || searching"
          />
          <span v-if="searching" class="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-[#1D5C48]/30 border-t-[#1D5C48]" aria-label="กำลังค้นหา" />
          <button
            v-else-if="searchTerm"
            type="button"
            class="shrink-0 rounded-full px-1 text-[12px] leading-none text-[#505F76] transition hover:text-[#B91C1C]"
            aria-label="ล้างคำค้น"
            @click="clearSearch"
          >
            ✕
          </button>
        </div>

        <div
          v-if="searchOpen"
          class="mt-1 max-h-[220px] overflow-y-auto rounded-[8px] border border-[#BFC9C3] bg-white shadow-lg"
        >
          <p v-if="searching && !searchResults.length" class="px-3 py-2 text-[12px] text-[#707974]">
            กำลังค้นหา…
          </p>
          <p v-else-if="searchError" class="px-3 py-2 text-[12px] text-[#707974]">
            {{ searchError }}
          </p>
          <ul v-else class="divide-y divide-[#E3E8E5]">
            <li v-for="item in searchResults" :key="item.id">
              <button
                type="button"
                class="block w-full px-3 py-2 text-left transition hover:bg-[#F1F4F2]"
                @click="selectResult(item)"
              >
                <span class="block truncate text-[12px] font-medium text-[#181C1B]">{{ item.name }}</span>
                <span v-if="item.address" class="mt-0.5 block truncate text-[11px] text-[#707974]">
                  {{ item.address }}
                </span>
              </button>
            </li>
          </ul>
        </div>
      </div>

      <!-- สลับชั้นแผนที่ -->
      <div
        class="absolute right-3 top-3 z-[1000] inline-flex overflow-hidden rounded-[8px] border border-[#BFC9C3] bg-white p-0.5 shadow-sm"
        role="group"
        aria-label="เลือกชั้นแผนที่"
      >
        <button
          type="button"
          class="rounded-[6px] px-2.5 py-1.5 text-[11px] transition"
          :class="activeLayer === 'street' ? 'bg-[#1D5C48] text-white' : 'text-[#181C1B] hover:bg-[#F1F4F2]'"
          @click="setLayer('street')"
        >
          แผนที่
        </button>
        <button
          type="button"
          class="rounded-[6px] px-2.5 py-1.5 text-[11px] transition"
          :class="activeLayer === 'satellite' ? 'bg-[#1D5C48] text-white' : 'text-[#181C1B] hover:bg-[#F1F4F2]'"
          @click="setLayer('satellite')"
        >
          ดาวเทียม
        </button>
      </div>
    </div>

    <p class="mt-1 text-[10px] leading-[15px] text-[#707974]">
      <template v-if="readonly">
        แผนที่แสดงพิกัดที่บันทึกไว้ (โหมดอ่านอย่างเดียว) — เลื่อนลูกกลิ้งเมาส์เพื่อซูม
      </template>
      <template v-else>
        ค้นหาสถานที่ หรือคลิก/ลากหมุดเพื่อเลือกตำแหน่ง • เลื่อนลูกกลิ้งเมาส์เพื่อซูม • สลับมุมขวาบนเพื่อดูภาพดาวเทียม
      </template>
    </p>
  </div>
</template>
