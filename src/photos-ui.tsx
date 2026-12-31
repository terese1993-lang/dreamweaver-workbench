import { useState, useEffect, useRef, type ReactNode } from 'react'
import { ImagePlus, X, ChevronLeft, ChevronRight } from 'lucide-react'
import { download, jsonFile } from './recovery'
import { asDataURL, draftPhoto, readPhoto, preparePhoto, storePhotos, type Photo } from './photos'

export function Modal({
  children,
  close,
  label,
  className = '',
}: {
  children: ReactNode
  close: () => void
  label: string
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    const opener = document.activeElement as HTMLElement
    el.showModal()
    el.querySelector<HTMLInputElement>('[aria-label="文件夹名称"]')?.focus()
    return () => {
      el.close()
      opener?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      className={'dw-dialog ' + className}
      aria-label={label}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div>{children}</div>
    </dialog>
  )
}
export function Picture({ src, big = false }: { src: string | Blob; big?: boolean }) {
  const [url, set] = useState('')
  useEffect(() => {
    let active = true,
      object = ''
    set('')
    Promise.resolve(typeof src === 'string' ? readPhoto(src, big ? 'full' : 'thumb') : src)
      .then((blob) => {
        if (active) {
          object = URL.createObjectURL(blob)
          set(object)
        }
      })
      .catch(() => {
        if (active) set('error')
      })
    return () => {
      active = false
      if (object) URL.revokeObjectURL(object)
    }
  }, [src, big])
  return url && url !== 'error' ? (
    <img
      draggable={false}
      loading={big ? 'eager' : 'lazy'}
      src={url}
      alt={big ? '灵感大图' : '灵感缩略图'}
      decoding="async"
    />
  ) : (
    <small>{url ? '图片缺失' : '载入中'}</small>
  )
}
export function Gallery({
  images = [],
  remove,
}: {
  images?: (string | Photo)[]
  remove?: (i: number) => void
}) {
  const [index, view] = useState<number | null>(null)
  const [zoom, resize] = useState(1)
  if (!images.length) return null
  const current = index === null ? null : images[index]
  function step(n: number) {
    resize(1)
    view((v) => ((v ?? 0) + images.length + n) % images.length)
  }
  const close = () => {
    resize(1)
    view(null)
  }
  return (
    <>
      <div className="gallery">
        {images.map((p, k) => (
          <div key={typeof p === 'string' ? p : p.id}>
            <button
              type="button"
              className="snapshot"
              aria-label={'查看图片 ' + (k + 1)}
              onClick={() => view(k)}
            >
              <Picture src={typeof p === 'string' ? p : p.thumb} />
            </button>
            {remove && (
              <button className="discard" aria-label={'移除图片 ' + (k + 1)} onClick={() => remove(k)}>
                <X />
              </button>
            )}
          </div>
        ))}
      </div>
      {current && index !== null && (
        <Modal label="查看大图" className="viewer" close={close}>
          <div
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') step(-1)
              if (e.key === 'ArrowRight') step(1)
            }}
          >
            <div className="row">
              <strong>灵感图片</strong>
              <small>
                {index + 1} / {images.length}
              </small>
              <span className="spacer" />
              {images.length > 1 && (
                <>
                  <button aria-label="上一张" onClick={() => step(-1)}>
                    <ChevronLeft />
                  </button>
                  <button aria-label="下一张" onClick={() => step(1)}>
                    <ChevronRight />
                  </button>
                </>
              )}
              <button aria-label="关闭大图" onClick={close}>
                <X />
              </button>
            </div>
            <div className="row zoom">
              <button onClick={() => resize(1)}>按宽阅读</button>
              <button onClick={() => resize(Math.max(0.5, zoom - 0.5))} aria-label="缩小">
                −
              </button>
              <small>{zoom * 100}%</small>
              <button onClick={() => resize(Math.min(5, zoom + 0.5))} aria-label="放大">
                ＋
              </button>
              <button
                onClick={async () => {
                  const url = URL.createObjectURL(
                    typeof current === 'string' ? await readPhoto(current, 'full') : current.full,
                  )
                  const a = document.createElement('a')
                  a.href = url
                  a.download = '灵感-' + (index + 1) + '.webp'
                  a.click()
                  setTimeout(() => URL.revokeObjectURL(url), 5000)
                }}
              >
                保存高清图
              </button>
            </div>
            <div className="reader" key={index}>
              <div style={{ width: zoom * 100 + '%' }}>
                <Picture key={index} src={typeof current === 'string' ? current : current.full} big />
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

export function useImages(
  active: boolean,
  onAdd: () => void,
  say: (s: string) => void,
  scope = 'dwp.quick.photos',
) {
  const [photos, set] = useState<Photo[]>([])
  const [busy, wait] = useState(false)
  const [progress, report] = useState('')
  const [drag, hover] = useState(false)
  const slot = scope
  const locked = useRef(false)
  const queue = useRef<File[]>([])
  const [failed, bad] = useState<File[]>([])
  const [error, problem] = useState('')
  const [saving, lock] = useState(false)
  const [restoring, restore] = useState(true)
  const pending = useRef<string[]>([])
  function remember(ids: string[]) {
    pending.current = ids
    try {
      if (ids.length) sessionStorage.setItem(slot, JSON.stringify(ids))
      else sessionStorage.removeItem(slot)
    } catch {
      problem('浏览器无法暂存图片，请勿刷新。')
    }
  }
  useEffect(() => {
    let active = true
    async function load() {
      try {
        const ids: string[] = JSON.parse(sessionStorage.getItem(slot) ?? '[]')
        const restored = await Promise.all(ids.map((k) => draftPhoto(k, 'get')))
        if (active) {
          pending.current = ids
          set(restored)
        }
      } catch {
        problem('暂存图片读取失败，请核对后重新添加。')
      } finally {
        if (active) restore(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])
  function removePhotos(keys: string[]) {
    remember(pending.current.filter((k) => !keys.includes(k)))
    keys.forEach((k) => void draftPhoto(k, 'delete').catch(() => {}))
    set((prev) => prev.filter((p) => !keys.includes(p.id)))
  }
  function clear() {
    removePhotos(photos.map((p) => p.id))
    bad([])
    problem('')
  }
  async function add(files: FileList | File[] | null) {
    if (!files?.length) return
    if (saving || restoring) {
      say('正在保存或恢复，请稍后再添加图片')
      return
    }
    queue.current.push(...Array.from(files))
    if (locked.current) return
    locked.current = true
    wait(true)
    onAdd()
    let n = 0
    while (queue.current.length) {
      const file = queue.current.shift()!
      n++
      report('正在处理 ' + n + ' / ' + (n + queue.current.length))
      try {
        const photo = await preparePhoto(file)
        try {
          await draftPhoto(photo.id, 'put', photo)
          remember([...pending.current, photo.id])
        } catch {
          problem('无法暂存图片，请勿刷新，保存前请保留原图。')
        }
        set((prev) => [...prev, photo])
      } catch {
        bad((prev) => [...prev, file])
      }
    }
    report('')
    wait(false)
    locked.current = false
  }
  useEffect(() => {
    if (!active) return
    function paste(e: ClipboardEvent) {
      if (document.querySelector('dialog[open]') || !e.clipboardData?.files.length) return
      e.preventDefault()
      void add(e.clipboardData.files)
    }
    function dragOver(e: DragEvent) {
      if (!e.dataTransfer?.types.includes('Files')) return
      e.preventDefault()
      hover(true)
    }
    function leave(e: DragEvent) {
      if (!e.relatedTarget) hover(false)
    }
    function drop(e: DragEvent) {
      if (!e.dataTransfer?.files.length) return
      e.preventDefault()
      hover(false)
      if (!document.querySelector('dialog[open]')) void add(e.dataTransfer.files)
    }
    window.addEventListener('paste', paste)
    window.addEventListener('dragover', dragOver)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('paste', paste)
      window.removeEventListener('dragover', dragOver)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  })
  async function commit(save: (ids: string[]) => void | boolean) {
    if (locked.current || restoring || failed.length) return false
    locked.current = true
    lock(true)
    wait(true)
    try {
      if (photos.length) await storePhotos(photos)
      if (save(photos.map((p) => p.id)) === false) return false
      clear()
      return true
    } catch {
      problem('未保存，请检查图片存储权限和剩余空间，再点保存重试。')
      return false
    } finally {
      wait(false)
      lock(false)
      locked.current = false
    }
  }
  return {
    busy: busy || restoring || !!failed.length,
    processing: busy || restoring,
    add,
    commit,
    has: !!photos.length,
    clear,
    input: (
      <>
        <label className={'upload-zone' + (drag ? ' dragging' : '')}>
          <ImagePlus />
          {busy ? progress || '正在保存…' : '添加图片'}
          <small>
            {photos.length && !busy
              ? '已选 ' + photos.length + ' 张 · 保存后入库'
              : '拖入或 Ctrl+V 粘贴 · 长图高清保存，占用空间较多'}
          </small>
          <input
            type="file"
            hidden
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"
            aria-label="选择本地图片"
            disabled={saving || restoring}
            onChange={(e) => {
              void add(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
        {error && (
          <div role="alert" className="bad">
            {error}
            {!!photos.length && (
              <button
                onClick={async () => {
                  try {
                    const text = document.querySelector<HTMLTextAreaElement>(
                      '[aria-label="素材原话"],[aria-label="随手记"]',
                    )?.value
                    const images = await Promise.all(photos.map((p) => asDataURL(p.full)))
                    download(jsonFile({ text, images }), '织梦者-临时图片和原话')
                  } catch {
                    say('临时图片导出失败，请保留原文件')
                  }
                }}
              >
                导出待存图片和原话
              </button>
            )}
          </div>
        )}
        {!!failed.length && (
          <div role="alert">
            未能读取 {failed.map((f) => f.name).join('、')}{' '}
            <button
              disabled={busy}
              onClick={() => {
                bad([])
                void add(failed)
              }}
            >
              重试失败图片
            </button>
            <button onClick={() => bad([])}>跳过失败图片</button>
          </div>
        )}
      </>
    ),
    preview: <Gallery images={photos} remove={busy ? undefined : (k) => removePhotos([photos[k].id])} />,
  }
}
