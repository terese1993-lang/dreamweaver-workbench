import { Distribution, DistributeDraft } from '../src/Distribution'
import { useState, useEffect, useRef } from 'react'
import fourCSS from './four.css?inline'
import {
  Palette as Paint,
  Moon,
  Sun,
  ArrowRight,
  ArrowLeft,
  Compass,
  Settings2,
  BriefcaseBusiness,
  Layers,
  BookOpenCheck,
  Plus,
  UserRoundPlus,
  Copy,
  Check,
  X,
  PenLine,
  ListChecks,
  MessageCircle,
  NotebookPen,
  Wrench,
  LockKeyhole,
  ExternalLink,
  Flame,
  Link2,
  Feather,
  Lightbulb,
  PencilLine,
  ChevronDown,
  AtSign,
  ScanText,
} from 'lucide-react'
import { readBrief } from '../src/import-brief'
import fox from '../public/fox.svg'
import deskArt from '../public/desk.svg'
import {
  type Style,
  type Topic,
  type State,
  styles,
  feed,
  examples,
  defaults,
  analyze,
  key,
  restore,
  archiveDraft,
  emptyWork,
  manual,
  inspect,
  overlap,
} from './model'
import { Chat, Angles, History, everydayQuestion } from './Guidance'
import { Dictation } from './Dictation'
import { OptionsPage, names } from './Options'
import { palettes, standard, type Options, type Palette } from './model'
type Workspace = {
  dark: boolean
  palette: Palette
  voice: boolean
  commerce: boolean
  appearance: (dark: boolean, palette: Palette) => void
  back: () => void
  transfer: (draft: string) => boolean
  openCommerce: () => void
}
const guidedKey = 'dreamweaver.guided.v1'

const steps = [
  [Feather, '选对标', '选写法', '选对标与文风'],
  [Compass, '找话题', '找话题', '找今天写什么'],
  [PenLine, '写正文', '写正文', '写正文'],
  [BookOpenCheck, '预览复制', '预览复制', '预览与复制'],
] as const
const icons = [Wrench, NotebookPen, MessageCircle, ListChecks, Feather, Lightbulb]
const smallDate = (s: string) =>
  new Date(s).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
async function read(path: string, base: string) {
  const r = await fetch(base + path + '.json', {
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.timeout(8500),
  })
  if (!r.ok) throw Error('加载失败')
  return r.json()
}

function Custom({
  save,
  close,
  initial,
  choices,
}: {
  initial?: Style
  choices: Style[]
  save: (s: Style, corpus?: string[]) => void
  close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [self, mode] = useState(!initial?.name.startsWith('@'))
  const [name, rename] = useState(initial?.name.replace(/^@/, '') ?? '')
  const [previous, remember] = useState<string[]>()
  const [texts, edit] = useState([''])
  const [problem, error] = useState('')
  const [loading, busy] = useState(false)
  const [card, review] = useState<Style | undefined>(initial)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const samples = texts.map((t) => t.trim()).filter(Boolean)
  const handle = name.trim().replace(/^@+/, '').trim()
  const label = self ? handle || '我的文风' : '@' + handle
  const conflict = choices.some((v) => v !== initial && v.name.trim().toLowerCase() === label.toLowerCase())
  const ready = (self || handle) && samples.length > 0 && !loading
  function replaceTexts(next: string[]) {
    remember(texts)
    edit(next)
    error('')
  }
  function dismiss() {
    if (
      (card === initial && !samples.length && name === (initial?.name.replace(/^@/, '') ?? '')) ||
      confirm('放弃未保存的修改和本次语料？')
    )
      close()
  }
  async function upload(file: File, index: number) {
    busy(true)
    error('')
    try {
      const content = await readBrief(file)
      if (!texts[index].trim() || confirm('替换这一份语料？'))
        replaceTexts(texts.map((v, j) => (j === index ? content : v)))
    } catch (e) {
      error(e instanceof Error ? e.message : '无法读取文件，请粘贴语料。')
    } finally {
      busy(false)
    }
  }
  function extract() {
    if (new Set(samples).size !== samples.length) {
      error('有两份语料相同，请移除重复的那份。')
      return
    }
    if (samples.some((v) => v.length > 80000)) {
      error('每份语料最多 8 万字，请缩短后再试。')
      return
    }
    if (
      samples.some((v) => !/[\p{L}\p{N}]/u.test(v.replace(/https?:\/\/\S+/g, '')) || /[\0\uFFFD]/.test(v))
    ) {
      error('请提供可读的原文，单独的链接无法提炼。')
      return
    }
    review(analyze(label, samples))
    dialog.current?.scrollTo(0, 0)
  }
  const fields = [
    ['hook', '开头'],
    ['pace', '节奏'],
    ['tone', '语气'],
    ['ending', '收尾'],
    ['phrases', '常用表达'],
  ] as const
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
      aria-labelledby="add-title"
    >
      <div className="row">
        <h2 id="add-title">{card ? (initial ? '编辑文风卡' : '确认文风卡') : '文风提炼'}</h2>
        <button aria-label="关闭" className="icon" onClick={dismiss}>
          <X />
        </button>
      </div>
      {!card ? (
        <>
          <p className="muted">
            {initial
              ? '原语料没有存档。重新提炼将更新卡片内容，保存后生效。'
              : '在本机分析写法。语料不会上传、存档或填进草稿。'}
          </p>
          {!initial && (
            <div className="tabs">
              <button aria-pressed={self} onClick={() => mode(true)}>
                我的文风
              </button>
              <button aria-pressed={!self} onClick={() => mode(false)}>
                对标账号
              </button>
            </div>
          )}
          <label>
            {self ? '文风名称（选填）' : '账号名'}
            <input
              value={name}
              maxLength={40}
              onChange={(e) => rename(e.target.value)}
              placeholder={self ? '我的文风' : '@账号名或昵称'}
            />
          </label>
          {texts.map((value, i) => (
            <div className="corpus" key={i}>
              <div className="row wrap">
                <b>
                  {self ? '语料' : '代表推文'} {i + 1}
                </b>
                <button
                  className="text danger"
                  disabled={loading || (texts.length === 1 && !value)}
                  aria-label={'移除语料 ' + (i + 1)}
                  onClick={() => replaceTexts(texts.length === 1 ? [''] : texts.filter((_, j) => j !== i))}
                >
                  {texts.length === 1 ? '清空' : '移除'}
                </button>
                <label className="file">
                  <Plus />
                  导入文件
                  <input
                    type="file"
                    aria-label={'导入语料 ' + (i + 1)}
                    disabled={loading}
                    accept=".txt,.md,.markdown,.docx,.pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void upload(f, i)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
              <textarea
                aria-label={'语料 ' + (i + 1)}
                rows={3}
                disabled={loading}
                placeholder="粘贴一篇旧文或一条完整推文，保留换行"
                value={value}
                onChange={(e) => {
                  error('')
                  remember(undefined)
                  edit(texts.map((t, j) => (j === i ? e.target.value : t)))
                }}
              />
            </div>
          ))}
          {previous && (
            <button
              className="text"
              disabled={loading}
              onClick={() => {
                edit(previous)
                remember(undefined)
                error('')
              }}
            >
              撤销语料修改
            </button>
          )}
          <small>支持 TXT、MD、DOCX 和文字 PDF，每份最多 8 万字、12 MB。</small>
          {texts.length < 3 && (
            <button
              disabled={loading}
              className="text another"
              onClick={() => {
                error('')
                remember(undefined)
                edit([...texts, ''])
              }}
            >
              <Plus />
              再加一份（最多 3 份）
            </button>
          )}
          {problem && <p role="alert">{problem}</p>}
          <button className="primary wide" disabled={!ready} onClick={extract}>
            <ScanText />
            {loading ? '正在读取…' : '提炼文风'}
          </button>
        </>
      ) : (
        <>
          <p className="note">{card.evidence}</p>
          <label>
            {self ? '文风名称' : '对标账号（自动加 @）'}
            <input
              aria-label="卡片名称"
              maxLength={40}
              value={name}
              placeholder={self ? '我的文风' : '账号名'}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          {conflict && <p role="alert">已有同名卡片，请改个名字或回首页编辑原卡。</p>}
          {!self && !handle && <p role="alert">请填写账号名。</p>}
          <div className="fields">
            {fields.map(([k, v]) => (
              <label key={k}>
                {v}
                <input
                  maxLength={100}
                  value={card[k]}
                  onChange={(e) => review({ ...card, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <details>
            <summary>调整写作时的三个问题</summary>
            {card.questions.map((x, i) => (
              <label key={i}>
                {['开头', '展开', '收尾'][i]}提示
                <input
                  maxLength={180}
                  value={x}
                  onChange={(e) =>
                    review({
                      ...card,
                      questions: card.questions.map((t, j) => (j === i ? e.target.value : t)),
                    })
                  }
                />
              </label>
            ))}
          </details>
          <div className="row">
            <button
              className="text"
              onClick={() => {
                review(undefined)
                dialog.current?.scrollTo(0, 0)
              }}
            >
              {initial ? '重新导入语料' : '修改语料'}
            </button>
            <button
              className="primary"
              disabled={
                conflict ||
                (!self && !handle) ||
                fields.some(([k]) => !card[k]?.trim()) ||
                card.questions.some((v) => !v.trim())
              }
              onClick={() =>
                save(
                  {
                    ...card,
                    id: initial?.id ?? crypto.randomUUID(),
                    name: label,
                    example: [card.hook, card.tone, card.ending].join(' · ').slice(0, 135).trimEnd(),
                  },
                  samples.length ? samples : undefined,
                )
              }
            >
              {initial ? '保存修改' : '保存并选话题'} <ArrowRight />
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}

function Topics({
  base,
  options,
  s,
  patch,
  pick,
}: {
  base: string
  options: Options
  s: State
  patch: (d: Partial<State>) => void
  pick: (t: Topic) => void
}) {
  const tab = s.tab ?? (s.subject?.source === '自选新闻' || (!s.idea && !!s.news) ? 'news' : 'idea')
  const news = tab === 'news'
  const [cleared, undo] = useState<Partial<State>>()
  const source = news ? '自选新闻' : '自己的事'
  function change(v: string) {
    undo(undefined)
    patch({
      [tab]: v,
      ...(s.subject?.source === source
        ? { subject: v.trim() ? manual(v, news) : undefined, angle: undefined }
        : {}),
    })
  }
  const [more, expand] = useState(false)
  const [items, update] = useState<Topic[]>([])
  const [date, setDate] = useState('')
  const [offline, failed] = useState(false)
  useEffect(() => {
    if (!options.hot) return
    let ignore = false
    failed(false)
    read('hot', base)
      .then((data) => {
        if (ignore) return
        const parsed = feed.parse(data)
        update(parsed.items)
        setDate(parsed.updatedAt)
      })
      .catch(() => {
        if (ignore) return
        failed(true)
        update(examples)
      })
    return () => {
      ignore = true
    }
  }, [options.hot])
  const value = news ? s.news : s.idea
  const stale = date && Date.now() - Date.parse(date) > 86400000
  return (
    <>
      <h1>今天想写点什么？</h1>
      <section className="manual panel">
        <div className="tabs">
          {(
            [
              ['idea', '自己的事'],
              ['news', '粘贴新闻或链接'],
              ['chat', '聊聊找灵感'],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => {
                undo(undefined)
                patch({ tab: id })
              }}
            >
              {id === 'chat' ? <MessageCircle /> : id === 'news' ? <Link2 /> : <PenLine />}
              {name}
            </button>
          ))}
        </div>
        {tab === 'chat' ? (
          <Chat s={s} patch={patch} voice={options.voice} pick={pick} />
        ) : (
          <div className="entry">
            <Dictation
              key={String(news)}
              label="自选话题"
              rows={2}
              voice={options.voice}
              value={value}
              set={change}
              placeholder={
                news
                  ? '贴一段新闻或链接，作为写作参考（不会读取网页）'
                  : '一句话就好，比如今天第一次坐无人驾驶出租车'
              }
            />
            {value.trim() && (
              <Angles topic={manual(value, news)} index={s.angle} select={(angle) => patch({ angle })} />
            )}
            <div className="row wrap">
              {cleared ? (
                <button
                  className="text"
                  onClick={() => {
                    patch(cleared)
                    undo(undefined)
                  }}
                >
                  撤销清空
                </button>
              ) : (
                <button
                  className="text"
                  disabled={!value}
                  onClick={() => {
                    change('')
                    undo({ [tab]: value, subject: s.subject, angle: s.angle })
                  }}
                >
                  清空输入
                </button>
              )}
              <button
                className="primary next"
                aria-label="开始写"
                disabled={!value.trim()}
                onClick={() => pick(manual(value, news))}
              >
                下一步，写正文 <ArrowRight />
              </button>
            </div>
          </div>
        )}
      </section>
      {s.subject && (
        <div className="row current">
          <small>当前话题 · {s.subject.title}</small>
          <button
            className="text"
            onClick={() => {
              undo(undefined)
              patch({ subject: undefined, angle: undefined })
            }}
          >
            取消选题
          </button>
        </div>
      )}
      {options.hot && (
        <>
          <div className="hotHead row">
            <h2>
              <Flame />
              {offline ? '示例话题' : stale ? '上次热点' : '今日热点'}
            </h2>
            <small>{offline ? '热点暂时无法加载' : date ? smallDate(date) + ' 更新' : '正在加载…'}</small>
          </div>
          <div className="topics">
            {items.slice(0, more ? items.length : 4).map((t, i) => (
              <article className="panel story" key={i}>
                <div className="row">
                  <small>
                    {t.category && <em>{t.category}</em>}
                    {t.source} {t.publishedAt && smallDate(t.publishedAt)}
                  </small>
                  {t.url && (
                    <a href={t.url} target="_blank" rel="noreferrer">
                      原文 <ExternalLink />
                    </a>
                  )}
                </div>
                <button onClick={() => pick(t)}>
                  <strong>{t.title}</strong>
                  {t.summary && <span>{t.summary}</span>}
                  <span className="angle">
                    <Lightbulb />
                    {t.angle}
                    <ArrowRight />
                  </span>
                </button>
              </article>
            ))}
          </div>
          {items.length > 4 && (
            <button className="text more" onClick={() => expand(!more)}>
              {more ? '收起热点' : '再看 ' + (items.length - 4) + ' 条'} <ChevronDown />
            </button>
          )}
        </>
      )}
    </>
  )
}

function Commerce({ close, desk }: { close: () => void; desk?: Workspace }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} onCancel={close} aria-label="商单">
      <div className="row">
        <h2>
          <BriefcaseBusiness />
          商单
        </h2>
        <button className="icon" aria-label="关闭" onClick={close}>
          <X />
        </button>
      </div>
      {desk ? (
        <button className="primary wide" onClick={desk.openCommerce}>
          {desk.commerce ? '进入商单制作' : '去管理功能，开启商单制作'} <ArrowRight />
        </button>
      ) : (
        <>
          <p className="muted">
            打开完整工作台，在「管理功能」中勾选「商单制作」，即可导入 Brief。这里的草稿不会一并带过去。
          </p>
          <a className="primary wide" href="../" target="_blank" rel="noreferrer">
            打开完整工作台 <ExternalLink />
          </a>
        </>
      )}
      <p>在完整工作台生成发布文案后，进入发布中心分发。</p>
    </dialog>
  )
}

export default function FourSteps({ desk }: { desk?: Workspace }) {
  const keyName = desk ? guidedKey : key
  const base = desk ? './lite/' : './'
  const [problem, report] = useState('')
  const corpus = useRef(new Map<string, string[]>())
  const [loaded] = useState(() => restore(keyName))
  const lastSaved = useRef(loaded.source)
  const [s, set] = useState(loaded.state)
  const [historyOpen, openHistory] = useState(false)
  const [undoDraft, rememberDraft] = useState<Partial<State>>()
  const [notice, announce] = useState('')
  const [catalog, refresh] = useState(defaults)
  const [adding, show] = useState<Style | true | false>(false)
  const [memory, warn] = useState(false)
  const [copied, status] = useState('')
  const [configuring, configure] = useState(!desk && !s.options)
  const [commercial, setCommercial] = useState(false)
  const options =
    s.options ?? (desk ? { ...standard, voice: desk.voice, checks: true, commerce: desk.commerce } : standard)
  const palette = desk?.palette ?? s.palette ?? 'morandi'
  const dark = desk?.dark ?? s.dark
  function appearance(dark: boolean, palette: Palette) {
    if (desk) desk.appearance(dark, palette)
    else patch({ dark, palette })
  }
  function leave(action: () => void) {
    if (!memory || confirm('这页有内容未保存，请先复制需要的文字。仍要离开吗？')) action()
  }
  useEffect(() => {
    if (!memory) return
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [memory])
  function resetWork(archive: boolean) {
    if (
      archive &&
      (s.idea || s.news || s.chat || s.subject) &&
      !confirm('只把正文放进存稿历史，并清空本次话题和聊天。继续吗？')
    )
      return
    if (!archive && !confirm('清空正文、话题和聊天？已存的历史和文风卡会保留。')) return
    const { draft, idea, news, subject, tab, chat, angle, prompt, free, step } = s
    rememberDraft({ draft, idea, news, subject, tab, chat, angle, prompt, free, step })
    set({ ...s, ...emptyWork, history: archive ? archiveDraft(s) : s.history })
    announce(archive ? '正文已存入历史。' : '已清空当前内容。')
    window.scrollTo(0, 0)
  }
  const fallback = useRef<HTMLTextAreaElement>(null)
  function patch(d: Partial<State>) {
    report('')
    if (['draft', 'idea', 'news', 'subject', 'chat', 'history'].some((k) => k in d)) rememberDraft(undefined)
    announce('')
    set((old) => ({ ...old, ...d }))
  }
  useEffect(() => {
    read('styles', base)
      .then((data) => refresh(styles.parse(data)))
      .catch(() => {})
  }, [])
  useEffect(() => {
    if (!desk) {
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      document.documentElement.dataset.palette = palette
    }
    try {
      if (lastSaved.current === undefined || localStorage.getItem(keyName) !== lastSaved.current) {
        warn(true)
        return
      }
      // Opening a second tab must not rewrite the first tab's saved snapshot.
      if (s === loaded.state) return
      const data = JSON.stringify(s)
      localStorage.setItem(keyName, data)
      lastSaved.current = data
      warn(false)
    } catch {
      warn(true)
    }
  }, [s])
  useEffect(() => {
    window.scrollTo(0, 0)
    status('')
  }, [s.step, configuring])
  const { step, draft, chosen, subject } = s
  const daily = subject?.source === '随手聊聊' && !chosen?.id && chosen?.name === '个人复盘'
  const stats = inspect(draft)
  function removeStyle(st: Style) {
    if (
      !confirm(
        '删除「' +
          st.name +
          '」？' +
          (chosen?.id === st.id ? '将选用默认的「' + catalog[0].name + '」。' : '') +
          '正文和话题会保留。',
      )
    )
      return
    corpus.current.delete(st.id!)
    patch({
      custom: s.custom.filter((v) => v.id !== st.id),
      ...(chosen?.id === st.id ? { chosen: catalog[0], prompt: 0 } : {}),
    })
    announce(chosen?.id === st.id ? '已删除，已选用「' + catalog[0].name + '」。' : '已删除文风卡。')
  }
  const select = (st: Style) => patch({ step: 1, chosen: st, free: false, prompt: 0 })
  const pick = (t: Topic) =>
    patch({
      step: 2,
      free: false,
      prompt: 0,
      subject: t,
      angle: ['自己的事', '自选新闻'].includes(t.source) ? s.angle : undefined,
    })
  const free = () => patch({ step: 2, free: true })
  const guide = () => patch({ free: false, step: !chosen ? 0 : !subject ? 1 : 2 })
  async function copy() {
    try {
      await navigator.clipboard.writeText(draft)
      status('已复制')
    } catch {
      status('请手动复制')
      requestAnimationFrame(() => fallback.current?.select())
    }
  }
  const choices = options.corpus ? [...catalog, ...s.custom] : catalog
  const selected = chosen?.id
    ? choices.find((st) => st.id === chosen.id)
    : catalog.find((st) => st.name === chosen?.name)
  const reviewSources =
    step === 3 &&
    overlap(draft, [
      ...(chosen?.id ? (corpus.current.get(chosen.id) ?? []) : []),
      subject && !['自己的事', '随手聊聊'].includes(subject.source) ? subject.title : '',
      subject?.summary || '',
      !chosen?.id ? chosen?.example || '' : '',
    ])
  const skip = (
    <button className="text skip" onClick={free}>
      <PenLine />
      跳过引导，直接写 <ArrowRight />
    </button>
  )
  return (
    <div className={'workbench stage' + (configuring ? 0 : step)}>
      <style>{fourCSS}</style>
      <header>
        <div className="bar">
          {desk ? (
            <button className="fromGuide" onClick={() => leave(desk.back)}>
              <ArrowLeft />
              工作台
            </button>
          ) : (
            <div className="brand">
              <img src={fox} alt="" />
              织梦者 <em>发帖极简版</em>
            </div>
          )}
          {!configuring && <Distribution draft={draft} />}
          {!configuring && (
            <button aria-label="功能设置" className="settings" onClick={() => configure(true)}>
              <Settings2 />
              <span>功能设置</span>
            </button>
          )}
          <label className="pickPalette">
            <Paint />
            <select
              aria-label="切换配色"
              value={palette}
              onChange={(e) => appearance(dark, e.target.value as Palette)}
            >
              {palettes.map((id) => (
                <option key={id} value={id}>
                  {names[id]}
                </option>
              ))}
            </select>
            <ChevronDown />
          </label>
          <button
            className="icon"
            aria-label={dark ? '切换浅色' : '切换深色'}
            onClick={() => appearance(!dark, palette)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      {configuring ? (
        <OptionsPage
          palette={palette}
          integrated={!!desk}
          setPalette={(p) => appearance(dark, p)}
          initial={desk ? options : s.options}
          save={(options) => {
            patch({ options })
            configure(false)
          }}
          cancel={() => configure(false)}
        />
      ) : (
        <>
          <nav aria-label="写作进度">
            {steps.map(([Icon, label, short, long], i) => {
              const done = i < step && (!s.free || i >= 2)
              return (
                <button
                  key={label}
                  className={'stage' + i + (done ? ' done' : '')}
                  aria-label={label}
                  aria-current={step === i ? 'step' : undefined}
                  disabled={
                    (i === 3 && !draft.trim()) ||
                    (i === 1 && !chosen && !selected) ||
                    (i === 2 && !subject && !draft && !s.free)
                  }
                  onClick={() =>
                    i === 1 && step === 0 && selected
                      ? select(selected)
                      : patch({ step: i, ...(i === 2 && (!subject || !chosen) ? { free: true } : {}) })
                  }
                >
                  <Icon />
                  <span>
                    <small>
                      {done ? (
                        <>
                          <Check /> 已完成
                        </>
                      ) : (
                        '0' + (i + 1)
                      )}
                    </small>
                    <b>{long}</b>
                    <b className="short">{short}</b>
                  </span>
                </button>
              )
            })}
          </nav>
          <main className={'step' + step}>
            {memory && (
              <p role="alert">当前浏览器无法保存，或另一页已更新。离开前请先复制正文和需要的内容。</p>
            )}
            {!memory && notice && (
              <p role="status" className="note">
                {notice}
              </p>
            )}
            {undoDraft && (
              <button
                className="text"
                onClick={() => {
                  patch(undoDraft)
                  rememberDraft(undefined)
                }}
              >
                撤销清空，恢复上次内容
              </button>
            )}
            {step === 0 && (
              <>
                <div className="hero">
                  <div>
                    <h1>想怎么开头？</h1>
                    <p>跟着提示写一条 X 推文。</p>
                    <div className="heroActions">
                      <button
                        className="text chatStart"
                        onClick={() =>
                          patch({ step: 1, chosen: chosen ?? catalog[1], tab: 'chat', free: false })
                        }
                      >
                        <MessageCircle />
                        没想好？聊聊今天
                      </button>
                      {skip}
                    </div>
                  </div>
                  <img src={deskArt} alt="" />
                </div>
                {draft.trim() && (
                  <button className="resume" onClick={() => patch({ step: 2, free: s.free || !subject })}>
                    <PencilLine />
                    继续草稿<span>{draft}</span>
                    <ArrowRight />
                  </button>
                )}
                <div className="row sectionHead">
                  <h2>对标风格</h2>
                  <small>选一种适合这件事的写法</small>
                </div>
                <div className="grid">
                  {choices.map((st, i) => {
                    const Icon = icons[i] && i < catalog.length ? icons[i] : AtSign
                    return (
                      <div key={st.id ?? i} className={st.id ? 'customCard' : ''}>
                        <button
                          className="panel choice"
                          aria-pressed={st === selected}
                          onClick={() => patch({ chosen: st, prompt: 0 })}
                        >
                          <span className="symbol">
                            <Icon />
                          </span>
                          <span>
                            <strong>{st.name}</strong>
                            <span className="feature">
                              {st.description ?? [st.hook, st.tone, st.ending].filter(Boolean).join(' · ')}
                            </span>
                            <span className="sample">{st.id ? st.pace : st.example}</span>
                          </span>
                          <span className="mark">
                            <Check />
                          </span>
                        </button>
                        {st.id && (
                          <div className="manage">
                            <button className="text" aria-label={'编辑 ' + st.name} onClick={() => show(st)}>
                              <PencilLine />
                              编辑
                            </button>
                            <button
                              className="text danger"
                              aria-label={'删除 ' + st.name}
                              onClick={() => removeStyle(st)}
                            >
                              删除
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
                {options.corpus && (
                  <button className="add" onClick={() => show(true)}>
                    <UserRoundPlus />
                    文风提炼<span>导入我的语料或添加对标账号</span>
                    <Plus />
                  </button>
                )}
                <button
                  className="primary next wide"
                  disabled={!selected}
                  onClick={() => selected && select(selected)}
                >
                  下一步，找话题 <ArrowRight />
                </button>
                {adding && (
                  <Custom
                    initial={adding === true ? undefined : adding}
                    choices={choices}
                    save={(st, samples) => {
                      if (samples) corpus.current.set(st.id!, samples)
                      if (adding === true)
                        patch({ step: 1, chosen: st, free: false, prompt: 0, custom: [st, ...s.custom] })
                      else
                        patch({
                          custom: s.custom.map((v) => (v.id === st.id ? st : v)),
                          ...(chosen?.id === st.id ? { chosen: st } : {}),
                        })
                      show(false)
                    }}
                    close={() => show(false)}
                  />
                )}
              </>
            )}
            {step > 0 && (
              <div className="row back">
                <button className="text" onClick={() => patch({ step: step === 2 && s.free ? 0 : step - 1 })}>
                  <ArrowLeft />
                  {step === 1 ? '重选对标' : step === 3 ? '返回修改' : s.free ? '回到首页' : '更换话题'}
                </button>
                {step === 1 ? (
                  <>{skip}</>
                ) : step === 2 ? (
                  <button className="text" onClick={s.free ? guide : free}>
                    {s.free ? '跟着引导写' : '切换自由写'}
                  </button>
                ) : null}
              </div>
            )}
            {step === 1 && (
              <>
                <small className="chosen">
                  {s.tab === 'chat'
                    ? '回答和补充都只保存在当前浏览器。'
                    : [chosen?.name, chosen?.hook, chosen?.pace, chosen?.tone].join(' · ')}
                </small>
                <Topics base={base} options={options} s={s} patch={patch} pick={pick} />
              </>
            )}
            {step === 2 && (
              <>
                <h1>{s.free ? '自由写一条推文' : '把想法写下来'}</h1>
                {!s.free && subject && chosen && (
                  <section className="panel guide">
                    <div className="row">
                      <small>{subject.source}</small>
                      {subject.url && (
                        <a href={subject.url} target="_blank" rel="noreferrer">
                          查看原文 <ExternalLink />
                        </a>
                      )}
                    </div>
                    <strong>{subject.title}</strong>
                    <Angles topic={subject} index={s.angle} select={(angle) => patch({ angle })} />
                    <div className="hint">
                      {daily ? (
                        '用自己的话讲一件小事。想写几句都可以。'
                      ) : (
                        <>
                          <b>{chosen.name}</b> · {chosen.hook} · {chosen.pace} · {chosen.tone}
                          {chosen.ending && ' · ' + chosen.ending}
                        </>
                      )}
                    </div>
                    {options.corpus && chosen.evidence && (
                      <details>
                        <summary>查看提炼依据和常用表达</summary>
                        <p>{chosen.evidence}</p>
                        <p>{chosen.phrases}</p>
                      </details>
                    )}
                    <div className="tabs">
                      {['开头', '展开', '收尾'].map((t, i) => (
                        <button key={t} aria-pressed={s.prompt === i} onClick={() => patch({ prompt: i })}>
                          {i + 1} {t}
                        </button>
                      ))}
                    </div>
                    <p className="question" aria-live="polite">
                      <b>
                        {
                          [
                            '先说当时的场景，或直接说结论。',
                            '补一个你亲眼见过或核实过的细节。',
                            '想听听读者怎么说？留一个他们能回答的问题。',
                          ][s.prompt]
                        }
                      </b>
                      {daily ? everydayQuestion(subject.title, s.prompt) : chosen.questions[s.prompt]}
                    </p>
                  </section>
                )}
                <div className="panel edit">
                  <Dictation
                    label="推文正文"
                    voice={options.voice}
                    rows={s.free ? 10 : 6}
                    value={draft}
                    set={(draft) => patch({ draft })}
                    placeholder={s.free ? '写下你想分享的事…' : '写下你的观察、经历或判断。你是怎么知道的？'}
                  />
                  <div className="row">
                    <small className={stats.weight > 280 ? 'warning' : ''}>
                      {stats.count} 字 · 约 {stats.weight}/280
                    </small>
                    <button
                      className="primary next"
                      aria-label="预览推文"
                      disabled={!draft.trim()}
                      onClick={() => patch({ step: 3 })}
                    >
                      下一步，预览 <ArrowRight />
                    </button>
                  </div>
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <h1>发之前，读一遍</h1>
                <article className="panel tweet">
                  <div className="row">
                    <img src={fox} alt="" />
                    <b>
                      我 <small>@me</small>
                    </b>
                    <small>推文预览</small>
                  </div>
                  <p>{draft}</p>
                  <small className={stats.weight > 280 ? 'warning' : ''}>
                    {stats.count} 字 · 估算 {stats.weight}/280{' '}
                    {stats.weight > 280 && ' · 标准推文可能超长，建议精简'}
                  </small>
                </article>
                {reviewSources && (
                  <p className="note" role="alert">
                    有连续文字和本次参考材料相同。核对引用和出处，再补上你自己的观察或判断。
                  </p>
                )}
                {options.checks && (
                  <section className="panel checks">
                    <h2>
                      <ScanText />
                      发前检查
                    </h2>
                    {!s.free && subject && subject.source !== '自己的事' && (
                      <p>
                        <b>观点</b>读者能看出哪一句是你的观察、判断或疑问吗？
                      </p>
                    )}
                    {stats.tips.map((t, i) => (
                      <p key={i}>
                        <b>{['开头', '分段', '外链'][i]}</b>
                        {t}
                      </p>
                    ))}
                  </section>
                )}
                <div className="row actions">
                  <button className="text" onClick={() => patch({ step: 2 })}>
                    <PenLine />
                    再改一改
                  </button>
                  <button className="primary next" onClick={copy}>
                    {copied === '已复制' ? <Check /> : <Copy />}
                    {copied || '复制推文'}
                  </button>
                </div>
                <DistributeDraft />
                {desk && (
                  <>
                    <button
                      className="wide primary transfer"
                      onClick={() => {
                        if (!desk.transfer(draft)) report('未能存入工作台。请复制正文，再返回核对存储情况。')
                      }}
                    >
                      送到推文工作台继续编辑 <ArrowRight />
                    </button>
                    <small>只复制正文，原工作台里正在写的稿件会保留在写作记录中。</small>
                    {problem && <p role="alert">{problem}</p>}
                  </>
                )}
                <div aria-live="polite">
                  {copied === '已复制' ? (
                    <div className="note row">
                      已复制，去 X 粘贴后发布。
                      <a href="https://x.com/compose/post" target="_blank" rel="noreferrer">
                        打开 X <ExternalLink />
                      </a>
                    </div>
                  ) : copied ? (
                    <div className="note">
                      浏览器未允许复制，请选中下方正文复制。
                      <textarea ref={fallback} readOnly value={draft} />
                    </div>
                  ) : null}
                </div>
              </>
            )}
            <div className="workActions">
              <button className="text" onClick={() => openHistory(true)}>
                存稿历史（{s.history?.length ?? 0}）
              </button>
              {draft.trim() && (
                <button className="text" onClick={() => resetWork(true)}>
                  存稿并新写
                </button>
              )}
              {(draft || s.idea || s.news || subject || s.chat) && (
                <button className="text danger" onClick={() => resetWork(false)}>
                  清空当前
                </button>
              )}
            </div>
            {historyOpen && <History s={s} patch={patch} close={() => openHistory(false)} />}
            {(options.full || options.commerce) && (
              <div className="extensions">
                {options.commerce && (
                  <button onClick={() => setCommercial(true)}>
                    <BriefcaseBusiness />
                    商单
                  </button>
                )}
                {!desk && options.full && (
                  <a href="../" target="_blank" rel="noreferrer">
                    <Layers />
                    完整工作台
                    <ExternalLink />
                  </a>
                )}
              </div>
            )}
            {commercial && (
              <Commerce
                desk={desk && { ...desk, openCommerce: () => leave(desk.openCommerce) }}
                close={() => setCommercial(false)}
              />
            )}
            <footer>
              <LockKeyhole />
              {memory ? '本次内容仅在页面中暂存' : '草稿仅保存在当前浏览器'}
            </footer>
          </main>
        </>
      )}
    </div>
  )
}
