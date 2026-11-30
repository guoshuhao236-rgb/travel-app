// 浏览器本地数据层（对应手机端 SQLite）：visit / photo / journal 三个 store
// V1-07 同步时整表推拉的就是这些 store

const DB_NAME = 'travel'
// v4：新增 assets（素材内容，key=sha256）与 trip_photos（行程相册关联）
// 说明：v3 曾在开发热更新时被提前写入但未建新 store，故直接升到 v4 触发补建
const DB_VERSION = 4

let dbPromise = null

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains('visits')) {
          db.createObjectStore('visits', { keyPath: 'id', autoIncrement: true })
        }
        if (!db.objectStoreNames.contains('photos')) {
          const photos = db.createObjectStore('photos', { keyPath: 'id', autoIncrement: true })
          photos.createIndex('visit_id', 'visit_id', { unique: false })
        }
        if (!db.objectStoreNames.contains('journals')) {
          db.createObjectStore('journals', { keyPath: 'id', autoIncrement: true })
        }
        if (!db.objectStoreNames.contains('trips')) {
          db.createObjectStore('trips', { keyPath: 'id', autoIncrement: true })
        }
        if (!db.objectStoreNames.contains('trip_items')) {
          const items = db.createObjectStore('trip_items', { keyPath: 'id', autoIncrement: true })
          items.createIndex('trip_id', 'trip_id', { unique: false })
        }
        // 素材内容按 sha256 去重，同一张图可被多个行程引用
        if (!db.objectStoreNames.contains('assets')) {
          db.createObjectStore('assets', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('trip_photos')) {
          const photos = db.createObjectStore('trip_photos', { keyPath: 'id', autoIncrement: true })
          photos.createIndex('trip_id', 'trip_id', { unique: false })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
      req.onversionchange = () => {
        // 其他标签页升级版本时释放本连接，避免死锁
        req.result?.close()
        dbPromise = null
      }
    })
  }
  return dbPromise
}

function tx(storeName, mode, run) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(storeName, mode)
        const store = t.objectStore(storeName)
        const req = run(store)
        t.oncomplete = () => resolve(req && req.result)
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error)
      }),
  )
}

// status 枚举留全 5 种，V1 表单只提供前两种
export const VISIT_STATUSES = ['想去', '计划中', '已到访', '居住过', '路过']
export const V1_FORM_STATUSES = ['已到访', '想去']
export const VISIT_TYPES = ['景点', '美食', '住宿', '交通', '其他']

export function addVisit(visit) {
  const now = new Date().toISOString()
  return tx('visits', 'readwrite', (s) =>
    s.add({ ...visit, created_at: now, updated_at: now }),
  )
}

export function updateVisit(id, patch) {
  return getVisit(id).then((existing) => {
    if (!existing) throw new Error('足迹不存在')
    return tx('visits', 'readwrite', (s) =>
      s.put({ ...existing, ...patch, id, updated_at: new Date().toISOString() }),
    )
  })
}

export function deleteVisit(id) {
  return tx('visits', 'readwrite', (s) => s.delete(id))
}

export function getVisit(id) {
  return tx('visits', 'readonly', (s) => s.get(Number(id)))
}

export function listVisits() {
  return tx('visits', 'readonly', (s) => s.getAll()).then((all) =>
    all.sort((a, b) => (b.start_date || '').localeCompare(a.start_date || '')),
  )
}

export function addPhoto(photo) {
  const now = new Date().toISOString()
  return tx('photos', 'readwrite', (s) => s.add({ ...photo, created_at: now }))
}

export function listPhotosByVisit(visitId) {
  return tx('photos', 'readonly', (s) =>
    s.index('visit_id').getAll(Number(visitId)),
  )
}

// ------------------------------------------------------------ trip album

/** 行程相册：assets 只存一份图片内容（dataURL），trip_photos 存关联；同一行程同一图片不重复关联 */
export function addTripPhoto({ trip_id, asset_id, mime, dataUrl }) {
  const now = new Date().toISOString()
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(['assets', 'trip_photos'], 'readwrite')
        const linksReq = t.objectStore('trip_photos').index('trip_id').getAll(Number(trip_id))
        linksReq.onsuccess = () => {
          const existing = linksReq.result.find((link) => link.asset_id === asset_id)
          if (existing) {
            t.oncomplete = () => resolve(existing.id)
            return
          }
          t.objectStore('assets').put({ id: asset_id, mime, dataUrl, created_at: now })
          const req = t.objectStore('trip_photos').add({
            trip_id: Number(trip_id),
            asset_id,
            created_at: now,
          })
          t.oncomplete = () => resolve(req.result)
        }
        t.onerror = () => reject(t.error)
        t.onabort = () => reject(t.error)
      }),
  )
}

export function listTripPhotos(tripId) {
  return tx('trip_photos', 'readonly', (s) =>
    s.index('trip_id').getAll(Number(tripId)),
  ).then(async (links) => {
    const photos = []
    for (const link of links) {
      // eslint-disable-next-line no-await-in-loop
      const asset = await tx('assets', 'readonly', (s) => s.get(link.asset_id))
      if (asset) photos.push({ ...link, mime: asset.mime, src: asset.dataUrl })
    }
    return photos.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
  })
}

// 汇总所有行程的照片，按上传时间倒序；供首页照片展示卡使用
export function listAllTripPhotos() {
  return tx('trip_photos', 'readonly', (s) => s.getAll()).then(async (links) => {
    const photos = []
    for (const link of links) {
      // eslint-disable-next-line no-await-in-loop
      const asset = await tx('assets', 'readonly', (s) => s.get(link.asset_id))
      if (asset) photos.push({ ...link, mime: asset.mime, src: asset.dataUrl })
    }
    return photos.sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
  })
}

export function deleteTripPhoto(id) {
  return tx('trip_photos', 'readwrite', (s) => s.delete(Number(id)))
}

export function putJournal(journal) {
  const now = new Date().toISOString()
  if (journal.id) {
    return tx('journals', 'readwrite', (s) =>
      s.put({ ...journal, updated_at: now }),
    )
  }
  const { id: _omit, ...rest } = journal
  return tx('journals', 'readwrite', (s) =>
    s.add({ ...rest, created_at: now, updated_at: now }),
  )
}

export function getJournal(id) {
  return tx('journals', 'readonly', (s) => s.get(Number(id)))
}

export function deleteJournal(id) {
  return tx('journals', 'readwrite', (s) => s.delete(Number(id)))
}

export function listJournals() {
  return tx('journals', 'readonly', (s) => s.getAll()).then((all) =>
    all.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || '')),
  )
}

export function addTrip(trip) {
  const now = new Date().toISOString()
  return tx('trips', 'readwrite', (s) => s.add({ ...trip, created_at: now }))
}

export function getTrip(id) {
  return tx('trips', 'readonly', (s) => s.get(Number(id)))
}

export function updateTrip(trip) {
  return tx('trips', 'readwrite', (s) =>
    s.put({ ...trip, updated_at: new Date().toISOString() }),
  )
}

export function listTrips() {
  return tx('trips', 'readonly', (s) => s.getAll()).then((all) =>
    all.sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        (b.created_at || '').localeCompare(a.created_at || ''),
    ),
  )
}

export function deleteTrip(id) {
  return tx('trips', 'readwrite', (s) => s.delete(id)).then(() =>
    tx('trip_items', 'readwrite', (s) => {
      const req = s.index('trip_id').getAllKeys(Number(id))
      req.onsuccess = () => req.result.forEach((key) => s.delete(key))
    }),
  )
}

export function addTripItem(item) {
  return tx('trip_items', 'readwrite', (s) =>
    s.add({ ...item, created_at: new Date().toISOString() }),
  )
}

export function updateTripItem(item) {
  return tx('trip_items', 'readwrite', (s) =>
    s.put({ ...item, updated_at: new Date().toISOString() }),
  )
}

export function listTripItems(tripId) {
  return tx('trip_items', 'readonly', (s) =>
    s.index('trip_id').getAll(Number(tripId)),
  ).then((all) =>
    all.sort(
      (a, b) =>
        (a.day || '').localeCompare(b.day || '') ||
        (a.time || '').localeCompare(b.time || ''),
    ),
  )
}

export function listAllTripItems() {
  return tx('trip_items', 'readonly', (s) => s.getAll()).then((all) =>
    all.sort(
      (a, b) =>
        (a.day || '').localeCompare(b.day || '') ||
        (a.time || '').localeCompare(b.time || ''),
    ),
  )
}

export function deleteTripItem(id) {
  return tx('trip_items', 'readwrite', (s) => s.delete(Number(id)))
}
