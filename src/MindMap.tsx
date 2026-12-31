import { useMemo, useState } from 'react'
import { ArrowRight, Network, ExternalLink } from 'lucide-react'
import { tags, clip, novelStart, scriptStart, type Item } from './data'
import { terms } from './connect'
import { useVisible } from './features'
import { Gallery, Picture } from './photos-ui'
import type { Props } from './common'

export function linksIn(text: string) {
  const urls = text.match(/https?:\/\/[^\s<>"，。！？、；]+/gi) ?? []
  return [...new Set(urls.map((s) => s.replace(/[.)）】」]+$/u, '')))].filter((s) => {
    try {
      const u = new URL(s)
      return !!u.hostname && !u.username && !u.password
    } catch {
      return false
    }
  })
}
export function Sources({ text }: { text: string }) {
  return (
    <>
      {linksIn(text).map((url) => (
        <a className="note-source" href={url} target="_blank" rel="noreferrer" key={url}>
          <ExternalLink />
          {new URL(url).hostname} · 打开原链接
        </a>
      ))}
    </>
  )
}
const title = (i: Item) =>
  clip(i.text.replace(/https?:\/\/\S+/gi, '').trim() || linksIn(i.text)[0] || i.text, 36)
function keys(i: Item) {
  const text = i.text === '图片灵感' ? '' : i.text.replace(/https?:\/\/\S+/gi, '')
  return new Set([
    ...tags(i).map((t) => '#' + t.toLowerCase()),
    ...linksIn(i.text).map((u) => new URL(u).hostname),
    ...terms(text),
  ])
}
// Keep every note reachable, even if it has no shared keywords or image description.
function branches(items: Item[], root: Item) {
  const center = keys(root)
  return items
    .filter((i) => i !== root)
    .map((item) => {
      const shared = [...keys(item)].filter((k) => center.has(k))
      const score = shared.reduce((sum, k) => sum + (k.startsWith('#') ? 10 : 1), 0)
      const labels: string[] = []
      for (const word of shared) {
        const prev = labels.at(-1)
        if (
          prev &&
          /^[一-龥]+$/.test(prev) &&
          prev.endsWith(word[0]) &&
          root.text.includes(prev + word.slice(1)) &&
          item.text.includes(prev + word.slice(1))
        ) {
          labels[labels.length - 1] = prev + word.slice(1)
        } else labels.push(word)
      }
      const reason =
        labels.slice(0, 3).join(' · ') ||
        (item.kind === root.kind
          ? '同类 · ' + item.kind
          : item.date === root.date
            ? '同一天记录'
            : '其他素材')
      return { item, reason, score }
    })
    .sort((a, b) => b.score - a.score)
}

export function MindMap({
  items,
  start,
  edit,
}: {
  items: Item[]
  start: Props['start']
  edit: (i: Item) => void
}) {
  const show = useVisible()
  const [focus, choose] = useState('')
  const [selected, pick] = useState<string[]>([])
  const [limit, more] = useState(6)
  const root = items.find((i) => i.id === focus) ?? items[0]
  const nodes = useMemo(() => (root ? branches(items, root) : []), [items, root])
  const group = items.filter((i) => selected.includes(i.id))
  const ids = group.map((i) => i.id)
  function check(i: Item) {
    const checked = ids.includes(i.id)
    return (
      <label className="mind-check">
        <input
          type="checkbox"
          checked={checked}
          aria-label={'选用 ' + title(i)}
          disabled={!checked && group.length >= 3}
          onChange={() => pick(checked ? ids.filter((id) => id !== i.id) : [...ids, i.id])}
        />
        {checked ? '已选' : '选用'}
      </label>
    )
  }
  return (
    <section className="mind-map" aria-label="灵感思维导图">
      <div className="row">
        <h2>
          <Network />
          思维导图
        </h2>
        <small>当前筛选 · {items.length} 条素材</small>
      </div>
      {!root ? (
        <p>还没有匹配的素材。添加截图、链接或随手记，给相关素材加上相同的标签。</p>
      ) : (
        <>
          <small>
            点分支切换中心。按标签、文字和来源域名在本地关联，图片可补充说明。勾选 1–3 条带入写作。
          </small>
          <div className="mind-tree">
            <div className="mind-center">
              <small>
                中心素材 · {root.date} · {root.level}
              </small>
              <p className="raw">{root.text}</p>
              <Sources text={root.text} />
              <Gallery key={root.id} images={root.images} />
              <div className="row">
                {check(root)}
                <button className="link" onClick={() => edit(root)}>
                  编辑素材
                </button>
              </div>
            </div>
            <div className="mind-branches">
              {!nodes.length && <small>再存一条素材，这里就会长出分支。</small>}
              {nodes.slice(0, limit).map(({ item, reason }) => (
                <div className="mind-node" key={item.id}>
                  <button
                    onClick={() => {
                      choose(item.id)
                      more(6)
                    }}
                    aria-label={'查看关联 ' + title(item)}
                  >
                    {item.images?.length ? <Picture src={item.images[0]} /> : null}
                    <span>
                      <small>{reason}</small>
                      {title(item)}
                    </span>
                  </button>
                  {check(item)}
                </div>
              ))}
              {nodes.length > limit && <button onClick={() => more(limit + 6)}>再看更多素材</button>}
            </div>
          </div>
          <div className="row mind-use">
            <b>已选 {group.length} / 3</b>
            {group.map((i) => (
              <button
                key={i.id}
                onClick={() => pick(ids.filter((id) => id !== i.id))}
                aria-label={'移除选择 ' + title(i)}
              >
                {clip(title(i), 10)} ×
              </button>
            ))}
            {show('tweet') && (
              <button
                className="primary"
                disabled={!group.length}
                onClick={() => start(3, ids, '这些素材里，哪个细节值得先讲？')}
              >
                带入推文 <ArrowRight />
              </button>
            )}
            {show('novel') && (
              <button disabled={!group.length} onClick={() => start(novelStart, ids)}>
                带入小说
              </button>
            )}
            {show('script') && (
              <button disabled={!group.length} onClick={() => start(scriptStart, ids)}>
                带入剧本
              </button>
            )}
            {!show('tweet') && !show('novel') && !show('script') && (
              <small>在管理功能中开启写作工作台，即可带入素材。</small>
            )}
          </div>
        </>
      )}
    </section>
  )
}
