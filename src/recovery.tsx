import { useState } from 'react'
import { key, item, post, validateState, type State } from './data'
import { asDataURL, readPhoto, backupBlob, storedImageIds } from './photos'

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export const jsonFile = (obj: unknown) => new Blob([JSON.stringify(obj)], { type: 'application/json' })
export function inspect(raw: string | null) {
  const issues: string[] = []
  const ids = new Set<string>()
  try {
    const data = JSON.parse(raw ?? '')
    if (!Array.isArray(data.items) || !Array.isArray(data.posts)) throw Error()
    for (const [field, kind, parser] of [
      ['items', '灵感', item],
      ['posts', '发布记录', post],
    ] as const) {
      const seen = new Set<string>()
      data[field] = data[field].filter((row: any, n: number) => {
        if (field === 'items' && Array.isArray(row?.images))
          for (const id of row.images) if (typeof id === 'string') ids.add(id)
        const result = parser.safeParse(row)
        if (!result.success || seen.has(row.id)) {
          issues.push(
            kind +
              '第 ' +
              (n + 1) +
              ' 条 · ' +
              (result.success ? '编号重复' : result.error.issues.map((e) => e.path.join('.')).join('、')) +
              ' · ' +
              String(row?.text ?? row?.title ?? '').slice(0, 60),
          )
          return false
        }
        seen.add(row.id)
        return true
      })
    }
    const kept = new Set(data.items.map((x: any) => x.id))
    let lost = 0
    for (const f of [data.flow, ...data.history])
      for (const k of ['refs', 'answers']) {
        const before = f[k].length
        f[k] = f[k].filter((id: string) => kept.has(id))
        lost += before - f[k].length
      }
    const next = validateState(data)
    return { issues, ids, next, lost }
  } catch {
    return { issues, ids, next: null, lost: 0 }
  }
}
export function Recovery({ raw }: { raw: string | null }) {
  const [{ issues, ids, next, lost }] = useState(() => inspect(raw))
  const [status, note] = useState('')
  const [ready, allow] = useState(false)
  async function salvage() {
    try {
      const photos: Record<string, string> = Object.create(null),
        missing: string[] = []
      let scanned = true
      try {
        for (const k of await storedImageIds()) ids.add(k)
      } catch {
        scanned = false
      }
      for (const id of ids) {
        try {
          photos[id] = await asDataURL(await readPhoto(id, 'full'))
        } catch {
          missing.push(id)
          try {
            photos[id] = await asDataURL(await readPhoto(id, 'thumb'))
          } catch {}
        }
      }
      download(jsonFile({ raw, photos, missing, issues }), '织梦者-原始数据与隔离记录-' + Date.now())
      note(
        '已请求导出原件。缺失大图 ' +
          missing.length +
          ' 张。请核对下载文件并妥善保管。' +
          (scanned ? '' : '图片库不可访问，无法确认图片是否完整。'),
      )
      allow(true)
    } catch {
      note('原件导出失败，未写入。')
    }
  }
  async function replace(next: State) {
    try {
      await backupBlob(next)
      if (!confirm('请确认原件已下载。用隔离后的副本替换索引？异常记录留在原件内，原图不删除。')) return
      if (localStorage.getItem(key) !== raw) throw Error()
      localStorage.setItem(key, JSON.stringify(next))
      location.reload()
    } catch {
      note('图片不完整、原库有变动或无法写入，未替换。')
    }
  }
  return (
    <main className="recovery">
      <article>
        <h1>只读恢复</h1>
        <section>
          <p className="bad">本地数据未能通过校验。已暂停写入和普通备份，原存储未改动。</p>
          {raw === null ? (
            <p>无法读取原件，请检查浏览器存储权限。</p>
          ) : (
            <>
              <p>原件会包含此库内所有可读取的图片和自留文字，请妥善保管。</p>
              <button className="primary" onClick={salvage}>
                导出原始数据及可读图片
              </button>
              {issues.map((s, i) => (
                <p key={i}>{s}</p>
              ))}
              {next ? (
                <>
                  <p>
                    可恢复 {next.items.length} 条灵感、{next.posts.length} 条发布记录、{next.history.length}{' '}
                    份历史稿。隔离 {issues.length} 条，解除 {lost} 个失效引用，保留正文。
                  </p>
                  <details>
                    <summary>核对副本、图片数和草稿</summary>
                    <pre>{JSON.stringify(next, null, 2)}</pre>
                  </details>
                  <button
                    disabled={!ready}
                    onClick={async () => {
                      try {
                        download(await backupBlob(next), '织梦者-隔离后副本')
                      } catch {
                        note('副本缺少图片，请保留原始数据。')
                      }
                    }}
                  >
                    下载隔离后副本
                  </button>
                  <button disabled={!ready} onClick={() => replace(next)}>
                    确认隔离并替换
                  </button>
                </>
              ) : (
                <p>无法安全拆分此索引，请先导出原件，修复格式后再恢复。</p>
              )}
            </>
          )}
          <p role="status">{status}</p>
          <button onClick={() => location.reload()}>重新读取</button>
        </section>
      </article>
    </main>
  )
}
