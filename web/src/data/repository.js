// 数据访问抽象层：页面只依赖这里，不直接依赖具体存储实现。
//
// 选择规则：
// 1. VITE_DATA_STORE=indexeddb -> 网页端 IndexedDB 实现
// 2. VITE_DATA_STORE=sqlite    -> 安卓原生 SQLite 实现（非安卓环境自动回退 IndexedDB）
// 3. 未配置：Android 原生用 SQLite，其余（浏览器 / Vite dev）用 IndexedDB
//
// IndexedDB 实现保持原样（./db），SQLite 实现按需动态加载，网页端不会引入原生插件代码。

import { Capacitor } from '@capacitor/core'
import * as indexedDbStore from './db'
import { splitDataUrl, base64ToBytes, sha256Hex } from './assets'

export { VISIT_STATUSES, V1_FORM_STATUSES, VISIT_TYPES } from './db'

/** 表单/路由里的 id 可能是数字字符串（IndexedDB 自增）或 UUID；数字保持数字，其余保持字符串 */
export function normalizeId(value) {
  if (value === null || value === undefined || value === '') return null
  const text = String(value)
  return /^\d+$/.test(text) ? Number(text) : text
}

function detectStore() {
  const configured = (import.meta.env.VITE_DATA_STORE || '').trim().toLowerCase()
  const androidNative = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  if (configured === 'indexeddb') return 'indexeddb'
  if (configured === 'sqlite') {
    if (!androidNative) {
      console.warn('[data] VITE_DATA_STORE=sqlite 仅在安卓原生生效，当前环境回退 IndexedDB')
      return 'indexeddb'
    }
    return 'sqlite'
  }
  return androidNative ? 'sqlite' : 'indexeddb'
}

export const DATA_STORE = detectStore()

let implPromise = null

function impl() {
  if (!implPromise) {
    implPromise = DATA_STORE === 'sqlite' ? import('./sqlite') : Promise.resolve(indexedDbStore)
  }
  return implPromise
}

// ---------------------------------------------------------------- visits

export async function addVisit(visit) {
  return (await impl()).addVisit(visit)
}

export async function updateVisit(id, patch) {
  return (await impl()).updateVisit(normalizeId(id), patch)
}

export async function deleteVisit(id) {
  return (await impl()).deleteVisit(normalizeId(id))
}

export async function getVisit(id) {
  return (await impl()).getVisit(normalizeId(id))
}

export async function listVisits() {
  return (await impl()).listVisits()
}

// ---------------------------------------------------------------- photos

export async function addPhoto(photo) {
  return (await impl()).addPhoto(photo)
}

export async function listPhotosByVisit(visitId) {
  return (await impl()).listPhotosByVisit(visitId)
}

// ------------------------------------------------------------ trip album

/**
 * 行程相册上传：先按 sha256 去重，再交给具体实现落盘/入库。
 * 网页端存 dataURL，安卓端写 Data/assets/<sha256>.<ext>。
 */
export async function addTripPhoto(tripId, { dataUrl, mime }) {
  const parsed = splitDataUrl(dataUrl)
  const bytes = base64ToBytes(parsed.base64)
  const assetId = await sha256Hex(bytes)
  return (await impl()).addTripPhoto({
    trip_id: normalizeId(tripId),
    asset_id: assetId,
    mime: mime || parsed.mime,
    base64: parsed.base64,
    dataUrl,
    byte_size: bytes.length,
  })
}

export async function listTripPhotos(tripId) {
  return (await impl()).listTripPhotos(normalizeId(tripId))
}

/** 汇总所有行程的照片，按上传时间倒序 */
export async function listAllTripPhotos() {
  return (await impl()).listAllTripPhotos()
}

export async function deleteTripPhoto(id) {
  return (await impl()).deleteTripPhoto(id)
}

// -------------------------------------------------------------- journals

export async function putJournal(journal) {
  return (await impl()).putJournal(journal)
}

export async function getJournal(id) {
  return (await impl()).getJournal(id)
}

export async function deleteJournal(id) {
  return (await impl()).deleteJournal(id)
}

export async function listJournals() {
  return (await impl()).listJournals()
}

// ----------------------------------------------------------------- trips

export async function addTrip(trip) {
  return (await impl()).addTrip(trip)
}

export async function getTrip(id) {
  return (await impl()).getTrip(id)
}

export async function updateTrip(trip) {
  return (await impl()).updateTrip(trip)
}

export async function listTrips() {
  return (await impl()).listTrips()
}

export async function deleteTrip(id) {
  return (await impl()).deleteTrip(id)
}

// ------------------------------------------------------------ trip items

export async function addTripItem(item) {
  return (await impl()).addTripItem(item)
}

export async function updateTripItem(item) {
  return (await impl()).updateTripItem(item)
}

export async function listTripItems(tripId) {
  return (await impl()).listTripItems(tripId)
}

export async function listAllTripItems() {
  return (await impl()).listAllTripItems()
}

export async function deleteTripItem(id) {
  return (await impl()).deleteTripItem(id)
}
