import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

/** 迁移落盘时的相对路径（Directory.Data 下） */
export function localAssetPath(assetId, mime) {
  return `assets/${assetId}${EXT_BY_MIME[String(mime || '').toLowerCase()] || '.png'}`
}

/** 把手账元素里的 assetId 解析成 WebView 可加载的 URL */
export async function resolveLocalAssetUrl(assetId, mime) {
  const { uri } = await Filesystem.getUri({
    path: localAssetPath(assetId, mime),
    directory: Directory.Data,
  })
  return Capacitor.convertFileSrc(uri)
}

/** 拆分 dataURL：返回 mime 与纯 base64 */
export function splitDataUrl(dataUrl) {
  const match = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(String(dataUrl || ''))
  if (!match) return { mime: '', base64: '' }
  return { mime: match[1] || '', base64: match[3] || '' }
}

/** base64 -> Uint8Array（用于 sha256 与字节数） */
export function base64ToBytes(base64) {
  const binary = atob(base64 || '')
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** 内容哈希，作为素材文件名与去重键 */
export async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
