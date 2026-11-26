// 旧 IndexedDB -> 新本地库的纯转换逻辑（不依赖浏览器/Capacitor，便于在 Node 里做输入输出校验）。
//
// 约定：
// - 旧自增 id -> 确定性 UUID（同一 store + 旧 id 每次结果一致）
// - 日期展示字段 start_date / end_date 保持 YYYY-MM-DD（页面依赖该格式）
// - 时间戳统一换算成 epoch 毫秒写入 updated_at_ms，同时保留 ISO 字符串给后端同步接口
// - tags 数组 -> tags_json；坐标保留 GCJ-02 原值，缺失写 null 并计数
// - 手账 elements_json 里的 dataURL 图片抽成 { assetId, assetMime }，原 base64 不再入库

export const LEGACY_STORE_NAMES = ['visits', 'photos', 'journals', 'trips', 'trip_items']

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

export function extFromMime(mime) {
  return EXT_BY_MIME[String(mime || '').toLowerCase()] || '.png'
}

/** 确定性 UUID：对 "store:oldId" 取 SHA-256，按 UUID v5 格式输出 */
export async function legacyUuid(kind, oldId) {
  const bytes = new TextEncoder().encode(`${kind}:${oldId}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(18, 20)}`,
    hex.slice(20, 32),
  ].join('-')
}

export function toEpochMs(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const ms = Date.parse(String(value))
  return Number.isNaN(ms) ? null : ms
}

export function toIso(value, fallbackMs) {
  const ms = toEpochMs(value)
  return new Date(ms ?? fallbackMs).toISOString()
}

/** 统一成 YYYY-MM-DD；支持旧数据里的字符串、Date、epoch 毫秒 */
export function toDateOnly(value) {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'number') {
    return Number.isFinite(value) ? new Date(value).toISOString().slice(0, 10) : ''
  }
  const text = String(value).trim()
  if (!text) return ''
  // 显式日期部分优先（兼容 2025/6/2、2025.6.2），避免按本地时区解析后再转 UTC 回退一天
  const explicit = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[T\s])/.exec(text)
  if (explicit) {
    const [, y, m, d] = explicit
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  const ms = Date.parse(text)
  return Number.isNaN(ms) ? '' : new Date(ms).toISOString().slice(0, 10)
}

export function normalizeTags(value) {
  const clean = (list) => list.map((tag) => String(tag).trim()).filter(Boolean)
  if (Array.isArray(value)) return clean(value)
  if (typeof value !== 'string') return []
  const text = value.trim()
  if (!text) return []
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text)
      if (Array.isArray(parsed)) return clean(parsed)
    } catch {
      // 落到按分隔符拆分
    }
  }
  return clean(text.split(/[,，]/))
}

export function toNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/** 解析 data:image/...;base64,...；不是图片 dataURL 返回 null */
export function parseImageDataUrl(src) {
  if (typeof src !== 'string') return null
  const matched = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(src)
  if (!matched) return null
  return { mime: matched[1].toLowerCase(), base64: matched[2].replace(/\s+/g, '') }
}

export function base64ToBytes(base64) {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function buildIdMap(kind, rows) {
  const map = new Map()
  for (const row of rows) {
    if (row && row.id !== undefined && row.id !== null) {
      map.set(String(row.id), await legacyUuid(kind, row.id))
    }
  }
  return map
}

/**
 * @param stores 旧库 5 个 store 的原始数组（photos 只备份不迁移）
 * @param options.now 可注入固定时间，便于测试复现
 */
export async function buildMigrationPlan(stores, options = {}) {
  const now = options.now ?? Date.now()
  const source = {
    visits: Array.isArray(stores?.visits) ? stores.visits : [],
    trips: Array.isArray(stores?.trips) ? stores.trips : [],
    trip_items: Array.isArray(stores?.trip_items) ? stores.trip_items : [],
    journals: Array.isArray(stores?.journals) ? stores.journals : [],
    photos: Array.isArray(stores?.photos) ? stores.photos : [],
  }

  const failedEntries = []
  let unresolvedRefs = 0
  let missingCoords = 0

  const tripIds = await buildIdMap('trips', source.trips)
  const journalIds = await buildIdMap('journals', source.journals)

  // ---------------------------------------------------------------- trips

  const trips = []
  for (const raw of source.trips) {
    if (raw.id === undefined || raw.id === null) {
      failedEntries.push({ store: 'trips', id: null, reason: '缺少 id，已跳过' })
      continue
    }
    const createdMs = toEpochMs(raw.created_at) ?? toEpochMs(raw.updated_at) ?? now
    const updatedMs = toEpochMs(raw.updated_at) ?? createdMs
    trips.push({
      id: tripIds.get(String(raw.id)),
      name: raw.name || '未命名行程',
      city: raw.city || '',
      status: raw.status === '想去' ? '想去' : '已到访',
      created_at: toIso(createdMs),
      updated_at: toIso(updatedMs),
      updated_at_ms: updatedMs,
    })
  }

  // --------------------------------------------------------------- visits

  const visits = []
  for (const raw of source.visits) {
    if (raw.id === undefined || raw.id === null) {
      failedEntries.push({ store: 'visits', id: null, reason: '缺少 id，已跳过' })
      continue
    }
    const lat = toNumberOrNull(raw.lat)
    const lng = toNumberOrNull(raw.lng)
    if (lat === null || lng === null) missingCoords += 1

    let tripId = null
    if (raw.trip_id !== undefined && raw.trip_id !== null && raw.trip_id !== '') {
      tripId = tripIds.get(String(raw.trip_id)) || null
      if (!tripId) unresolvedRefs += 1
    }

    const createdMs = toEpochMs(raw.created_at) ?? toEpochMs(raw.updated_at) ?? now
    const updatedMs =
      toEpochMs(raw.updated_at) ?? toEpochMs(raw.created_at) ?? toEpochMs(raw.start_date) ?? now

    visits.push({
      id: await legacyUuid('visits', raw.id),
      place_name: raw.place_name || '',
      city: raw.city || '',
      lat,
      lng,
      start_date: toDateOnly(raw.start_date) || null,
      end_date: toDateOnly(raw.end_date) || null,
      status: raw.status || '已到访',
      type: raw.type || '其他',
      tags_json: JSON.stringify(normalizeTags(raw.tags)),
      notes: typeof raw.notes === 'string' ? raw.notes : '',
      cost: toNumberOrNull(raw.cost),
      trip_id: tripId,
      created_at: toIso(createdMs),
      updated_at: toIso(updatedMs),
      updated_at_ms: updatedMs,
    })
  }

  // ----------------------------------------------------------- trip items

  const tripItems = []
  for (const raw of source.trip_items) {
    if (raw.id === undefined || raw.id === null) {
      failedEntries.push({ store: 'trip_items', id: null, reason: '缺少 id，已跳过' })
      continue
    }
    let tripId = null
    if (raw.trip_id !== undefined && raw.trip_id !== null && raw.trip_id !== '') {
      tripId = tripIds.get(String(raw.trip_id)) || null
      if (!tripId) unresolvedRefs += 1
    }
    const createdMs = toEpochMs(raw.created_at) ?? toEpochMs(raw.updated_at) ?? now
    const updatedMs = toEpochMs(raw.updated_at) ?? createdMs
    tripItems.push({
      id: await legacyUuid('trip_items', raw.id),
      trip_id: tripId,
      day: toDateOnly(raw.day) || null,
      time: raw.time || null,
      place: raw.place || null,
      activity: raw.activity || null,
      city: raw.city || null,
      lat: toNumberOrNull(raw.lat),
      lng: toNumberOrNull(raw.lng),
      transport: raw.transport || '自驾',
      manual_km: toNumberOrNull(raw.manual_km),
      status: raw.status || '已到访',
      created_at: toIso(createdMs),
      updated_at: toIso(updatedMs),
      updated_at_ms: updatedMs,
    })
  }

  // ------------------------------------------------------------- journals

  const journals = []
  const images = new Map()
  let imageElements = 0

  for (const raw of source.journals) {
    if (raw.id === undefined || raw.id === null) {
      failedEntries.push({ store: 'journals', id: null, reason: '缺少 id，已跳过' })
      continue
    }
    const originalJson = typeof raw.elements_json === 'string' ? raw.elements_json : ''
    let elementsJson = originalJson || '[]'
    let elements = null

    try {
      const parsed = originalJson ? JSON.parse(originalJson) : []
      if (Array.isArray(parsed)) elements = parsed
      else throw new Error('elements_json 不是数组')
    } catch (error) {
      failedEntries.push({
        store: 'journals',
        id: raw.id,
        reason: `elements_json 解析失败，已保留原始内容（${error.message}）`,
      })
    }

    if (elements) {
      const rewritten = []
      for (const element of elements) {
        if (element?.type === 'image' && typeof element.src === 'string' && element.src.startsWith('data:')) {
          imageElements += 1
          const parsedImage = parseImageDataUrl(element.src)
          if (!parsedImage) {
            failedEntries.push({
              store: 'journals',
              id: raw.id,
              reason: `图片元素 ${element.id} 的 dataURL 解析失败，已保留原始图片`,
            })
            rewritten.push(element)
            continue
          }
          try {
            const bytes = base64ToBytes(parsedImage.base64)
            const assetId = await sha256Hex(bytes)
            const { src: _src, ...rest } = element
            rewritten.push({ ...rest, assetId, assetMime: parsedImage.mime })
            if (!images.has(assetId)) {
              images.set(assetId, {
                assetId,
                mime: parsedImage.mime,
                ext: extFromMime(parsedImage.mime),
                base64: parsedImage.base64,
                byteSize: bytes.length,
              })
            }
          } catch (error) {
            failedEntries.push({
              store: 'journals',
              id: raw.id,
              reason: `图片元素 ${element.id} 处理失败，已保留原始图片（${error.message}）`,
            })
            rewritten.push(element)
          }
        } else {
          rewritten.push(element)
        }
      }
      elementsJson = JSON.stringify(rewritten)
    }

    const createdMs = toEpochMs(raw.created_at) ?? toEpochMs(raw.updated_at) ?? now
    const updatedMs = toEpochMs(raw.updated_at) ?? createdMs
    journals.push({
      id: journalIds.get(String(raw.id)),
      title: raw.title || '未命名手账',
      canvas_ratio: raw.canvas_ratio || '4:5',
      elements_json: elementsJson,
      created_at: toIso(createdMs),
      updated_at: toIso(updatedMs),
      updated_at_ms: updatedMs,
    })
  }

  return {
    rows: { visits, trips, tripItems, journals },
    images: [...images.values()],
    stats: {
      sourceCounts: {
        visits: source.visits.length,
        trips: source.trips.length,
        trip_items: source.trip_items.length,
        journals: source.journals.length,
        photos: source.photos.length,
      },
      missingCoords,
      unresolvedRefs,
      imageElements,
      imageFiles: images.size,
      failedEntries,
    },
  }
}
