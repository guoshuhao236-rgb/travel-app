// 以只读方式读取旧 IndexedDB 的原始数据（不修改、不删除旧库）。

const DB_NAME = 'travel'
const STORE_NAMES = ['visits', 'photos', 'journals', 'trips', 'trip_items']

function emptyStores() {
  return { visits: [], photos: [], journals: [], trips: [], trip_items: [] }
}

export function readLegacyRawStores() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const names = STORE_NAMES.filter((name) => db.objectStoreNames.contains(name))
      if (names.length === 0) {
        db.close()
        resolve(emptyStores())
        return
      }
      const stores = emptyStores()
      const tx = db.transaction(names, 'readonly')
      for (const name of names) {
        const read = tx.objectStore(name).getAll()
        read.onsuccess = () => {
          stores[name] = read.result || []
        }
      }
      tx.oncomplete = () => {
        db.close()
        resolve(stores)
      }
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    }
  })
}

export function legacyBackupPayload(stores, exportedAt) {
  return {
    format: 'travel-indexeddb-backup',
    version: 1,
    exportedAt,
    stores,
  }
}
