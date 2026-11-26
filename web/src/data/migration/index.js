import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { legacyBackupPayload, readLegacyRawStores } from './legacyReader'
import { runMigration } from './pipeline'

/** 迁移只写安卓本机 SQLite，网页端不出现入口 */
export function isLegacyMigrationAvailable() {
  return Capacitor.isNativePlatform()
}

/** 导出旧库完整备份：原生写到 Documents，网页端返回 JSON 供下载 */
export async function exportLegacyBackup() {
  const stores = await readLegacyRawStores()
  const exportedAt = new Date().toISOString()
  const filename = `travel-indexeddb-backup-${exportedAt.replace(/[:.]/g, '-')}.json`
  const json = JSON.stringify(legacyBackupPayload(stores, exportedAt))
  const path = Capacitor.isNativePlatform() ? await writeBackupFile(filename, json) : null
  return { filename, json, path }
}

/** 执行迁移（会自动先写备份）；重跑幂等，不删除旧 IndexedDB */
export async function runLegacyMigration() {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('旧数据迁移仅在安卓 App 内可用')
  }
  const { importLegacyData } = await import('../sqlite')
  return runMigration({
    readStores: readLegacyRawStores,
    writeBackup: async ({ filename, json }) => ({ path: await writeBackupFile(filename, json) }),
    writeAsset: writeAssetFile,
    importRows: importLegacyData,
  })
}

async function writeBackupFile(filename, json) {
  const path = `backups/${filename}`
  await Filesystem.writeFile({
    path,
    data: json,
    directory: Directory.Documents,
    encoding: Encoding.UTF8,
    recursive: true,
  })
  const { uri } = await Filesystem.getUri({ path, directory: Directory.Documents })
  return uri
}

async function writeAssetFile(image) {
  const path = `assets/${image.assetId}${image.ext}`
  try {
    await Filesystem.stat({ path, directory: Directory.Data })
    return { path, reused: true }
  } catch {
    // 文件不存在，继续写入
  }
  await Filesystem.writeFile({
    path,
    data: image.base64,
    directory: Directory.Data,
    recursive: true,
  })
  return { path, reused: false }
}
