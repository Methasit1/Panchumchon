// พิกัดหมู่บ้านในเขตเทศบาลตำบลเชียงม่วน (จุดศูนย์กลางชุมชนโดยประมาณ)
// ที่มา: ข้อมูลหมู่บ้านจากฐานข้อมูล DOPA ผ่าน CM77 (map.cm77.com) ณ 27 ธ.ค. 2569
// คีย์เป็น "ตำบล:หมู่ที่" เพราะ (subdistrict, moo_no) ไม่ซ้ำกันในฐานข้อมูล
export const VILLAGE_LOCATIONS = Object.freeze({
  'เชียงม่วน:1': Object.freeze({ latitude: 18.8895051, longitude: 100.3064163 }),
  'เชียงม่วน:2': Object.freeze({ latitude: 18.8772296, longitude: 100.285432 }),
  'เชียงม่วน:3': Object.freeze({ latitude: 18.8946986, longitude: 100.3147513 }),
  'เชียงม่วน:4': Object.freeze({ latitude: 18.8745888, longitude: 100.3092487 }),
  'เชียงม่วน:5': Object.freeze({ latitude: 18.8762778, longitude: 100.2961341 }),
  'เชียงม่วน:6': Object.freeze({ latitude: 18.8996178, longitude: 100.3007461 }),
  'เชียงม่วน:7': Object.freeze({ latitude: 18.8900076, longitude: 100.3157477 }),
  'เชียงม่วน:8': Object.freeze({ latitude: 18.8688592, longitude: 100.3031534 }),
  'เชียงม่วน:9': Object.freeze({ latitude: 18.8909973, longitude: 100.3086077 }),
  'เชียงม่วน:10': Object.freeze({ latitude: 18.8848508, longitude: 100.3037395 }),
  'บ้านมาง:1': Object.freeze({ latitude: 18.8848787, longitude: 100.2847441 }),
  'บ้านมาง:2': Object.freeze({ latitude: 18.8799857, longitude: 100.2808897 }),
  'บ้านมาง:7': Object.freeze({ latitude: 18.871908, longitude: 100.272479 }),
})

export const MAP_DEFAULT_CENTER = Object.freeze([18.886, 100.297])

export function getVillageLocation(village) {
  if (!village) return null
  const subdistrict = String(village.subdistrict ?? '').trim()
  const mooNo = Number(village.mooNo ?? village.no)
  if (!subdistrict || !Number.isFinite(mooNo)) return null
  return VILLAGE_LOCATIONS[`${subdistrict}:${mooNo}`] ?? null
}
