// 安卓原生 SQLite 实现（@capacitor-community/sqlite）。
//
// 与 IndexedDB 实现（./db）保持同一套函数语义：
// - 对外 id 为 UUID 字符串；删除只打墓碑（deleted=1），读取自动过滤
// - 每行带同步列：updated_at_ms / dirty / deleted，为后续同步引擎预留
// - created_at / updated_at 仍存 ISO-8601 字符串，保证页面显示与排序逻辑不变

import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { localAssetPath, resolveLocalAssetUrl } from './assets'

const DB_NAME = 'travel'
// v2：新增 assets（素材内容，按 sha256 去重）与 trip_photos（行程相册关联）
// v3：journals 增加 kind / trip_id / content_json，支持「旅行游记」；旧画布手账 kind 为空按 canvas 处理
// v4：trips 增加 pinned，支持行程置顶
const DB_VERSION = 4

// v3 升级语句：只加列，不动旧数据，旧手账照常打开
const V3_STATEMENTS = [
  'ALTER TABLE journals ADD COLUMN kind TEXT',
  'ALTER TABLE journals ADD COLUMN trip_id TEXT',
  'ALTER TABLE journals ADD COLUMN content_json TEXT',
  'CREATE INDEX IF NOT EXISTS idx_journals_kind ON journals(kind)',
]

// v4 升级语句：行程置顶标记，旧行程默认不置顶
const V4_STATEMENTS = ['ALTER TABLE trips ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0']

// v2 升级语句同时用于新库建表与旧库升级，必须保持幂等
const V2_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS assets (
    id TEXT PRIMARY KEY NOT NULL,
    mime TEXT,
    byte_size INTEGER,
    sha256 TEXT,
    storage_key TEXT,
    created_at TEXT,
    updated_at TEXT,
    updated_at_ms INTEGER NOT NULL,
    dirty INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0
  )`,
  'CREATE INDEX IF NOT EXISTS idx_assets_sha ON assets(sha256)',
  `CREATE TABLE IF NOT EXISTS trip_photos (
    id TEXT PRIMARY KEY NOT NULL,
    trip_id TEXT NOT NULL,
    asset_id TEXT NOT NULL,
    created_at TEXT,
    updated_at TEXT,
    updated_at_ms INTEGER NOT NULL,
    dirty INTEGER NOT NULL DEFAULT 1,
    deleted INTEGER NOT NULL DEFAULT 0
  )`,
  'CREATE INDEX IF NOT EXISTS idx_trip_photos_trip ON trip_photos(trip_id)',
  'CREATE INDEX IF NOT EXISTS idx_trip_photos_asset ON trip_photos(asset_id)',
]

// UUID 主键 + 同步列 + 查询索引；和网页端 IndexedDB 的 store 一一对应
const SCHEMA = `
CREATE TABLE IF NOT EXISTS visits (
  id TEXT PRIMARY KEY NOT NULL,
  place_name TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  lat REAL,
  lng REAL,
  start_date TEXT,
  end_date TEXT,
  status TEXT,
  type TEXT,
  tags_json TEXT,
  notes TEXT,
  cost REAL,
  trip_id TEXT,
  created_at TEXT,
  updated_at TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  dirty INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_visits_updated ON visits(updated_at_ms);
CREATE INDEX IF NOT EXISTS idx_visits_dirty ON visits(dirty);
CREATE INDEX IF NOT EXISTS idx_visits_trip ON visits(trip_id);

CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY NOT NULL,
  visit_id TEXT,
  payload_json TEXT,
  created_at TEXT,
  updated_at TEXT,
  updated_at_ms INTEGER NOT NULL,
  dirty INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_photos_visit ON photos(visit_id);

CREATE TABLE IF NOT EXISTS journals (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT,
  canvas_ratio TEXT,
  elements_json TEXT,
  kind TEXT,
  trip_id TEXT,
  content_json TEXT,
  created_at TEXT,
  updated_at TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  dirty INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_journals_updated ON journals(updated_at_ms);
CREATE INDEX IF NOT EXISTS idx_journals_kind ON journals(kind);

CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT,
  city TEXT,
  status TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT,
  updated_at TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  dirty INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_trips_updated ON trips(updated_at_ms);

CREATE TABLE IF NOT EXISTS trip_items (
  id TEXT PRIMARY KEY NOT NULL,
  trip_id TEXT,
  day TEXT,
  time TEXT,
  place TEXT,
  activity TEXT,
  city TEXT,
  lat REAL,
  lng REAL,
  transport TEXT,
  manual_km REAL,
  status TEXT,
  created_at TEXT,
  updated_at TEXT NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  dirty INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_trip_items_trip ON trip_items(trip_id);
CREATE INDEX IF NOT EXISTS idx_trip_items_updated ON trip_items(updated_at_ms);

${V2_STATEMENTS.join('\n')}
`

const sqlite = new SQLiteConnection(CapacitorSQLite)
let dbPromise = null

async function openDb() {
  if (!dbPromise) {
    dbPromise = (async () => {
      // 旧库逐级升级；新库直接按当前版本创建（建表语句幂等）
      await sqlite.addUpgradeStatement(DB_NAME, [
        { toVersion: 2, statements: V2_STATEMENTS },
        { toVersion: 3, statements: V3_STATEMENTS },
        { toVersion: 4, statements: V4_STATEMENTS },
      ])
      const db = await sqlite.createConnection(DB_NAME, false, 'no-encryption', DB_VERSION, false)
      await db.open()
      await db.execute(SCHEMA)
      return db
    })().catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

async function queryAll(sql, values = []) {
  const db = await openDb()
  const result = await db.query(sql, values)
  return result.values ?? []
}

async function queryOne(sql, values = []) {
  const rows = await queryAll(sql, values)
  return rows[0] ?? null
}

async function run(sql, values = []) {
  const db = await openDb()
  return db.run(sql, values)
}

function nowIso() {
  return new Date().toISOString()
}

function nowMs() {
  return Date.now()
}

function uuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    const v = c === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

function numOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function idOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  return String(value)
}

function tagsToJson(tags) {
  return JSON.stringify(Array.isArray(tags) ? tags : [])
}

function tagsFromJson(raw) {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

// ---------------------------------------------------------------- visits

const VISIT_COLUMNS = `id, place_name, city, lat, lng, start_date, end_date, status, type,
  tags_json, notes, cost, trip_id, created_at, updated_at`

function visitFromRow(row) {
  return {
    id: row.id,
    place_name: row.place_name || '',
    city: row.city || '',
    lat: row.lat,
    lng: row.lng,
    start_date: row.start_date || '',
    end_date: row.end_date || '',
    status: row.status,
    type: row.type,
    tags: tagsFromJson(row.tags_json),
    notes: row.notes || '',
    cost: row.cost,
    trip_id: row.trip_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export async function addVisit(visit) {
  const id = uuid()
  const now = nowIso()
  await run(
    `INSERT INTO visits (${VISIT_COLUMNS}, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
    [
      id,
      visit.place_name || '',
      visit.city || '',
      numOrNull(visit.lat),
      numOrNull(visit.lng),
      visit.start_date || null,
      visit.end_date || null,
      visit.status || null,
      visit.type || null,
      tagsToJson(visit.tags),
      visit.notes || '',
      numOrNull(visit.cost),
      idOrNull(visit.trip_id),
      now,
      now,
      nowMs(),
    ],
  )
  return id
}

export async function updateVisit(id, patch) {
  const existing = await getVisit(id)
  if (!existing) throw new Error('足迹不存在')
  const merged = { ...existing, ...patch }
  await run(
    `UPDATE visits SET place_name = ?, city = ?, lat = ?, lng = ?, start_date = ?, end_date = ?,
       status = ?, type = ?, tags_json = ?, notes = ?, cost = ?, trip_id = ?,
       updated_at = ?, updated_at_ms = ?, dirty = 1, deleted = 0
     WHERE id = ?`,
    [
      merged.place_name || '',
      merged.city || '',
      numOrNull(merged.lat),
      numOrNull(merged.lng),
      merged.start_date || null,
      merged.end_date || null,
      merged.status || null,
      merged.type || null,
      tagsToJson(merged.tags),
      merged.notes || '',
      numOrNull(merged.cost),
      idOrNull(merged.trip_id),
      nowIso(),
      nowMs(),
      String(id),
    ],
  )
  return id
}

export async function deleteVisit(id) {
  const now = nowIso()
  await run(
    'UPDATE visits SET deleted = 1, dirty = 1, updated_at = ?, updated_at_ms = ? WHERE id = ?',
    [now, nowMs(), String(id)],
  )
}

export async function getVisit(id) {
  const row = await queryOne(
    `SELECT ${VISIT_COLUMNS} FROM visits WHERE id = ? AND deleted = 0`,
    [String(id)],
  )
  return row ? visitFromRow(row) : null
}

export async function listVisits() {
  const rows = await queryAll(`SELECT ${VISIT_COLUMNS} FROM visits WHERE deleted = 0`)
  return rows
    .map(visitFromRow)
    .sort((a, b) => (b.start_date || '').localeCompare(a.start_date || ''))
}

// ---------------------------------------------------------------- photos

export async function addPhoto(photo) {
  const id = uuid()
  const now = nowIso()
  const { id: _ignored, visit_id, created_at: _createdAt, ...rest } = photo
  await run(
    `INSERT INTO photos (id, visit_id, payload_json, created_at, updated_at, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)`,
    [id, idOrNull(visit_id), JSON.stringify(rest), now, now, nowMs()],
  )
  return id
}

export async function listPhotosByVisit(visitId) {
  const rows = await queryAll(
    'SELECT * FROM photos WHERE visit_id = ? AND deleted = 0',
    [String(visitId)],
  )
  return rows.map((row) => {
    let payload = {}
    try {
      payload = JSON.parse(row.payload_json || '{}')
    } catch {
      payload = {}
    }
    return { ...payload, id: row.id, visit_id: row.visit_id, created_at: row.created_at }
  })
}

// ------------------------------------------------------------ trip album

export async function addTripPhoto({ trip_id, asset_id, mime, base64, byte_size }) {
  const now = nowIso()
  const ms = nowMs()
  // 同一行程同一张图只保留一条关联
  const existing = await queryOne(
    'SELECT id FROM trip_photos WHERE trip_id = ? AND asset_id = ? AND deleted = 0',
    [String(trip_id), asset_id],
  )
  if (existing) return existing.id
  // 文件按 sha256 命名，重复上传同一张图会复用同一路径
  await Filesystem.writeFile({
    path: localAssetPath(asset_id, mime),
    data: base64,
    directory: Directory.Data,
    recursive: true,
  })
  await run(
    `INSERT INTO assets (id, mime, byte_size, sha256, storage_key, created_at, updated_at, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
     ON CONFLICT(id) DO UPDATE SET
       mime = excluded.mime,
       byte_size = excluded.byte_size,
       sha256 = excluded.sha256,
       storage_key = excluded.storage_key,
       updated_at = excluded.updated_at,
       updated_at_ms = excluded.updated_at_ms,
       dirty = 1,
       deleted = 0`,
    [
      asset_id,
      mime || '',
      byte_size || 0,
      asset_id,
      localAssetPath(asset_id, mime),
      now,
      now,
      ms,
    ],
  )
  const id = uuid()
  await run(
    `INSERT INTO trip_photos (id, trip_id, asset_id, created_at, updated_at, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0)`,
    [id, String(trip_id), asset_id, now, now, ms],
  )
  return id
}

export async function listTripPhotos(tripId) {
  const rows = await queryAll(
    `SELECT tp.id, tp.trip_id, tp.asset_id, tp.created_at, a.mime
     FROM trip_photos tp
     JOIN assets a ON a.id = tp.asset_id
     WHERE tp.trip_id = ? AND tp.deleted = 0 AND a.deleted = 0
     ORDER BY tp.created_at DESC`,
    [String(tripId)],
  )
  const photos = []
  for (const row of rows) {
    let src = ''
    try {
      // eslint-disable-next-line no-await-in-loop
      src = await resolveLocalAssetUrl(row.asset_id, row.mime)
    } catch {
      src = ''
    }
    photos.push({ ...row, src })
  }
  return photos
}

// 汇总所有行程的照片，按上传时间倒序；供首页照片展示卡使用
export async function listAllTripPhotos() {
  const rows = await queryAll(
    `SELECT tp.id, tp.trip_id, tp.asset_id, tp.created_at, a.mime
     FROM trip_photos tp
     JOIN assets a ON a.id = tp.asset_id
     WHERE tp.deleted = 0 AND a.deleted = 0
     ORDER BY tp.created_at DESC`,
  )
  const photos = []
  for (const row of rows) {
    // eslint-disable-next-line no-await-in-loop
    const src = await resolveLocalAssetUrl(row.asset_id, row.mime).catch(() => '')
    photos.push({ ...row, src })
  }
  return photos
}

export async function deleteTripPhoto(id) {
  const now = nowIso()
  await run(
    'UPDATE trip_photos SET deleted = 1, dirty = 1, updated_at = ?, updated_at_ms = ? WHERE id = ?',
    [now, nowMs(), String(id)],
  )
}

// -------------------------------------------------------------- journals

const JOURNAL_COLUMNS = 'id, title, canvas_ratio, elements_json, kind, trip_id, content_json, created_at, updated_at'

function journalFromRow(row) {
  let content = {}
  try {
    const parsed = JSON.parse(row.content_json || '{}')
    content = Array.isArray(parsed) ? { pages: parsed } : parsed || {}
  } catch {
    content = {}
  }
  return {
    id: row.id,
    kind: row.kind || 'canvas',
    title: row.title,
    canvas_ratio: row.canvas_ratio,
    elements_json: row.elements_json,
    trip_id: row.trip_id,
    pages: Array.isArray(content.pages) ? content.pages : [],
    cover_src: content.cover_src || '',
    template: content.template || 'classic',
    trip_name: content.trip_name || '',
    city: content.city || '',
    start_date: content.start_date || '',
    end_date: content.end_date || '',
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export async function putJournal(journal) {
  const now = nowIso()
  const id = journal.id ? String(journal.id) : uuid()
  await run(
    `INSERT INTO journals (${JOURNAL_COLUMNS}, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       canvas_ratio = excluded.canvas_ratio,
       elements_json = excluded.elements_json,
       kind = excluded.kind,
       trip_id = excluded.trip_id,
       content_json = excluded.content_json,
       updated_at = excluded.updated_at,
       updated_at_ms = excluded.updated_at_ms,
       dirty = 1,
       deleted = 0`,
    [
      id,
      journal.title || '',
      journal.canvas_ratio || '',
      journal.elements_json || '[]',
      journal.kind || 'canvas',
      idOrNull(journal.trip_id),
      JSON.stringify({
        pages: Array.isArray(journal.pages) ? journal.pages : [],
        cover_src: journal.cover_src || '',
        template: journal.template || 'classic',
        trip_name: journal.trip_name || '',
        city: journal.city || '',
        start_date: journal.start_date || '',
        end_date: journal.end_date || '',
      }),
      journal.created_at || now,
      now,
      nowMs(),
    ],
  )
  return id
}

export async function getJournal(id) {
  const row = await queryOne(
    `SELECT ${JOURNAL_COLUMNS} FROM journals WHERE id = ? AND deleted = 0`,
    [String(id)],
  )
  return row ? journalFromRow(row) : null
}

export async function deleteJournal(id) {
  const now = nowIso()
  await run(
    'UPDATE journals SET deleted = 1, dirty = 1, updated_at = ?, updated_at_ms = ? WHERE id = ?',
    [now, nowMs(), String(id)],
  )
}

export async function listJournals() {
  const rows = await queryAll(`SELECT ${JOURNAL_COLUMNS} FROM journals WHERE deleted = 0`)
  return rows
    .map(journalFromRow)
    .sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''))
}

// ----------------------------------------------------------------- trips

const TRIP_COLUMNS = 'id, name, city, status, pinned, created_at, updated_at'

function tripFromRow(row) {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    status: row.status,
    pinned: !!row.pinned,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export async function addTrip(trip) {
  const now = nowIso()
  const id = uuid()
  await run(
    `INSERT INTO trips (${TRIP_COLUMNS}, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
    [id, trip.name || '', trip.city || '', trip.status || null, trip.pinned ? 1 : 0, now, now, nowMs()],
  )
  return id
}

export async function getTrip(id) {
  const row = await queryOne(
    `SELECT ${TRIP_COLUMNS} FROM trips WHERE id = ? AND deleted = 0`,
    [String(id)],
  )
  return row ? tripFromRow(row) : null
}

export async function updateTrip(trip) {
  const now = nowIso()
  await run(
    `INSERT INTO trips (${TRIP_COLUMNS}, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       city = excluded.city,
       status = excluded.status,
       pinned = excluded.pinned,
       updated_at = excluded.updated_at,
       updated_at_ms = excluded.updated_at_ms,
       dirty = 1,
       deleted = 0`,
    [
      String(trip.id),
      trip.name || '',
      trip.city || '',
      trip.status || null,
      trip.pinned ? 1 : 0,
      trip.created_at || now,
      now,
      nowMs(),
    ],
  )
}

export async function listTrips() {
  const rows = await queryAll(`SELECT ${TRIP_COLUMNS} FROM trips WHERE deleted = 0`)
  return rows
    .map(tripFromRow)
    .sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        (b.created_at || '').localeCompare(a.created_at || ''),
    )
}

export async function deleteTrip(id) {
  const now = nowIso()
  const ms = nowMs()
  await run('UPDATE trips SET deleted = 1, dirty = 1, updated_at = ?, updated_at_ms = ? WHERE id = ?', [
    now,
    ms,
    String(id),
  ])
  await run(
    'UPDATE trip_items SET deleted = 1, dirty = 1, updated_at = ?, updated_at_ms = ? WHERE trip_id = ?',
    [now, ms, String(id)],
  )
}

// ------------------------------------------------------------ trip items

const TRIP_ITEM_COLUMNS = `id, trip_id, day, time, place, activity, city, lat, lng, transport,
  manual_km, status, created_at, updated_at`

function tripItemFromRow(row) {
  return {
    id: row.id,
    trip_id: row.trip_id,
    day: row.day,
    time: row.time,
    place: row.place,
    activity: row.activity,
    city: row.city,
    lat: row.lat,
    lng: row.lng,
    transport: row.transport,
    manual_km: row.manual_km,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

function sortTripItems(items) {
  return items.sort(
    (a, b) =>
      (a.day || '').localeCompare(b.day || '') ||
      (a.time || '').localeCompare(b.time || ''),
  )
}

export async function addTripItem(item) {
  const now = nowIso()
  const id = uuid()
  await run(
    `INSERT INTO trip_items (${TRIP_ITEM_COLUMNS}, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
    [
      id,
      idOrNull(item.trip_id),
      item.day || null,
      item.time || null,
      item.place || null,
      item.activity || null,
      item.city || null,
      numOrNull(item.lat),
      numOrNull(item.lng),
      item.transport || null,
      numOrNull(item.manual_km),
      item.status || null,
      now,
      now,
      nowMs(),
    ],
  )
  return id
}

export async function updateTripItem(item) {
  const now = nowIso()
  await run(
    `INSERT INTO trip_items (${TRIP_ITEM_COLUMNS}, updated_at_ms, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
     ON CONFLICT(id) DO UPDATE SET
       trip_id = excluded.trip_id,
       day = excluded.day,
       time = excluded.time,
       place = excluded.place,
       activity = excluded.activity,
       city = excluded.city,
       lat = excluded.lat,
       lng = excluded.lng,
       transport = excluded.transport,
       manual_km = excluded.manual_km,
       status = excluded.status,
       updated_at = excluded.updated_at,
       updated_at_ms = excluded.updated_at_ms,
       dirty = 1,
       deleted = 0`,
    [
      String(item.id),
      idOrNull(item.trip_id),
      item.day || null,
      item.time || null,
      item.place || null,
      item.activity || null,
      item.city || null,
      numOrNull(item.lat),
      numOrNull(item.lng),
      item.transport || null,
      numOrNull(item.manual_km),
      item.status || null,
      item.created_at || now,
      now,
      nowMs(),
    ],
  )
}

export async function listTripItems(tripId) {
  const rows = await queryAll(
    `SELECT ${TRIP_ITEM_COLUMNS} FROM trip_items WHERE trip_id = ? AND deleted = 0`,
    [String(tripId)],
  )
  return sortTripItems(rows.map(tripItemFromRow))
}

export async function listAllTripItems() {
  const rows = await queryAll(`SELECT ${TRIP_ITEM_COLUMNS} FROM trip_items WHERE deleted = 0`)
  return sortTripItems(rows.map(tripItemFromRow))
}

export async function deleteTripItem(id) {
  const now = nowIso()
  await run(
    'UPDATE trip_items SET deleted = 1, dirty = 1, updated_at = ?, updated_at_ms = ? WHERE id = ?',
    [now, nowMs(), String(id)],
  )
}

// ------------------------------------------------------- 旧 IndexedDB 迁移

/**
 * 批量写入旧数据（已在上层完成字段转换与确定性 UUID）。
 * 使用 ON CONFLICT(id) DO NOTHING：重复迁移不会覆盖迁移后产生的本地修改。
 * 返回各表实际插入条数与跳过条数。
 */
export async function importLegacyData({ visits = [], trips = [], tripItems = [], journals = [] } = {}) {
  const db = await openDb()
  const counts = { visits: 0, trips: 0, tripItems: 0, journals: 0, skipped: 0 }

  const tryRun = async (sql, values) => {
    const result = await db.run(sql, values)
    return Number(result?.changes?.changes ?? 0) > 0
  }

  await db.beginTransaction()
  try {
    for (const row of visits) {
      const inserted = await tryRun(
        `INSERT INTO visits (id, place_name, city, lat, lng, start_date, end_date, status, type,
           tags_json, notes, cost, trip_id, created_at, updated_at, updated_at_ms, dirty, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
         ON CONFLICT(id) DO NOTHING`,
        [
          row.id,
          row.place_name,
          row.city,
          row.lat,
          row.lng,
          row.start_date,
          row.end_date,
          row.status,
          row.type,
          row.tags_json,
          row.notes,
          row.cost,
          row.trip_id,
          row.created_at,
          row.updated_at,
          row.updated_at_ms,
        ],
      )
      if (inserted) counts.visits += 1
      else counts.skipped += 1
    }

    for (const row of trips) {
      const inserted = await tryRun(
        `INSERT INTO trips (id, name, city, status, created_at, updated_at, updated_at_ms, dirty, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)
         ON CONFLICT(id) DO NOTHING`,
        [row.id, row.name, row.city, row.status, row.created_at, row.updated_at, row.updated_at_ms],
      )
      if (inserted) counts.trips += 1
      else counts.skipped += 1
    }

    for (const row of tripItems) {
      const inserted = await tryRun(
        `INSERT INTO trip_items (id, trip_id, day, time, place, activity, city, lat, lng, transport,
           manual_km, status, created_at, updated_at, updated_at_ms, dirty, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)
         ON CONFLICT(id) DO NOTHING`,
        [
          row.id,
          row.trip_id,
          row.day,
          row.time,
          row.place,
          row.activity,
          row.city,
          row.lat,
          row.lng,
          row.transport,
          row.manual_km,
          row.status,
          row.created_at,
          row.updated_at,
          row.updated_at_ms,
        ],
      )
      if (inserted) counts.tripItems += 1
      else counts.skipped += 1
    }

    for (const row of journals) {
      const inserted = await tryRun(
        `INSERT INTO journals (id, title, canvas_ratio, elements_json, created_at, updated_at, updated_at_ms, dirty, deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)
         ON CONFLICT(id) DO NOTHING`,
        [
          row.id,
          row.title,
          row.canvas_ratio,
          row.elements_json,
          row.created_at,
          row.updated_at,
          row.updated_at_ms,
        ],
      )
      if (inserted) counts.journals += 1
      else counts.skipped += 1
    }

    await db.commitTransaction()
  } catch (error) {
    await db.rollbackTransaction()
    throw error
  }

  return counts
}
