import { reminderTime, summarize, type Draft, type Summary } from './reminders.ts'
import type { Platform, Copy } from './dispatch.ts'
export type Saved = Summary & { device: 'browser' | 'bridge' }
export type Input = Copy & { platform: Platform; remindAt: number | null; files: File[] }
let opening: Promise<IDBDatabase> | undefined
function database() {
  if (!opening)
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('dreamweaver.distribution.v2', 1)
      request.onupgradeneeded = () => {
        for (const store of ['drafts', 'files', 'index']) request.result.createObjectStore(store)
      }
      request.onerror = () => reject(Error('浏览器无法打开草稿箱，请检查站点存储设置'))
      request.onsuccess = () => resolve(request.result)
    })
  return opening
}
function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
async function put(fn: (tx: IDBTransaction) => void) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['drafts', 'files', 'index'], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(Error('草稿未保存，请检查浏览器空间或重试'))
    try {
      fn(tx)
    } catch (e) {
      tx.abort()
      reject(e)
    }
  })
}
function store(tx: IDBTransaction, d: Draft) {
  tx.objectStore('drafts').put(d, d.id)
  tx.objectStore('index').put(summarize(d), d.id)
}
export async function storeBrowser(items: Input[]) {
  await put((tx) => {
    const keys = new Map<File, string>()
    for (const item of items) {
      const files = item.files.map((file) => {
        if (!keys.has(file)) {
          const key = crypto.randomUUID()
          tx.objectStore('files').put(file, key)
          keys.set(file, key)
        }
        return { name: file.name, type: file.type, key: keys.get(file)! }
      })
      store(tx, {
        ...item,
        id: crypto.randomUUID(),
        created: new Date().toISOString(),
        done: false,
        remindAt: reminderTime(item.remindAt),
        files,
      })
    }
  })
}
export async function listBrowser(): Promise<Summary[]> {
  return result((await database()).transaction('index').objectStore('index').getAll())
}
export async function getBrowser<T>(table: 'drafts' | 'files', id: string): Promise<T> {
  const data = await result((await database()).transaction(table).objectStore(table).get(id))
  if (!data) throw Error('草稿或素材已不可用')
  return data
}
export type Edit = 'done' | 'reopen' | 'reschedule'
export async function changeBrowser(id: string, op: Edit, time: number | null) {
  const remindAt = op === 'reschedule' ? reminderTime(time) : null
  await put((tx) => {
    const request = tx.objectStore('drafts').get(id)
    request.onsuccess = () => {
      const current = request.result as Draft
      if (!current || (current.done && op === 'reschedule')) return tx.abort()
      store(tx, { ...current, done: op === 'done', remindAt })
    }
  })
}
