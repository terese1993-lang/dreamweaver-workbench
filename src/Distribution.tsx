import { DraftCard, useAlerts } from './DraftShelf'
import { ordered, reminderTime, localTime, type Draft, type Summary } from './reminders.ts'
import {
  getBrowser,
  storeBrowser,
  changeBrowser,
  listBrowser,
  type Edit,
  type Saved,
  type Input,
} from './draft-store.ts'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Share2, X, Copy as CopyIcon, Paperclip, Bell, ListChecks, Link2, Archive } from 'lucide-react'
import { adapt, channels, ids, renderCopy, mediaIssue, type Platform, type Copy } from './dispatch.ts'
import './distribution.css'

const local = location.hostname === '127.0.0.1' && ['4176', '4186'].includes(location.port)
const address = 'http://127.0.0.1:4196'
const states = {
  unknown: '未检测',
  checking: '检测中',
  online: '已登录',
  login: '需登录',
  verify: '需验证',
  error: '需检查',
}
type State = { state: keyof typeof states; message: string; time?: string }
type Status = { mode: string; drafts: Summary[]; accounts: Record<Platform, State> }
type Edition = Copy & { files: File[] }
function versions(text: string) {
  return Object.fromEntries(ids.map((p) => [p, { ...adapt(text, p), files: [] as File[] }])) as Record<
    Platform,
    Edition
  >
}
const uploads = new WeakMap<File, string>()
let session = ''
async function call(body: object, path = '/api') {
  const file = body instanceof File ? body : null
  const r = await fetch(address + path, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers: {
      'Content-Type': file?.type || 'application/json',
      'X-Weaver': session || 'desktop',
      ...(file ? { 'X-Name': encodeURIComponent(file.name) } : {}),
    },
    body: file || JSON.stringify(body),
    signal: AbortSignal.timeout(file ? 240000 : 5000),
  })
  if (r.headers.get('content-type') === 'application/octet-stream') return r.blob()
  const data = await r.json()
  if (data.error) throw Error(data.error)
  return data
}
export function Distribution({ draft }: { draft: string }) {
  const [open, setOpen] = useState(false)
  const [original, setOriginal] = useState(''),
    [source, setSource] = useState('')
  const [edition, setEdition] = useState(() => versions(''))
  const [active, select] = useState<Platform>('x')
  const [targets, setTargets] = useState<Platform[]>(['x'])
  const [history, showHistory] = useState(false)
  const [bridge, update] = useState<Status | null>(null)
  const [notice, tell] = useState(''),
    [busy, lock] = useState(false)
  const [code, setCode] = useState(''),
    [pairing, pair] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [editing, edit] = useState(false)

  const [when, setWhen] = useState('')
  const [saved, cache] = useState<Summary[]>([])
  const [problem, warn] = useState('')
  const jobs = ordered([
    ...saved.map((d) => ({ ...d, device: 'browser' as const })),
    ...(bridge?.drafts || []).map((d) => ({ ...d, device: 'bridge' as const })),
  ]) as Saved[]
  const alerts = useAlerts(jobs, () => {
    launch()
    switchTab(true)
  })
  const current = edition[active]
  function change(patch: Partial<Edition>) {
    setEdition((s) => ({ ...s, [active]: { ...s[active], ...patch } }))
    tell('')
  }
  function launch() {
    if (original !== draft) {
      setWhen('')
      setTargets(['x'])
      select('x')
      setOriginal(draft)
      setSource(draft)
      setEdition(versions(draft))
    }
    tell('')
    setOpen(true)
    edit(!draft.trim() && (original !== draft || !source.trim()))
    showHistory(false)
  }
  useEffect(() => {
    function trigger() {
      launch()
    }
    window.addEventListener('weaver-distribute', trigger)
    return () => window.removeEventListener('weaver-distribute', trigger)
  })

  const sequence = useRef(0)
  async function refresh() {
    const n = ++sequence.current
    const shelf = listBrowser()
      .then((v) => {
        if (n === sequence.current) {
          cache(v)
          warn('')
        }
      })
      .catch(() => {
        if (n === sequence.current) warn('浏览器草稿箱不可用，请检查存储空间')
      })
    if (local || session) {
      try {
        const next: Status = await call({ op: 'status' })
        if (n === sequence.current) update(next.mode === 'drafts' ? next : null)
      } catch {
        if (n === sequence.current) update(null)
      }
    }
    await shelf
  }
  useEffect(() => {
    if (open) dialog.current?.showModal()
    void refresh()
    const timer = setInterval(refresh, open ? 4000 : 30000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
      sequence.current++
    }
  }, [open])
  async function act(fn: () => Promise<void>) {
    if (busy) return
    lock(true)
    tell('')
    try {
      await fn()
    } catch (e) {
      tell(
        e instanceof Error && /^[\u4e00-\u9fff]/.test(e.message)
          ? e.message
          : '操作未完成，请检查本机连接和浏览器存储',
      )
    } finally {
      lock(false)
    }
  }
  function action(op: string, data: object = {}) {
    void act(async () => update(await call({ op, ...data })))
  }
  function switchTab(value: boolean) {
    showHistory(value)
    tell('')
    box.current?.scrollTo(0, 0)
  }

  function schedule(value: string) {
    setWhen(value)
    tell('')
  }
  async function saveDrafts() {
    const remindAt = when ? reminderTime(new Date(when).getTime()) : null
    const items: Input[] = targets.map((platform) => ({ ...edition[platform], platform, remindAt }))
    for (const item of items) {
      if (!item.body.trim() && !item.title.trim()) {
        select(item.platform)
        throw Error('请先填写' + channels[item.platform].name + '标题或正文')
      }
      if (item.files.length > 9 || item.files.some((f) => f.size > 512 * 1024 * 1024 || !f.size))
        throw Error('每版最多预存九个附件，单件需非空且不超过 512 MB')
    }
    if (bridge) {
      const records = []
      for (const { files, ...rest } of items) {
        const keys = []
        for (const file of files) {
          let key = uploads.get(file)
          if (!key) {
            tell('正在预存附件 · ' + file.name)
            key = (await call(file, '/media')).key as string
            uploads.set(file, key)
          }
          keys.push(key)
        }
        records.push({ ...rest, files: keys })
      }
      update(await call({ op: 'saveDrafts', items: records }))
    } else await storeBrowser(items)
    await refresh()
    setWhen('')
    switchTab(true)
    tell(
      '已预存 ' +
        targets.length +
        ' 篇草稿' +
        (remindAt ? '，将在 ' + localTime(remindAt).replace('T', ' ') + ' 提醒' : '，可逐篇设置提醒'),
    )
  }
  async function modify(item: Saved, op: Edit, remindAt: number | null = null) {
    if (item.device === 'browser') await changeBrowser(item.id, op, remindAt)
    else update(await call({ op, id: item.id, remindAt }))
    await refresh()
    tell(
      op === 'done'
        ? '已更新记录，未向平台发送内容'
        : op === 'reopen'
          ? '已移回草稿箱'
          : remindAt
            ? '提醒已更新'
            : '提醒已取消，草稿仍保留',
    )
  }
  async function read(item: Saved): Promise<Draft> {
    return item.device === 'bridge'
      ? (await call({ op: 'read', id: item.id })).draft
      : getBrowser<Draft>('drafts', item.id)
  }
  async function asset(item: Saved, key: string): Promise<Blob> {
    return item.device === 'bridge' ? call({ op: 'asset', id: item.id, key }) : getBrowser<File>('files', key)
  }
  async function revise(item: Saved) {
    if (!confirm('将用这篇草稿重新生成四版，替换编辑区未预存的修改。草稿箱里的原件会保留。继续吗？')) return
    const d = await read(item)
    const files = await Promise.all(
      d.files.map(async (f) => new File([await asset(item, f.key)], f.name, { type: f.type })),
    )
    const text = renderCopy(d.platform, d)
    const next = versions(text)
    next[d.platform] = { title: d.title, body: d.body, tags: d.tags, files }
    setOriginal(draft)
    setSource(text)
    setEdition(next)
    edit(false)
    select(d.platform)
    setTargets([d.platform])
    setWhen('')
    switchTab(false)
  }
  function generate() {
    const next = versions(source)
    ids.forEach((p) => (next[p].files = edition[p].files))
    setEdition(next)
    edit(false)
    tell('已从原稿生成四版，附件保持不变')
  }
  const issue = mediaIssue(
    active,
    current.files.map((f) => f.type),
  )
  const text = renderCopy(active, current)
  return (
    <>
      <button
        type="button"
        className="dw-launch"
        aria-label="发布中心"
        title="草稿预存与分发提醒"
        onClick={launch}
      >
        <Share2 />
        <span>发布中心</span>
      </button>
      {!open &&
        alerts.waiting.length > 0 &&
        createPortal(
          <button
            type="button"
            className="dw-alert"
            onClick={() => {
              launch()
              switchTab(true)
            }}
          >
            <Bell />
            分发提醒 · {alerts.waiting.length} 篇草稿到点了，查看草稿
          </button>,
          document.body,
        )}
      {open &&
        createPortal(
          <dialog
            className="dw-dist"
            ref={dialog}
            onClose={() => {
              setOpen(false)
              pair(false)
              setCode('')
            }}
            aria-label="草稿与提醒"
          >
            <div className="dd-top">
              <div className="dd-brand">
                <Share2 />
                发布中心
              </div>
              <button className="dd-status" data-on={!!bridge} onClick={() => pair(!pairing)}>
                <Link2 />
                {bridge ? '本机桥已连接' : local ? '检查本机桥' : '连接本机桥'}
              </button>
              <button aria-label="关闭发布中心" onClick={() => dialog.current?.close()}>
                <X />
              </button>
            </div>
            <div className="dd-tabs">
              <button aria-pressed={!history} onClick={() => switchTab(false)}>
                预存草稿
              </button>
              <button aria-pressed={history} onClick={() => switchTab(true)}>
                草稿箱 {jobs.length || ''}
                {alerts.waiting.length > 0 ? ' · ' + alerts.waiting.length + ' 篇到点' : ''}
              </button>
            </div>
            <div className="dd-scroll" ref={box}>
              {pairing && (
                <div className="dd-note">
                  {local ? (
                    <>
                      <span>
                        只向自己的织梦者 Pages
                        页面提供配对码。配对后可读取本机草稿和附件、设置提醒、打开登录页，授权 8 小时。
                      </span>
                      <button onClick={() => act(async () => setCode((await call({}, '/pair')).code))}>
                        生成一次性配对码
                      </button>
                      {code && (
                        <button
                          onClick={() =>
                            act(async () => {
                              await navigator.clipboard.writeText(code)
                              tell('配对码已复制，两分钟内有效')
                            })
                          }
                        >
                          复制配对码
                        </button>
                      )}
                      <button
                        onClick={() =>
                          act(async () => {
                            await call({ op: 'revoke' })
                            setCode('')
                            tell('已断开所有网页配对')
                          })
                        }
                      >
                        撤销网页授权
                      </button>
                    </>
                  ) : (
                    <>
                      <span>先启动本机版，在发布中心点「本机桥已连接」生成配对码。配对只在本页保留。</span>
                      <input
                        type="password"
                        aria-label="配对码"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="粘贴本机配对码"
                      />
                      <button
                        onClick={() =>
                          act(async () => {
                            session = (await call({ code: code.trim() }, '/pair')).key
                            setCode('')
                            pair(false)
                            await refresh()
                          })
                        }
                      >
                        配对
                      </button>
                      {session && (
                        <button
                          onClick={() => {
                            session = ''
                            sequence.current++
                            update(null)
                            pair(false)
                          }}
                        >
                          断开
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
              {problem && <div className="dd-note">{problem}</div>}
              {history ? (
                <div className="dd-history">
                  <div className="dd-note">
                    <span>
                      工作台打开时到点提醒，错过会在下次打开时补提醒。关闭网页后也想收到提醒，可导出并导入系统日历。
                    </span>
                    <button onClick={() => act(alerts.toggle)}>
                      {alerts.allowed ? '关闭桌面通知' : '开启桌面通知'}
                    </button>
                  </div>
                  {!jobs.length && (
                    <div className="dd-empty">
                      <ListChecks />
                      还没有预存草稿
                    </div>
                  )}
                  {jobs.map((j) => (
                    <DraftCard
                      key={j.id}
                      item={j}
                      now={alerts.now}
                      busy={busy}
                      act={act}
                      tell={tell}
                      read={read}
                      asset={asset}
                      update={modify}
                      revise={revise}
                    />
                  ))}
                </div>
              ) : (
                <div className="dd-grid">
                  <div className="dd-side">
                    <div className="dd-line">
                      <strong>勾选预存平台</strong>
                      <button onClick={() => setTargets(targets.length === 4 ? [] : [...ids])}>
                        {targets.length === 4 ? '清空' : '全选'}
                      </button>
                    </div>
                    {ids.map((p) => {
                      const acc = bridge?.accounts[p]
                      return (
                        <div key={p} className="dd-channel" data-active={p === active}>
                          <div>
                            <input
                              type="checkbox"
                              aria-label={'预存到' + channels[p].name}
                              checked={targets.includes(p)}
                              onChange={(e) => {
                                setTargets(
                                  e.target.checked ? [...targets, p] : targets.filter((t) => t !== p),
                                )
                                if (e.target.checked) select(p)
                              }}
                            />
                            <button
                              onClick={() => {
                                select(p)
                                tell('')
                              }}
                              aria-pressed={active === p}
                            >
                              <i className={'dd-' + p}>{{ x: '𝕏', xhs: '红', dy: '♪', zh: '知' }[p]}</i>
                              {channels[p].name}
                            </button>
                          </div>
                          {acc ? (
                            <>
                              <small data-state={acc.state} title={acc.time}>
                                {states[acc.state]}
                                {acc.time
                                  ? ' · ' +
                                    new Date(acc.time).toLocaleTimeString([], {
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })
                                  : ''}
                              </small>
                              <div>
                                <button
                                  disabled={busy || acc.state === 'checking'}
                                  onClick={() => action('login', { platform: p })}
                                >
                                  登录
                                </button>
                                <button
                                  disabled={busy || acc.state === 'checking'}
                                  onClick={() => action('check', { platform: p })}
                                >
                                  检测
                                </button>
                              </div>
                            </>
                          ) : (
                            <small>存入浏览器</small>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <div className="dd-work">
                    <div className="dd-line">
                      <strong>{channels[active].name} 稿件</strong>
                      <button onClick={() => edit(!editing)}>
                        {editing ? '收起原稿' : '查看 / 更换原稿'}
                      </button>
                    </div>
                    {editing && (
                      <div className="dd-source">
                        <textarea
                          aria-label="草稿原文"
                          placeholder="粘贴正文，或在工作台先写好稿件"
                          value={source}
                          onChange={(e) => setSource(e.target.value)}
                        />
                        <button disabled={!source.trim()} onClick={generate}>
                          一键适配四版
                        </button>{' '}
                        将替换四版文案
                      </div>
                    )}
                    <p>{channels[active].tip}</p>
                    {bridge && ['login', 'verify', 'error'].includes(bridge.accounts[active].state) && (
                      <div className="dd-note">{bridge.accounts[active].message}</div>
                    )}
                    <label>
                      标题{active === 'x' ? '（可选）' : ''}
                      <input
                        value={current.title}
                        placeholder={active === 'x' ? '填写后作为首行' : '输入标题'}
                        onChange={(e) => change({ title: e.target.value })}
                      />
                    </label>
                    <label>
                      正文
                      <textarea
                        className="dd-body"
                        value={current.body}
                        onChange={(e) => change({ body: e.target.value })}
                      />
                    </label>
                    <div className="dd-line">
                      <small>{[...text].length} 字符，含标题与话题</small>
                      <button
                        disabled={!text}
                        onClick={() =>
                          act(async () => {
                            try {
                              await navigator.clipboard.writeText(text)
                              tell('已复制' + channels[active].name + '文案')
                            } catch {
                              throw Error('请允许剪贴板访问，或手动选中复制')
                            }
                          })
                        }
                      >
                        <CopyIcon />
                        复制文案
                      </button>
                    </div>
                    <label>
                      话题标签
                      <input
                        value={current.tags}
                        placeholder="#话题，多个用空格分开"
                        onChange={(e) => change({ tags: e.target.value })}
                      />
                    </label>
                    <div className="dd-files">
                      <label>
                        <Paperclip />
                        添加素材
                        <input
                          type="file"
                          aria-label="添加素材"
                          multiple
                          accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime"
                          onChange={(e) => {
                            change({ files: [...current.files, ...Array.from(e.target.files || [])] })
                            e.target.value = ''
                          }}
                        />
                      </label>
                      {current.files.length > 0 && (
                        <button
                          onClick={() => {
                            const next = { ...edition }
                            targets.forEach((p) => (next[p] = { ...next[p], files: current.files }))
                            setEdition(next)
                            tell('已将这组附件用于勾选的平台')
                          }}
                        >
                          同步到已选平台
                        </button>
                      )}
                    </div>
                    {current.files.map((f, i) => (
                      <div className="dd-line" key={i}>
                        <small>
                          {f.name} · {(f.size / 1048576).toFixed(2)} MB
                        </small>
                        <button onClick={() => change({ files: current.files.filter((_, n) => i !== n) })}>
                          移除
                        </button>
                      </div>
                    ))}
                    <small>{issue || '附件随草稿保存，单件上限 512 MB。'}</small>
                  </div>
                </div>
              )}
            </div>
            {!history && (
              <div className="dd-schedule">
                <label>
                  <Bell />
                  分发提醒
                  <input
                    type="datetime-local"
                    aria-label="分发提醒时间"
                    value={when}
                    onChange={(e) => schedule(e.target.value)}
                  />
                </label>
                <button onClick={() => schedule(localTime(Math.ceil(Date.now() / 60000 + 30) * 60000))}>
                  30 分钟后
                </button>
                {when ? <button onClick={() => schedule('')}>清空</button> : <small>可稍后按平台设置</small>}
              </div>
            )}
            <div className="dd-bottom">
              <span role="status">
                {notice ||
                  (history
                    ? '到点后请手动分发。标记只更新记录。'
                    : (bridge ? '存入本机' : '存入此浏览器') + '，到点只提醒，不自动发布。')}
              </span>
              {history ? (
                <button onClick={() => switchTab(false)}>继续编辑</button>
              ) : (
                <button
                  className="dd-primary"
                  disabled={busy || !targets.length}
                  onClick={() => act(saveDrafts)}
                >
                  <Archive />
                  预存草稿 · {targets.length}
                </button>
              )}
            </div>
          </dialog>,
          document.body,
        )}
    </>
  )
}
export function DistributeDraft() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event('weaver-distribute'))}>
      <Share2 />
      预存草稿
    </button>
  )
}
