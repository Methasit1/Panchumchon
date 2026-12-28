<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { MAP_DEFAULT_CENTER } from '@/shared/constants/villageLocations'

const props = defineProps({
  // [{ id, latitude, longitude, label? }]
  markers: { type: Array, default: () => [] },
  // true = ซูมให้เห็นทุกหมุด, false = โฟกัสหมุดแรก (หรือ center ถ้ากำหนดเอง)
  fit: { type: Boolean, default: true },
  center: { type: Array, default: null },
  zoom: { type: Number, default: 13 },
  // true = เลื่อน/ซูมแผนที่ได้ (หมุดยังคงกดไม่ได้เหมือนเดิม)
  interactive: { type: Boolean, default: false },
  heightClass: { type: String, default: 'h-[320px] sm:h-[420px]' },
  label: { type: String, default: 'แผนที่แสดงที่ตั้งหมู่บ้าน' },
  emptyText: { type: String, default: 'ยังไม่มีข้อมูลพิกัดที่ตั้ง' },
})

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
})

const container = ref(null)

let map = null
let markerLayer = null
let resizeObserver = null
let streetLayer = null

function toCoordinate(value) {
  if (value == null || value === '') return NaN
  return Number(value)
}

const validMarkers = computed(() =>
  (props.markers || [])
    .map((marker) => ({
      ...marker,
      latitude: toCoordinate(marker?.latitude),
      longitude: toCoordinate(marker?.longitude),
    }))
    .filter(
      (marker) =>
        Number.isFinite(marker.latitude) &&
        Number.isFinite(marker.longitude) &&
        marker.latitude >= -90 &&
        marker.latitude <= 90 &&
        marker.longitude >= -180 &&
        marker.longitude <= 180 &&
        !(marker.latitude === 0 && marker.longitude === 0),
    ),
)

const markerSignature = computed(() =>
  validMarkers.value
    .map((marker) => `${marker.id ?? ''}:${marker.latitude}:${marker.longitude}`)
    .join('|'),
)

function initialCenter() {
  if (Array.isArray(props.center) && props.center.length === 2) return props.center
  const first = validMarkers.value[0]
  if (!first) return [...MAP_DEFAULT_CENTER]
  return [first.latitude, first.longitude]
}

function resetView() {
  if (!map) return
  const points = validMarkers.value
  if (!points.length) {
    map.setView(initialCenter(), props.zoom, { animate: false })
    return
  }

  if (props.fit && points.length > 1) {
    const bounds = L.latLngBounds(points.map((point) => [point.latitude, point.longitude]))
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 14, animate: false })
    return
  }

  const target =
    Array.isArray(props.center) && props.center.length === 2
      ? props.center
      : [points[0].latitude, points[0].longitude]
  const zoom = props.fit ? Math.max(props.zoom, 14) : props.zoom
  map.setView(target, zoom, { animate: false })
}

function syncMarkers() {
  if (!map || !markerLayer) return
  markerLayer.clearLayers()
  for (const point of validMarkers.value) {
    L.marker([point.latitude, point.longitude], {
      icon: PIN_ICON,
      interactive: false,
      keyboard: false,
    }).addTo(markerLayer)
  }
  resetView()
}

onMounted(() => {
  if (!container.value) return
  const interactive = props.interactive
  map = L.map(container.value, {
    center: initialCenter(),
    zoom: props.zoom,
    zoomControl: interactive,
    attributionControl: true,
    dragging: interactive,
    touchZoom: interactive,
    scrollWheelZoom: interactive,
    doubleClickZoom: interactive,
    boxZoom: false,
    keyboard: interactive,
    inertia: interactive,
    zoomAnimation: interactive,
    fadeAnimation: interactive,
    markerZoomAnimation: interactive,
  })

  streetLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
    className: 'pc-map-street-tiles',
  })
  streetLayer.addTo(map)

  markerLayer = L.layerGroup().addTo(map)
  syncMarkers()

  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (!map) return
      map.invalidateSize()
      // แผนที่ที่เลื่อน/ซูมได้ ไม่ควรเด้งกลับกรอบเดิมทุกครั้งที่ขนาดหน้าจอเปลี่ยน
      if (!props.interactive) resetView()
    })
    resizeObserver.observe(container.value)
  }
})

watch([markerSignature, () => props.fit, () => props.zoom, () => props.center], () => {
  nextTick(() => {
    syncMarkers()
    if (map) map.invalidateSize()
  })
})

onBeforeUnmount(() => {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (map) {
    map.remove()
    map = null
  }
  markerLayer = null
  streetLayer = null
})
</script>

<template>
  <div
    class="relative z-0 overflow-hidden rounded-[16px] bg-[#F1F4F2]"
    :class="interactive ? 'pc-interactive-map' : 'pc-static-map'"
  >
    <div
      ref="container"
      :class="heightClass"
      role="img"
      :aria-label="`${label} (${validMarkers.length} หมุด)`"
      class="w-full"
    />
    <div
      v-if="!validMarkers.length"
      class="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-[13px] text-[#505F76]"
    >
      {{ emptyText }}
    </div>
  </div>
</template>
