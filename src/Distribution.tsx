import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Share2, X, Copy as CopyIcon, Paperclip, Check, ListChecks, Link2, ArrowRight } from 'lucide-react'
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
  queued: '排队中',
  running: '处理中',
  ready: '已填写 · 待确认',
  done: '已完成',
  error: '需检查',
}
type State = { state: keyof typeof states; message: string; time?: string }
type Job = State & { id: string; platform: Platform; summary: string; created: string; files: string[] }
type Status = { jobs: Job[]; accounts: Record<Platform, State>; fault: string }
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
  const current = edition[active]
  function change(patch: Partial<Edition>) {
    setEdition((s) => ({ ...s, [active]: { ...s[active], ...patch } }))
    tell('')
  }
  function launch() {
    if (original !== draft) {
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
  async function refresh() {
    if (!local && !session) return
    try {
      const next: Status = await call({ op: 'status' })
      if (!next.accounts || !Array.isArray(next.jobs)) throw Error()
      update(next)
    } catch {
      update(null)
    }
  }
  useEffect(() => {
    if (!open) return
    dialog.current?.showModal()
    void refresh()
    const timer = setInterval(refresh, 2200)
    return () => clearInterval(timer)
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
          : '连接中断，请检查本机启动窗口和队列记录',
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
  async function enqueue() {
    const items = []
    for (const p of targets) {
      const item = edition[p]
      const reason =
        mediaIssue(
          p,
          item.files.map((f) => f.type),
        ) || (!item.body.trim() || (!item.title.trim() && p !== 'x') ? '请补齐标题和正文' : '')
      if (reason) {
        select(p)
        throw Error('请检查 ' + channels[p].name + ' · ' + reason)
      }
    }
    for (const platform of targets) {
      const { files, ...copy } = edition[platform]
      const keys = []
      for (const file of files) {
        let key = uploads.get(file)
        if (!key) {
          tell('正在送入本机 · ' + file.name)
          key = (await call(file, '/media')).key as string
          uploads.set(file, key)
        }
        keys.push(key)
      }
      items.push({ ...copy, platform, files: keys })
    }
    update(await call({ op: 'enqueue', items }))
    switchTab(true)
    tell('已加入本机队列，登录或验证后请点继续')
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
        title="多平台分发 · 发布中心"
        onClick={launch}
      >
        <Share2 />
        <span>发布中心</span>
      </button>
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
            aria-label="多平台分发"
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
                多平台分发
              </button>
              <button aria-pressed={history} onClick={() => switchTab(true)}>
                队列与历史 {bridge?.jobs.length || ''}
              </button>
            </div>
            <div className="dd-scroll" ref={box}>
              {pairing && (
                <div className="dd-note">
                  {local ? (
                    <>
                      <span>
                        只向自己的织梦者 Pages 页面提供配对码。配对后可访问队列、打开登录页和填表，授权 8
                        小时。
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
              {!bridge && (
                <div className="dd-note">
                  {local
                    ? '未连接，请检查启动窗口并刷新。'
                    : '网页版可直接适配和复制。如需填表，请先双击「启动织梦者.cmd」再连接本机桥。'}
                </div>
              )}
              {history ? (
                <div className="dd-history">
                  <p>登录或验证请在独立浏览器完成。标记完成只更新本机记录。</p>
                  {!bridge?.jobs.length && (
                    <div className="dd-empty">
                      <ListChecks />
                      暂时没有分发记录
                    </div>
                  )}
                  {bridge?.jobs.map((j) => (
                    <div className="dd-job" key={j.id}>
                      <div>
                        <strong>{channels[j.platform].name}</strong>
                        <small>{new Date(j.created).toLocaleString()}</small>
                        <b data-state={j.state}>{states[j.state]}</b>
                      </div>
                      <strong>{j.summary}</strong>
                      <p>{j.message}</p>
                      {!!j.files.length && <p>附件 · {j.files.join('、')}</p>}
                      {!['done', 'running', 'queued'].includes(j.state) && (
                        <div>
                          <button disabled={busy} onClick={() => action('focus', { id: j.id })}>
                            查看窗口
                          </button>
                          {j.state !== 'ready' && (
                            <button
                              disabled={busy}
                              onClick={() => {
                                if (
                                  j.state !== 'error' ||
                                  confirm('请先核对站内已有草稿和素材。确认重新打开创作页填写？')
                                )
                                  action('retry', { id: j.id })
                              }}
                            >
                              继续
                            </button>
                          )}
                          <button disabled={busy} onClick={() => action('done', { id: j.id })}>
                            标记完成
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="dd-grid">
                  <div className="dd-side">
                    <div className="dd-line">
                      <strong>目标平台</strong>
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
                              aria-label={'分发到' + channels[p].name}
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
                            <small>可复制</small>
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
                          aria-label="分发原稿"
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
                    <small>{issue || '附件单独上传，复制仅含文案。单件上限 512 MB。'}</small>
                  </div>
                </div>
              )}
            </div>
            <div className="dd-bottom">
              <span role="status">
                {bridge?.fault ||
                  notice ||
                  (history ? '发布按钮由你亲自点击。' : '入队会把稿件和附件送到所选平台，填好后等你确认。')}
              </span>
              {history ? (
                <button onClick={() => switchTab(false)}>继续编辑</button>
              ) : (
                <button
                  className="dd-primary"
                  disabled={!bridge || busy || !targets.length || !!bridge.fault}
                  onClick={() => act(enqueue)}
                >
                  {busy ? <Check /> : <ArrowRight />}加入队列 · {targets.length}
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
      多平台分发
    </button>
  )
}
