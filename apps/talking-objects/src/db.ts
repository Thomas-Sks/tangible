/** Tiny IndexedDB key-value store (one object store per database). Data stays on this device. */
export function kv<T>(dbName: string) {
  const open = () => new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(dbName, 1)
    r.onupgradeneeded = () => r.result.createObjectStore("kv")
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  const run = async <R>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>) => {
    const db = await open()
    return new Promise<R>((resolve, reject) => {
      const q = fn(db.transaction("kv", mode).objectStore("kv"))
      q.onsuccess = () => resolve(q.result)
      q.onerror = () => reject(q.error)
    })
  }
  return {
    get: (k: string) => run<T | undefined>("readonly", (s) => s.get(k) as IDBRequest<T | undefined>),
    set: (k: string, v: T) => run("readwrite", (s) => s.put(v, k)),
    del: (k: string) => run("readwrite", (s) => s.delete(k)),
  }
}
