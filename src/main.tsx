import { Distribution } from './Distribution'
import { lazy, Suspense, useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BriefcaseBusiness,
  LayoutGrid,
  Feather,
  NotebookTabs,
  ClipboardCheck,
  ChartNoAxesCombined,
  SlidersHorizontal,
  Database,
  HardDrive,
  CalendarDays,
  Upload,
  Download,
  PanelLeft,
  Sun,
  Moon,
} from 'lucide-react'
import workspaceCSS from './workspace.css?inline'
import type { Palette } from '../lite/model'
const FourSteps = lazy(() => import('../lite/main'))
const guidedPage = 8
const paletteKey = 'dreamweaver.public.palette'
function loadPalette(): Palette {
  try {
    return localStorage.getItem(paletteKey) === 'song' ? 'song' : 'morandi'
  } catch {
    return 'morandi'
  }
}
import { Recovery, download, jsonFile } from './recovery'
import { Modal } from './photos-ui'
import type { Leave } from './common'
import { validateState, fresh, validate, day, empty, key, type Item, type State } from './data'
import { makePlan } from './tweet-plan'
const Write = lazy(() => import('./write').then((m) => ({ default: m.Write })))
const Library = lazy(() => import('./write').then((m) => ({ default: m.Library })))
const Check = lazy(() => import('./review').then((m) => ({ default: m.Check })))
const Rhythm = lazy(() => import('./track').then((m) => ({ default: m.Rhythm })))
const Rules = lazy(() => import('./track').then((m) => ({ default: m.Rules })))
import { AgentProvider, AgentButton } from './agent-ui'
import { backupBlob, parseBackup, removePhotos, resumeCleanup } from './photos'
import { Hub, Setup, hubPage, briefPage, area } from './hub'
import { Features, forPage, readFeatures, preferenceKey, writerFeature, type Feature } from './features'
const Commercial = lazy(() => import('./commercial').then((m) => ({ default: m.Commercial })))
import { readGuide, watchGuide } from './guide-update'
const labels = ['开始创作', '普通人的灵感库', '发前体检', '节奏与复盘', '算法规则库', '数据备份', '商单制作']
const icons = [
  Feather,
  NotebookTabs,
  ClipboardCheck,
  ChartNoAxesCombined,
  SlidersHorizontal,
  Database,
  BriefcaseBusiness,
]
let locked = false
let stored: string | null = null
function load() {
  try {
    stored = localStorage.getItem(key)
    if (stored !== null) return validate(stored)
    return fresh()
  } catch {
    locked = true
    return fresh()
  }
}
const THEME_KEY = 'dreamweaver_public_theme'
function loadTheme(): 'light' | 'dark' {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}
function App() {
  const [palette, setPalette] = useState(loadPalette)
  const [chosen, choose] = useState(readFeatures)
  const [configuring, configure] = useState(!chosen)
  const visible = (k: Feature) => !!chosen?.includes(k)
  const [db, set] = useState(load),
    [page, nav] = useState(() => {
      try {
        if (!chosen) return hubPage
        if (visible('library') && sessionStorage.getItem('dwp.note.edit')) return 1
        if (
          (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming)?.type === 'reload'
        ) {
          const last = sessionStorage.getItem('dwp.workspace')
          if (last === String(guidedPage) && visible('tweet')) return guidedPage
          if (last && /^[0-6]$/.test(last) && visible(forPage(Number(last), db.flow.start)))
            return Number(last)
        }
        return hubPage
      } catch {
        return hubPage
      }
    }),
    [msg, tell] = useState(''),
    [failure, fail] = useState<{ attempt: State; retry: () => void; message: string } | null>(null),
    [menu, toggle] = useState(false),
    [rev, bump] = useState(0),
    [theme, setTheme] = useState<'light' | 'dark'>(loadTheme)
  const timer = useRef(0)
  useEffect(() => {
    if (!menu) return
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('aside button'))
    const trigger = document.querySelector<HTMLButtonElement>('.mobile')
    ;(buttons.find((b) => b.classList.contains('active')) ?? buttons[0])?.focus()
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault()
        toggle(false)
      }
      if (e.key === 'Tab') {
        e.preventDefault()
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
        buttons[(i + buttons.length + (e.shiftKey ? -1 : 1)) % buttons.length]?.focus()
      }
    }
    function resize() {
      if (!trigger?.offsetWidth) toggle(false)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('resize', resize)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('resize', resize)
      trigger?.focus({ preventScroll: true })
    }
  }, [menu])
  useEffect(() => {
    document.documentElement.dataset.palette = palette
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(THEME_KEY, theme)
      localStorage.setItem(paletteKey, palette)
    } catch {
      /* ignore */
    }
  }, [theme, palette])
  function say(s: string) {
    tell(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(''), 2800)
  }
  const latest = useRef(db)
  const [conflict, conflicted] = useState<{ local: State } | null>(null)
  const [paused, pause] = useState(false)
  const editingField = useRef<keyof State | null>(null)
  useEffect(() => {
    editingField.current = null
    try {
      sessionStorage.setItem('dwp.workspace', String(page))
    } catch {}
  }, [page])
  const guard = useRef<Leave | null>(null)
  const [leave, ask] = useState<(() => void) | null>(null)
  function navigate(action: () => void) {
    toggle(false)
    if (conflict) return
    if (failure) return say('有未保存的内容，请先重试或导出临时副本')
    if (guard.current) {
      ask(() => action)
      return
    }
    action()
  }
  function go(i: number) {
    if (i !== hubPage && !visible(i === guidedPage ? 'tweet' : forPage(i, db.flow.start))) return
    if (i === page) {
      toggle(false)
      return
    }
    navigate(() => {
      nav(i)
      window.scrollTo(0, 0)
    })
  }
  function apply(next: State) {
    latest.current = next
    set(next)
  }
  const rendered = db
  function save(change: Partial<State>, editing = false, dbOverride?: State) {
    if (conflict) return false
    const db = dbOverride ?? rendered
    const next = { ...db, ...change }
    const trigger = document.activeElement
    try {
      if (locked || latest.current !== db || localStorage.getItem(key) !== stored) throw Error('changed')
      validateState(next)
      const encoded = JSON.stringify(next)
      localStorage.setItem(key, encoded)
      stored = encoded
      if (editing)
        editingField.current =
          (['quick', 'flow', 'review', 'posts', 'commerce'] as const).find((k) => k in change) ??
          editingField.current
      else editingField.current = null
      apply(next)
      fail(null)
      if (change.items) cleanup(db, next)
      return true
    } catch (e) {
      if (editing && latest.current === db) apply(next)
      const changed = (e as Error).message === 'changed'
      fail({
        attempt: next,
        message: changed ? '另一页更新了数据，请核对后重试。' : '未保存，请检查存储空间、权限或输入格式。',
        retry: () => {
          if (!editing && guard.current && (change.items || change.posts)) {
            void guard.current.save()
            return
          }
          if (!editing && trigger instanceof HTMLButtonElement && trigger.isConnected && !trigger.disabled) {
            trigger.focus({ preventScroll: true })
            trigger.click()
          } else if (editing && latest.current === next) {
            try {
              if (localStorage.getItem(key) !== stored) throw Error()
              validateState(next)
              const encoded = JSON.stringify(next)
              localStorage.setItem(key, encoded)
              stored = encoded
              fail(null)
              say('已保存当前输入')
            } catch {
              say('仍未保存，请先导出临时副本')
            }
          } else say('请在原操作处重新提交')
        },
      })
      return false
    }
  }
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.storageArea !== localStorage || (e.key !== key && e.key !== null) || locked) return
      try {
        const raw = localStorage.getItem(key)
        if (raw === stored) return
        if (raw === null) throw Error()
        const next = validate(raw)
        const k = editingField.current
        if (failure || (k && JSON.stringify(latest.current[k]) !== JSON.stringify(next[k]))) {
          conflicted({ local: failure?.attempt ?? latest.current })
          return
        }
        stored = raw
        apply(next)
      } catch {
        fail({
          attempt: latest.current,
          message: '另一页更改了存储。请导出本页副本再重新读取。',
          retry: () => location.reload(),
        })
      }
    }
    function warn(e: BeforeUnloadEvent) {
      if (failure || conflict || guard.current?.busy) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('storage', sync)
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('beforeunload', warn)
    }
  }, [failure, conflict])
  useEffect(watchGuide, [])
  function start(i: number, refs: string[] = [], topic = '', design: boolean | 'free' = false) {
    if (!visible(writerFeature(i))) return
    const kinds: Item['kind'][] = [
      '情绪触动',
      '情绪触动',
      '实际测试',
      '评论与交流',
      '故事碎片',
      '工作经历',
      '小说',
      '剧本',
    ]
    navigate(() => {
      const db = latest.current
      const history = db.flow.phase !== 'home' ? [db.flow, ...db.history] : db.history
      if (
        save(
          {
            flow: {
              ...empty(),
              start: i,
              kind: kinds[i],
              refs,
              topic,
              starter: !topic && i < 6 ? readGuide()?.first[i] : undefined,
              ...(design === 'free'
                ? { phase: 'draft', freeFrom: 'draft' }
                : design
                  ? { phase: 'draft', plan: makePlan() }
                  : { phase: 'ask' }),
            },
            history,
          },
          false,
          db,
        )
      ) {
        nav(0)
        window.scrollTo(0, 0)
      }
    })
  }
  useEffect(() => {
    if (!locked && stored === null) save({}, true)
    if (!locked) resumeCleanup(db).catch(() => say('图片清理尚未完成，请检查浏览器存储权限'))
  }, [])
  function cleanup(before: State, after: State) {
    removePhotos(before, after).catch(() => say('索引已更新，旧图片清理失败，请检查存储权限'))
  }
  function enter(kind: number, target?: State['flow']) {
    if (!visible(writerFeature(kind))) return
    if (!target && kind !== 0) return start(kind)
    navigate(() => {
      const state = latest.current
      const history = state.flow.phase === 'home' ? state.history : [state.flow, ...state.history]
      if (target && !history.includes(target)) return say('稿件已更新，请重新选择')
      if (
        target !== state.flow &&
        (target || state.flow.phase !== 'home') &&
        !save({ flow: target ?? empty(), history: history.filter((f) => f !== target) }, false, state)
      )
        return
      nav(0)
      window.scrollTo(0, 0)
    })
  }
  const isHome = page === hubPage || configuring || !visible(forPage(page, db.flow.start))
  function switchSetup(on: boolean) {
    nav(hubPage)
    configure(on)
    window.scrollTo(0, 0)
  }
  function commitPreferences(ids: Feature[], quickTweet = false) {
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(ids))
    } catch {
      say('当前浏览器无法保存偏好，本次选择仅在此页生效')
    }
    choose(ids)
    switchSetup(false)
    if (quickTweet && db.flow.phase === 'home' && !db.history.some((h) => h.start < 6)) nav(0)
  }
  const writing = area(db.flow) === 7 ? '剧本' : area(db.flow) === 6 ? '小说' : 'X 推文'
  const props = { db, save, start, say, go, guard, updateItems: save }
  const Page = [Write, Library, Check, Rhythm, Rules][page]
  const [working, wait] = useState(false)
  async function backup() {
    wait(true)
    try {
      if (locked || failure || localStorage.getItem(key) !== stored) throw Error()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(await backupBlob(db))
      a.download = '织梦者-' + day() + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch {
      say('备份失败，图片缺失或存储不可用，未导出残缺备份')
    } finally {
      wait(false)
    }
  }
  async function restore(file: File) {
    try {
      wait(true)
      const { next, count, persist } = parseBackup(await file.text())
      if (
        !confirm(
          '导入 ' +
            next.items.length +
            ' 条灵感、' +
            count +
            ' 张图片、' +
            next.posts.length +
            ' 条发布记录、商单和草稿，将替换当前数据。请先导出备份。确认导入？',
        )
      )
        return
      await persist()
      try {
        if (latest.current !== db || localStorage.getItem(key) !== stored) throw Error()
        const raw = JSON.stringify(next)
        localStorage.setItem(key, raw)
        stored = raw
      } catch (e) {
        cleanup(next, latest.current)
        throw e
      }
      cleanup(db, next)
      locked = false
      apply(next)
      bump((x) => x + 1)
      say('导入成功')
    } catch {
      say('导入失败，请检查备份格式和可用空间，当前数据未变。')
    } finally {
      wait(false)
    }
  }
  if (locked)
    return (
      <>
        <style>{workspaceCSS}</style>
        <Recovery raw={stored} />
      </>
    )
  const guided = page === guidedPage && !configuring && visible('tweet')
  function transfer(draft: string) {
    const state = latest.current
    const history = state.flow.phase === 'home' ? state.history : [state.flow, ...state.history]
    if (
      !save(
        { flow: { ...empty(), start: 0, phase: 'draft', freeFrom: 'draft', draft }, history },
        false,
        state,
      )
    )
      return false
    nav(0)
    window.scrollTo(0, 0)
    say('已复制到推文工作台，四步稿仍保留')
    return true
  }
  function exitGuide(target: number) {
    nav(target)
    window.scrollTo(0, 0)
  }
  return (
    <Features.Provider value={chosen ?? []}>
      <AgentProvider say={say}>
        {guided ? (
          <Suspense fallback={<p role="status">正在打开四步写作…</p>}>
            <FourSteps
              desk={{
                palette,
                dark: theme === 'dark',
                voice: visible('voice'),
                commerce: visible('commercial'),
                appearance: (dark, p) => {
                  setTheme(dark ? 'dark' : 'light')
                  setPalette(p)
                },
                back: () => exitGuide(hubPage),
                transfer,
                openCommerce: () => (visible('commercial') ? exitGuide(briefPage) : switchSetup(true)),
              }}
            />
          </Suspense>
        ) : (
          <>
            <style>{workspaceCSS}</style>
            {!isHome && (
              <aside className={menu ? 'on' : ''}>
                <div className="brand">
                  <img src="./fox.svg" />
                  <div>
                    织梦者<small>创作工作台</small>
                  </div>
                </div>
                <small className="navLabel">当前工作台</small>
                {(page === briefPage ? [briefPage, 2, 5] : labels.map((_, i) => i)).map((i) => {
                  if (!visible(forPage(i, db.flow.start))) return null
                  const name = labels[i]

                  if (i === briefPage && page !== briefPage && page !== 2) return null
                  if (page === 0 && writing !== 'X 推文' && i > 1 && i < 5) return null
                  const Icon = icons[i]
                  return (
                    <button key={name} className={page === i ? 'active' : ''} onClick={() => go(i)}>
                      <Icon />
                      {i === 0 ? writing + '工作台' : name}
                      {i === 1 && <em>{db.items.length}</em>}
                    </button>
                  )
                })}
                <button className="choose-desk" onClick={() => go(hubPage)}>
                  <LayoutGrid />
                  切换工作台
                </button>
                <footer>
                  <div className="avatar">织</div>
                  <div>
                    我的工作台<small>保存在此浏览器</small>
                  </div>
                </footer>
              </aside>
            )}
            {menu && <div className="backdrop" onClick={() => toggle(false)} />}
            <main className={isHome ? 'lobby' : ''} inert={menu}>
              <header>
                {isHome ? (
                  <div className="brand">
                    <img src="./fox.svg" alt="" />
                    <div>织梦者</div>
                  </div>
                ) : (
                  <>
                    <button
                      className="mobile"
                      aria-expanded={menu}
                      aria-label="目录"
                      onClick={() => toggle(true)}
                    >
                      <PanelLeft />
                    </button>
                    <button className="desk-return" onClick={() => go(hubPage)} aria-label="返回工作台选择">
                      <LayoutGrid />
                      <span>工作台</span>
                    </button>
                    <b>{page === 0 ? writing : page === briefPage ? '商单制作' : labels[page]}</b>
                  </>
                )}
                <span className="spacer" />
                <span>
                  <CalendarDays />
                  {new Date().toLocaleDateString('zh-CN', {
                    month: 'long',
                    day: 'numeric',
                    weekday: 'short',
                  })}
                </span>
                <span className={failure ? 'bad' : 'local'}>
                  <HardDrive />
                  {failure ? '本地保存异常' : '本地保存'}
                </span>
                <select
                  className="full-palette"
                  aria-label="切换配色"
                  value={palette}
                  onChange={(e) => setPalette(e.target.value as Palette)}
                >
                  <option value="morandi">莫兰迪</option>
                  <option value="song">宋代美学</option>
                </select>
                {!configuring && <Distribution draft={page === 2 ? db.review : page === briefPage ? db.commerce?.current.pack?.post || '' : db.flow.draft} />}
                {!configuring && visible('agent') && <AgentButton />}
                <button
                  type="button"
                  className="theme-toggle"
                  aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
                  onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                >
                  {theme === 'dark' ? <Sun /> : <Moon />}
                  <span>{theme === 'dark' ? '浅色' : '深色'}</span>
                </button>
              </header>
              <article key={rev} inert={!!conflict}>
                <Suspense fallback={<p role="status">正在打开工作台…</p>}>
                  {failure && (
                    <div role="alert" className="save-error bad">
                      {failure.message}
                      <button onClick={failure.retry}>重试保存</button>
                      <button
                        onClick={async () => {
                          try {
                            download(await backupBlob(failure.attempt), '织梦者-未保存副本')
                          } catch {
                            download(
                              jsonFile({ attempt: failure.attempt, current: db }),
                              '织梦者-临时文字与索引',
                            )
                          }
                        }}
                      >
                        导出临时副本
                      </button>
                    </div>
                  )}
                  {!isHome && page === 0 && writing === 'X 推文' && (
                    <button className="guide-link" onClick={() => go(guidedPage)}>
                      <Feather />
                      四步写推文 <small>选写法 · 找话题 · 写正文 · 预览复制</small>
                    </button>
                  )}
                  {configuring ? (
                    <Setup initial={chosen} finish={commitPreferences} cancel={() => switchSetup(false)} />
                  ) : isHome ? (
                    <Hub
                      guide={() => go(guidedPage)}
                      db={db}
                      go={go}
                      enter={enter}
                      manage={() => switchSetup(true)}
                    />
                  ) : page === briefPage ? (
                    <Commercial {...props} />
                  ) : Page ? (
                    <Page {...props} />
                  ) : (
                    <>
                      <h1>数据备份</h1>
                      <section>
                        <h2>
                          {db.items.length} 条灵感 · {db.posts.length} 条发布记录
                        </h2>
                        <p>内容保存在当前浏览器和网址下。换电脑、换端口或清理浏览器前，先导出一份。</p>
                        <p>
                          备份包含商单原文和初稿、自留内容、压缩图片、答题进度、工作台草稿、复盘与规则。四步写作和独立极简版的草稿与文风卡另存，未纳入备份。备份不含
                          Agent 配置和密钥。请妥善保管明文备份。
                        </p>
                        <div className="row">
                          {working && <small role="status">正在处理备份，请留在此页…</small>}
                          <button className="primary" disabled={working} onClick={backup}>
                            <Download />
                            导出 JSON
                          </button>
                          <label className="btn">
                            <Upload />
                            导入 JSON
                            <input
                              type="file"
                              hidden
                              accept=".json"
                              disabled={working}
                              onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) restore(file)
                                e.target.value = ''
                              }}
                            />
                          </label>
                        </div>
                      </section>
                    </>
                  )}
                </Suspense>
              </article>
            </main>
          </>
        )}
        {conflict && paused && (
          <div className="save-error">
            跨页版本冲突，写入暂停<button onClick={() => pause(false)}>核对版本</button>
          </div>
        )}
        {conflict && !paused && (
          <Modal label="跨页版本冲突" close={() => pause(true)}>
            <h2>另一页更新了正在编辑的内容</h2>
            <p>另一页的内容已保存。本页暂停写入，请先保留需要的版本。</p>
            <button
              onClick={async () => {
                try {
                  download(await backupBlob(conflict.local), '织梦者-本页副本')
                } catch {
                  download(jsonFile(conflict.local), '织梦者-本页文字与索引')
                }
              }}
            >
              导出本页副本
            </button>
            <button
              onClick={() => {
                if (!confirm('已保存需要的本页内容？确认后载入另一页的最新版本。')) return
                try {
                  const raw = localStorage.getItem(key)
                  if (!raw) throw Error()
                  apply(validate(raw))
                  stored = raw
                  editingField.current = null
                  fail(null)
                  conflicted(null)
                } catch {
                  say('最新数据不可读，请保留本页副本')
                }
              }}
            >
              使用另一页的版本
            </button>
          </Modal>
        )}
        {leave && (
          <Modal label="离开编辑" close={() => ask(null)}>
            <h2>有内容还没保存</h2>
            <p>可以保存后离开，或回来继续编辑。</p>
            <div className="row">
              <button
                className="primary"
                disabled={guard.current?.busy}
                onClick={async () => {
                  ask(null)
                  if (await guard.current?.save()) leave()
                }}
              >
                保存并离开
              </button>
              <button
                disabled={guard.current?.busy}
                onClick={() => {
                  guard.current?.discard()
                  ask(null)
                  leave()
                }}
              >
                放弃并离开
              </button>
              <button onClick={() => ask(null)}>继续编辑</button>
            </div>
          </Modal>
        )}
        {msg && (
          <div className="toast" role="status">
            {msg}
          </div>
        )}
      </AgentProvider>
    </Features.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
