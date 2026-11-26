import { buildMigrationPlan } from './convert'

/**
 * 迁移流水线：读旧库 -> 先写完整备份 -> 转换 -> 写图片 -> 写新库。
 * 所有外部能力通过驱动注入，便于在 Node 里用模拟驱动跑通完整流程。
 */
export async function runMigration({ readStores, writeBackup, writeAsset, importRows, now }) {
  if (!readStores || !writeBackup || !writeAsset || !importRows) {
    throw new Error('迁移缺少驱动：readStores / writeBackup / writeAsset / importRows')
  }
  const startedMs = now ?? Date.now()
  const startedAt = new Date(startedMs).toISOString()
  const stores = await readStores()

  // 1) 迁移前先落完整备份（5 个 store 原样，含 base64）
  const filename = `travel-indexeddb-backup-${startedAt.replace(/[:.]/g, '-')}.json`
  const backupPayload = {
    format: 'travel-indexeddb-backup',
    version: 1,
    exportedAt: startedAt,
    stores,
  }
  const savedBackup = await writeBackup({ filename, json: JSON.stringify(backupPayload) })

  // 2) 纯转换（确定性 UUID、字段转换、图片抽取）
  const plan = await buildMigrationPlan(stores, { now: startedMs })

  // 3) 图片落盘（按 sha256 命名，已存在则复用）
  const images = {
    total: plan.images.length,
    elements: plan.stats.imageElements,
    written: 0,
    reused: 0,
    failed: [],
  }
  for (const image of plan.images) {
    try {
      const result = await writeAsset(image)
      if (result?.reused) images.reused += 1
      else images.written += 1
    } catch (error) {
      images.failed.push({ assetId: image.assetId, reason: String(error?.message || error) })
    }
  }

  // 4) 写 SQLite（ON CONFLICT DO NOTHING，重跑不覆盖已有数据）
  const imported = await importRows(plan.rows)

  return {
    startedAt,
    finishedAt: new Date(now ?? Date.now()).toISOString(),
    backup: { filename, path: savedBackup?.path ?? null },
    source: plan.stats.sourceCounts,
    imported,
    missingCoords: plan.stats.missingCoords,
    unresolvedRefs: plan.stats.unresolvedRefs,
    images,
    failedEntries: plan.stats.failedEntries,
  }
}
