import { id, validateState, type State } from './data'

export type Photo = { id: string; full: Blob; thumb: Blob }
type Size = 'full' | 'thumb'
let opened: Promise<IDBDatabase> | undefined
function database() {
  if (!opened) {
    opened = new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open('dreamweaver.public.images', 1)
      r.onupgradeneeded = () => {
        r.result.createObjectStore('full')
        r.result.createObjectStore('thumb')
      }
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
    opened.catch(() => {
      opened = undefined
    })
  }
  return opened
}
export async function readPhoto(key: string, size: Size) {
  const db = await database()
  return new Promise<Blob>((resolve, reject) => {
    const req = db.transaction(size).objectStore(size).get(key)
    req.onsuccess = () => (req.result instanceof Blob ? resolve(req.result) : reject(Error('图片丢失')))
    req.onerror = () => reject(req.error)
  })
}
export async function storedImageIds() {
  const db = await database()
  const names = await Promise.all(
    ['full', 'thumb'].map(
      (size) =>
        new Promise<IDBValidKey[]>((ok, fail) => {
          const r = db.transaction(size).objectStore(size).getAllKeys()
          r.onsuccess = () => ok(r.result)
          r.onerror = () => fail(r.error)
        }),
    ),
  )
  return [...new Set(names.flat().filter((x): x is string => typeof x === 'string'))]
}
// A reload can abort an IndexedDB transaction after the note index was saved.
const pending = 'dreamweaver.public.images.cleanup.'
export async function removePhotos(before: State, after: State) {
  const keep = keys(after)
  const removed = [...keys(before)].filter((k) => !keep.has(k))
  if (!removed.length) return
  const job = pending + id()
  try {
    localStorage.setItem(job, JSON.stringify(removed))
  } catch {
    /* still try immediate cleanup */
  }
  await erase(removed)
  localStorage.removeItem(job)
}
export async function resumeCleanup(state: State) {
  const keep = keys(state)
  for (const job of Object.keys(localStorage).filter((k) => k.startsWith(pending))) {
    const keys: string[] = JSON.parse(localStorage.getItem(job) ?? '[]')
    await erase(keys.filter((k) => !keep.has(k)))
    localStorage.removeItem(job)
  }
}
async function erase(removed: string[]) {
  if (!removed.length) return
  const db = await database()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['full', 'thumb'], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    for (const key of removed) {
      tx.objectStore('full').delete(key)
      tx.objectStore('thumb').delete(key)
    }
  })
}
export async function storePhotos(photos: Photo[]) {
  if (!photos.length) return
  const db = await database()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['full', 'thumb'], 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    for (const p of photos) {
      tx.objectStore('full').put(p.full, p.id)
      tx.objectStore('thumb').put(p.thumb, p.id)
    }
  })
}
function scale(bitmap: ImageBitmap, edge: number) {
  const c = document.createElement('canvas')
  const ratio = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
  c.width = Math.max(1, Math.round(bitmap.width * ratio))
  c.height = Math.max(1, Math.round(bitmap.height * ratio))
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, c.width, c.height)
  return new Promise<Blob>((ok, fail) =>
    c.toBlob((blob) => (blob ? ok(blob) : fail(Error())), 'image/webp', edge > 320 ? 0.9 : 0.78),
  )
}
export async function preparePhoto(blob: Blob, restore = false): Promise<Photo> {
  if (!/^image\/(png|jpeg|webp|gif|avif|bmp)$/i.test(blob.type)) throw Error()
  const bitmap = await createImageBitmap(blob)
  try {
    const edge = Math.max(bitmap.width, bitmap.height)
    const long = edge >= Math.min(bitmap.width, bitmap.height) * 3
    const limit = long
      ? Math.min(16384, Math.floor(Math.sqrt(24000000 / (bitmap.width * bitmap.height)) * edge))
      : 2560
    if (restore && (edge > 16384 || bitmap.width * bitmap.height > 25000000)) throw Error()
    const full = restore ? blob : await scale(bitmap, limit)
    return { id: id(), full, thumb: await scale(bitmap, 320) }
  } finally {
    bitmap.close()
  }
}
export function asDataURL(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}
function keys(db: State) {
  return new Set(db.items.flatMap((i) => i.images ?? []))
}
export async function backupBlob(db: State) {
  // Encode one image at a time so the whole base64 archive needn't live in memory.
  const parts: BlobPart[] = [JSON.stringify(db).slice(0, -1), ',"photos":{']
  for (const key of keys(db)) {
    const data = await asDataURL(await readPhoto(key, 'full'))
    if (parts.length > 2) parts.push(',')
    parts.push(new Blob([JSON.stringify(key), ':', JSON.stringify(data)]))
  }
  return new Blob([...parts, '}}'], { type: 'application/json' })
}
export function parseBackup(raw: string) {
  const obj = JSON.parse(raw)
  const next = validateState(obj)
  const photos = keys(next)
  if (photos.size !== Object.keys(obj.photos ?? {}).length) throw Error()
  return {
    next,
    count: photos.size,
    async persist() {
      // Fresh keys prevent a broken import from changing any current image.
      const mapping = new Map<string, string>()
      const batch: Photo[] = []
      for (const key of photos) {
        const data = obj.photos[key]
        if (typeof data !== 'string' || !/^data:image\/(webp|png);base64,/.test(data)) throw Error()
        const bytes = atob(data.slice(data.indexOf(',') + 1))
        const blob = new Blob([Uint8Array.from(bytes, (c) => c.charCodeAt(0))], {
          type: data.slice(5, data.indexOf(';')),
        })
        const photo = await preparePhoto(blob, true)
        mapping.set(key, photo.id)
        batch.push(photo)
        delete obj.photos[key]
      }
      await storePhotos(batch)
      for (const item of next.items) if (item.images) item.images = item.images.map((k) => mapping.get(k)!)
      for (const folder of next.folders ?? []) if (folder.cover) folder.cover = mapping.get(folder.cover)
    },
  }
}

let temporary: Promise<IDBDatabase> | undefined
export async function draftPhoto(id: string, action: 'get' | 'put' | 'delete', photo?: Photo) {
  const db = await (temporary ??= new Promise<IDBDatabase>((ok, fail) => {
    const r = indexedDB.open('dreamweaver.public.pending', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('photos')
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fail(r.error)
  }))
  return new Promise<Photo>((ok, fail) => {
    const tx = db.transaction('photos', action === 'get' ? 'readonly' : 'readwrite')
    const s = tx.objectStore('photos')
    const r = action === 'put' ? s.put(photo, id) : action === 'get' ? s.get(id) : s.delete(id)
    tx.oncomplete = () => (action === 'get' && !r.result ? fail(Error()) : ok(r.result as Photo))
    tx.onabort = () => fail(tx.error)
  })
}
