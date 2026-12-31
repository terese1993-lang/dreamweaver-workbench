import { DistributeDraft } from './Distribution'
import { MindMap, Sources, linksIn } from './MindMap'
import { useVisible } from './features'
import { Shelf, Organize, FolderSelect } from './folders'
import { item as itemSchema, validDate, folderOf, folders, destination, unfiled } from './data'
import { TweetTools, Readback } from './tweet-tools'
import { cue, makePlan } from './tweet-plan'
import { context } from './agent'
import { readPhoto, storePhotos, type Photo } from './photos'
import { Gallery, useImages, Modal } from './photos-ui'
import { VoiceText } from './voice'
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ArrowLeft,
  Lightbulb,
  MessagesSquare,
  BookOpen,
  Layers,
  BriefcaseBusiness,
  MessageCircleHeart,
  PenLine,
  Plus,
  Image,
  ClipboardCheck,
  Clapperboard,
  NotebookPen,
  Network,
  Search,
  History,
  Feather,
} from 'lucide-react'
import { type Props, Fields, Select, AI, CopyButton } from './common'
import {
  types,
  day,
  id,
  starts,
  novelStart,
  scriptStart,
  empty,
  questions,
  material,
  audience,
  stages,
  prompts,
  tags,
  clip,
  type Item,
  type Flow,
} from './data'
import { directions, ScriptPicker, ScriptTools, ScriptExample } from './writing-tools'
import { scriptModes } from './screenplay'
import { ideas, type link } from './connect'
const icons = [Lightbulb, MessagesSquare, MessageCircleHeart, Layers, BookOpen, BriefcaseBusiness]
const base = { tags: '', level: '仅自留', kind: '情绪触动', role: '素材' } as const
function newNote(): Item {
  return { ...base, id: id(), date: day(), text: '', q: '随手记' }
}
function noteTitle(i: Item) {
  return i.q === '随手记'
    ? (
        { 故事碎片: '暂时拿掉的好点子', 评论与交流: '从评论区带回来的一句话', 情绪触动: '随手记' } as Record<
          string,
          string
        >
      )[i.kind] || i.kind
    : i.q
}
function Note({ i, location }: { i: Item; location?: string }) {
  return (
    <>
      <div className="note-meta">
        <span className="note-date">{i.date}</span>
        <span className="note-kind">{i.kind}</span>
        <span className="note-level">· {i.level}</span>
        {location && <span> / {location}</span>}
      </div>
      <strong>{i.q}</strong>
      <p className="raw">{i.text}</p>
      <Sources text={i.text} />
      <Gallery images={i.images} />
      {tags(i).length > 0 && (
        <div className="row">
          {tags(i).map((t, k) => (
            <em key={k}>#{t}</em>
          ))}
        </div>
      )}
    </>
  )
}
export function Write({ guard, db, save, start, say, go, updateItems }: Props) {
  const show = useVisible()
  const tweets = db.history.filter((h) => h.start < novelStart)
  const f = db.flow,
    patch = (o: Partial<Flow>) =>
      save({ flow: { ...f, ...o } }, !o.phase && !(Object.hasOwn(o, 'shot') && o.shot === undefined))
  const all = material(f, db.items)
  const script = f.start === scriptStart,
    novel = f.start === novelStart
  const visible = all.filter((i) => i.level === '可公开' && i.role === '素材')
  const input = f.phase === 'ask' && f.level === '可公开' && questions(f)[f.step] !== audience ? f.input : ''
  const guides = directions(f.start)
  const guide = guides[f.guide ?? 0]
  const who = all.findLast((x) => x.role === '受众')
  const qs = questions(f),
    q = qs[f.step],
    count = db.items.filter((i) => i.date === day()).length
  const quick = db.quickKind ?? '情绪触动'
  const [quickFolder, setQuickFolder] = useState(() => {
    try {
      return sessionStorage.getItem('dwp.quick.folder') ?? ''
    } catch {
      return ''
    }
  })
  useEffect(() => {
    try {
      sessionStorage.setItem('dwp.quick.folder', quickFolder)
    } catch {}
  }, [quickFolder])
  const [scope, setScope] = useState<Item['level']>('仅自留')
  const uploads = useImages(
    show('library') && f.phase === 'home',
    () => {
      const field = document.querySelector<HTMLTextAreaElement>('.paper textarea')
      field?.focus({ preventScroll: true })
      field?.scrollIntoView({ block: 'center' })
    },
    say,
  )
  function storeQuick() {
    return uploads.commit((images) => {
      const i = {
        ...newNote(),
        text: db.quick.trim() ? db.quick : '图片灵感',
        kind: quick,
        folder: quickFolder ? destination(db, quickFolder) : undefined,
        level: scope,
        ...(images.length ? { images } : {}),
      }
      if (!updateItems({ items: [{ ...i, q: noteTitle(i) }, ...db.items], quick: '' })) return false
      setScope('仅自留')
      setQuickFolder('')
      say('便签已收入灵感库')
    })
  }
  useLayoutEffect(() => {
    guard.current =
      uploads.has || uploads.processing
        ? { busy: uploads.processing, save: storeQuick, discard: uploads.clear }
        : null
    return () => {
      guard.current = null
    }
  })
  const editor = useRef<HTMLTextAreaElement>(null)
  const [beatIndex, setBeatIndex] = useState(0)
  const tweet = !script && !novel
  const free = tweet && f.phase === 'draft' && !!f.freeFrom
  const preview = tweet && f.phase === 'draft' && f.preview && !!f.draft.trim()
  const plan = tweet && !free && f.phase === 'draft' && !f.planPaused ? f.plan : undefined
  const stepName = preview ? 'preview' : f.phase
  useLayoutEffect(() => {
    if (tweet) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [stepName, free, tweet, f.step])
  function move(next: 'ask' | 'choose' | 'draft' | 'preview') {
    if (next === 'preview') patch({ phase: 'draft', preview: true })
    else patch({ phase: next, preview: false, freeFrom: undefined })
  }
  function toggleGuide() {
    if (free) move(f.freeFrom!)
    else if (f.phase !== 'home') patch({ phase: 'draft', freeFrom: f.phase, preview: false })
  }
  function reviewDraft() {
    if (db.review && db.review !== f.draft && !confirm('替换体检台里的原文？')) return
    if (save({ review: f.draft, reviewPlan: plan })) go(2)
  }
  const toCheck = show('check') && tweet && (
    <button disabled={!f.draft.trim()} onClick={reviewDraft}>
      写好了，去体检 <ArrowRight />
    </button>
  )
  function design() {
    if (f.phase === 'ask') {
      answer(!f.input.trim(), true, true)
    } else patch({ phase: 'draft', plan: f.plan ?? makePlan(), planPaused: false })
    jumpToDesign()
  }
  function jumpToDesign() {
    requestAnimationFrame(() => {
      const panel = document.getElementById('tweet-tools')
      panel?.focus({ preventScroll: true })
      panel?.scrollIntoView({ block: 'start' })
    })
  }
  function locate(part?: { start: number; text: string }) {
    const area = editor.current
    area?.focus({ preventScroll: true })
    if (part) area?.setSelectionRange(part.start, part.start + part.text.length)
    area?.scrollIntoView({ block: 'center' })
  }
  function home() {
    setBeatIndex(0)
    if (!save({ history: [f, ...db.history], flow: empty() })) return
    if (script || novel) go(7)
    window.scrollTo(0, 0)
  }
  function answer(skip = false, finish = false, design = false) {
    const item: Item = {
      id: id(),
      date: day(),
      q,
      text: f.input,
      folder: destination(db, script ? 'script' : novel ? 'novel' : 'x'),
      kind: f.kind,
      level: f.level,
      tags: f.tags,
      role: q === audience ? '受众' : '素材',
    }
    const last = finish || f.step === qs.length - 1
    if (
      !save({
        items: skip ? db.items : [item, ...db.items],
        flow: {
          ...f,
          answers: skip ? f.answers : [...f.answers, item.id],
          input: '',
          tags: '',
          level: '仅自留',
          step: !last || (tweet && !skip && f.step < qs.length - 1) ? f.step + 1 : f.step,
          phase: last ? (script || design ? 'draft' : 'choose') : 'ask',
          ...(design ? { plan: f.plan ?? makePlan(), planPaused: false } : {}),
        },
      })
    )
      return
    if (!skip) say(show('library') ? '这条回答已收入灵感库' : '回答已保存')
  }
  function storePart() {
    const e = editor.current!,
      s = e.value.slice(e.selectionStart, e.selectionEnd)
    if (!s.trim()) {
      say('先在稿子里选中想留下的片段')
      return
    }
    if (
      !save({
        items: [
          {
            ...newNote(),
            q: '从草稿里暂时拿掉的点子',
            text: s,
            folder: destination(db, script ? 'script' : novel ? 'novel' : 'x'),
            kind: script ? '剧本' : novel ? '小说' : '故事碎片',
          },
          ...db.items,
        ],
        flow: { ...f, draft: e.value.slice(0, e.selectionStart) + e.value.slice(e.selectionEnd) },
      })
    )
      return
    say('片段已移到灵感库，仅自留')
  }
  if (f.phase === 'home')
    return (
      <>
        <div className="hero">
          <div>
            <small>
              <Feather /> 陪我写出第一句
            </small>
            <h1>
              今天，想写点什么<span>？</span>
            </h1>
            <p>先聊一件小事，选个角度写正文，最后预览并复制。</p>
            <div className="row">
              <button className="primary" onClick={() => start(0)}>
                <PenLine /> 跟着问题写
              </button>
              <button onClick={() => start(0, [], '', 'free')}>跳过引导，直接写</button>
            </div>
          </div>
          <img src="./desk.svg" alt="趴在笔记本上写作的小狐狸" />
        </div>
        {tweets.length > 0 && (
          <details>
            <summary>
              <History /> 接着上次写 · {tweets.length} 份记录
            </summary>
            {tweets.map((h, k) => (
              <button key={k} onClick={() => save({ flow: h, history: db.history.filter((x) => x !== h) })}>
                {h.plan && !h.planPaused ? '推文设计 · ' + h.plan.reward : starts[h.start][0]}
                {h.start === scriptStart && ' · ' + (h.scriptMode ?? scriptModes[0])} ·{' '}
                {clip(
                  h.draft ||
                    h.input ||
                    h.plan?.beats.find((b) => b.note)?.note ||
                    h.shot?.join(' ') ||
                    material(h, db.items)[0]?.text ||
                    '刚开始',
                  24,
                )}
              </button>
            ))}
          </details>
        )}
        <div className="workspace" style={show('library') ? undefined : { gridTemplateColumns: '100%' }}>
          <div>
            <h2>
              X 推文 <small>选个起点</small>
              {show('check') && (
                <button className="link" onClick={() => go(2)}>
                  <ClipboardCheck /> 写好了，去体检
                </button>
              )}
            </h2>
            <div className="starts">
              {starts.slice(0, novelStart).map(([name, sub], k) => {
                const Icon = icons[k]
                return (
                  <button className={'tile t' + k} key={name} onClick={() => start(k)}>
                    <span className="icon">
                      <Icon />
                    </span>
                    <ArrowUpRight />
                    <strong>{name}</strong>
                    <small>{sub}</small>
                  </button>
                )
              })}
            </div>
            <button className="bridge tweet-entry" onClick={() => start(0, [], '', true)}>
              <Clapperboard />
              <div>
                推文设计<small>安排情绪、爽点和三段钩子</small>
              </div>
              <ArrowRight />
            </button>
          </div>
          {show('library') && (
            <div>
              <h2>
                灵感便签{' '}
                <button className="link" onClick={() => go(1)}>
                  去灵感库 <ArrowRight />
                </button>
              </h2>
              <div className="paper">
                <div className="row">
                  <PenLine /> 随手记 <span className="spacer" />
                  <small>今天已收 {count} 条</small>
                </div>
                <VoiceText
                  aria-label="随手记"
                  value={db.quick}
                  onText={(text) => save({ quick: text }, true)}
                  placeholder="刚刚想吐槽的事，评论里没说完的话，都可以先放这儿…"
                />
                {uploads.input}
                {uploads.preview}
                <FolderSelect
                  db={db}
                  value={quickFolder}
                  set={setQuickFolder}
                  label="便签文件夹"
                  empty="根据类型自动归档"
                />
                <div className="row">
                  <select
                    aria-label="便签类型"
                    value={quick}
                    onChange={(e) => save({ quickKind: e.target.value as Item['kind'] })}
                  >
                    {types.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <select
                    aria-label="便签公开范围"
                    value={scope}
                    onChange={(e) => setScope(e.target.value as Item['level'])}
                  >
                    {['仅自留', '需匿名', '可公开'].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <button disabled={uploads.busy || (!db.quick.trim() && !uploads.has)} onClick={storeQuick}>
                  <Plus />
                  收入灵感库
                </button>
              </div>
              <button className="bridge" onClick={() => go(1)}>
                <Network />
                <div>
                  看看灵感之间的联系<small>把不同日子的碎片串起来</small>
                </div>
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
      </>
    )
  return (
    <>
      <div className="row">
        <button className="link" onClick={home}>
          <ArrowLeft /> 保存进度，换个起点
        </button>
        {tweet && !preview && (
          <>
            <span className="spacer" />
            <button className="link" onClick={toggleGuide}>
              {free ? '回到引导' : f.phase === 'draft' ? '自由写作' : '跳过引导，直接写'}
            </button>
          </>
        )}
      </div>
      <div className={tweet ? 'row tweet-heading' : undefined}>
        <h1>
          {preview
            ? '推文预览'
            : free
              ? '自由写作'
              : tweet && f.phase !== 'ask'
                ? 'X 推文'
                : starts[f.start][0]}
        </h1>
        {tweet && !free && !preview && (
          <button className="link" onClick={plan ? () => patch({ planPaused: true }) : design}>
            <Clapperboard />
            {plan
              ? '暂停推文设计'
              : f.phase === 'ask' && f.input.trim()
                ? '收好回答，去设计推文'
                : f.plan
                  ? '继续推文设计'
                  : '设计推文 · 情绪、爽点与钩子'}
          </button>
        )}
      </div>
      {tweet && !free && (
        <nav className="tweet-steps" aria-label="写推文">
          {(
            [
              ['ask', '找素材'],
              ['choose', '选角度'],
              ['draft', '写正文'],
              ['preview', '预览'],
            ] as const
          ).map(([key, name], i) => (
            <button
              key={key}
              aria-current={key === stepName ? 'step' : undefined}
              disabled={key === 'preview' && !f.draft.trim()}
              onClick={() => move(key)}
            >
              <span>{i + 1}</span>
              {name}
            </button>
          ))}
        </nav>
      )}
      {preview ? (
        <section className="tweet-final">
          <small>正文 · {Array.from(f.draft).length} 个字符</small>
          <p className="raw">{f.draft}</p>
          <p className="muted">核对一下人名、数字和引用。复制时只取正文。</p>
          <div className="row">
            <button onClick={() => patch({ preview: false })}>
              <ArrowLeft />
              返回修改
            </button>
            <CopyButton text={f.draft} title="复制推文" primary />
            <DistributeDraft />
            {toCheck}
          </div>
        </section>
      ) : (
        <div className={free ? 'columns free-write' : plan ? 'columns tweet-columns' : 'columns'}>
          <section>
            {script &&
              (f.phase === 'draft' || f.step === 0 ? (
                <ScriptPicker f={f} patch={patch} />
              ) : (
                <h3>{f.scriptMode ?? scriptModes[0]}</h3>
              ))}
            {f.phase === 'ask' ? (
              <>
                <div className="quiz-meta">
                  <span className="quiz-badge">
                    第 {f.step + 1} / {qs.length} 题
                  </span>
                  <small>{show('library') ? '回答后自动收入灵感库' : '回答后自动保存'}</small>
                </div>
                {!tweet && <progress max={qs.length} value={f.step + 1} />}
                <h2>{q}</h2>
                {q === audience && (
                  <div className="row">
                    {['刚入行的朋友', '一直在看的老读者', '跟我有同样困扰的人'].map((x) => (
                      <button key={x} onClick={() => patch({ input: x })}>
                        {x}
                      </button>
                    ))}
                  </div>
                )}
                <VoiceText
                  key={q}
                  aria-label="我的回答"
                  placeholder={show('voice') ? '直接打字，或者按下面的按钮说给我听…' : '写下你想到的那句话…'}
                  value={f.input}
                  onText={(text) => patch({ input: text })}
                />
                <Fields v={f} set={patch} privacyOnly={tweet && !show('library')} />
                <p className="muted">
                  自留和需匿名的原话只作本地参考。{tweet && '随时可以点上方步骤，回来继续答。'}
                </p>
                <div className="row">
                  <button className="primary" disabled={!f.input.trim()} onClick={() => answer()}>
                    {f.step === qs.length - 1
                      ? script
                        ? '收好，去写剧本'
                        : '收好，选个角度'
                      : '收好，下一题'}
                    <ArrowRight />
                  </button>
                  {tweet && f.step < qs.length - 1 && f.input.trim() && (
                    <button onClick={() => answer(false, true)}>收好，选个角度</button>
                  )}
                  {(!tweet || !f.input.trim()) && (
                    <button
                      onClick={() => {
                        if (!f.input.trim() || confirm('跳过后不保存输入框里的文字，继续？')) answer(true)
                      }}
                    >
                      跳过
                    </button>
                  )}
                  {script && f.step < qs.length - 1 && (
                    <button className="link" onClick={() => answer(!f.input.trim(), true)}>
                      {f.input.trim() ? '收好，直接去草稿' : '直接去草稿'}
                    </button>
                  )}
                </div>
              </>
            ) : f.phase === 'choose' ? (
              <>
                <h2>你想从哪儿写起？</h2>
                {who && !novel && <p>写给 {who.text}</p>}
                <p className="muted">选一个问题想想，或者直接写下第一句。问题和素材都不会自动填进正文。</p>
                {guides.map(([label, question], i) => (
                  <button key={label} className="choice" onClick={() => patch({ phase: 'draft', guide: i })}>
                    <small>{label}</small>
                    {question}
                  </button>
                ))}
                <VoiceText
                  aria-label="自写开头"
                  placeholder="我想这样开头…"
                  value={f.draft}
                  onText={(draft) => patch({ draft })}
                />
                <button className={tweet ? 'primary' : undefined} onClick={() => patch({ phase: 'draft' })}>
                  {f.draft.trim() ? '接着自己写' : '打开空白草稿'}
                </button>
              </>
            ) : (
              <>
                {free ? null : script ? (
                  <p className="muted">可以直接写，也可以粘贴原稿。下方有当前任务的模板和写法。</p>
                ) : (
                  <div className="row">
                    <strong>{plan ? cue(plan, beatIndex) : guide[f.draft.trim() ? 2 : 1]}</strong>
                    <button
                      className="link"
                      onClick={() =>
                        plan
                          ? setBeatIndex((beatIndex + 1) % 3)
                          : patch({ guide: ((f.guide ?? 0) + 1) % guides.length })
                      }
                    >
                      {plan ? '换一段' : '换个问题'}
                    </button>
                  </div>
                )}
                {plan && (
                  <button className="link tweet-jump" onClick={jumpToDesign}>
                    回到推文设计
                  </button>
                )}
                <VoiceText
                  aria-label={script ? '剧本草稿' : novel ? '小说草稿' : '试写草稿'}
                  placeholder={script ? '在这里写剧本，或贴入这次使用的原稿…' : '写下你自己的话…'}
                  ref={editor}
                  className="draft"
                  value={f.draft}
                  onText={(text) => patch({ draft: text })}
                />
                <div className="row">
                  {tweet && (
                    <button className="primary" disabled={!f.draft.trim()} onClick={() => move('preview')}>
                      预览推文 <ArrowRight />
                    </button>
                  )}
                  <CopyButton text={f.draft} />
                  <DistributeDraft />
                  {toCheck}
                </div>
                {!free && (
                  <div className="row draft-options">
                    {show('library') && <button onClick={storePart}>把选中片段移到灵感库</button>}
                    {!script && (
                      <button
                        onClick={() => {
                          save({
                            history: [f, ...db.history],
                            flow: { ...f, phase: 'choose', draft: '', guide: undefined },
                          })
                        }}
                      >
                        另试一个开头
                      </button>
                    )}
                  </div>
                )}
                {plan && <Readback plan={plan} text={f.draft} locate={locate} />}
                {script && <ScriptTools key={f.scriptMode} f={f} items={all} patch={patch} />}
              </>
            )}
            {!script && !free && (
              <AI
                title="请 Agent 追问下一题"
                task={
                  '根据' +
                  (novel ? '小说中人物眼下的动作、动机和对方的回应' : '推文中的具体经历、证据和个人判断') +
                  '，紧接最新内容只追问一个问题，帮助作者自己继续写。严禁给出示例句。'
                }
                items={visible}
                data={
                  f.draft.trim() || input.trim() || visible.length
                    ? JSON.stringify(
                        {
                          稿型: novel ? '小说' : 'X 推文',
                          当前草稿: f.draft,
                          当前回答: input || undefined,
                          当前问题: input ? q : undefined,
                          素材: context(visible),
                        },
                        null,
                        2,
                      )
                    : ''
                }
                emptyHint="写下草稿或带入可公开的素材。自留、需匿名和受众回答不带入。"
              />
            )}
          </section>
          {!free && (
            <section>
              {plan && (
                <TweetTools
                  index={beatIndex}
                  focus={setBeatIndex}
                  plan={plan}
                  change={(plan) => patch({ plan })}
                  draft={f.draft}
                  items={all}
                  back={() => locate()}
                />
              )}
              <h3>这次用到的灵感</h3>
              {tweet && f.input.trim() && f.phase !== 'ask' && (
                <button className="link" onClick={() => move('ask')}>
                  第 {f.step + 1} 题还没答完，继续填写
                </button>
              )}
              {!all.length && (
                <p className="muted">
                  {tweet
                    ? '答过的原话会留在这里。选角度、写正文时，你可以把标为「可公开」的素材逐条加进正文。'
                    : '答过的原话会留在这里，暂时用不上的也可以以后再看。'}
                </p>
              )}
              {all.map((i) => (
                <div className="fragment" key={i.id}>
                  <Note i={i} />
                  {tweet && f.phase !== 'ask' && i.level === '可公开' && i.role === '素材' && (
                    <button
                      className="link"
                      disabled={f.draft === i.text || f.draft.endsWith('\n' + i.text)}
                      onClick={() => {
                        patch({ phase: 'draft', draft: f.draft ? f.draft + '\n' + i.text : i.text })
                        requestAnimationFrame(() => locate())
                      }}
                    >
                      把这句加到正文末尾
                    </button>
                  )}
                </div>
              ))}
              {show('library') && db.items.some((i) => i.images?.length && !f.answers.includes(i.id)) && (
                <details>
                  <summary>
                    <Image /> 勾选带图灵感
                  </summary>
                  {db.items
                    .filter((i) => i.images?.length && !f.answers.includes(i.id))
                    .map((i) => (
                      <label key={i.id} className="inline">
                        <input
                          type="checkbox"
                          checked={f.refs.includes(i.id)}
                          onChange={(e) =>
                            patch({
                              refs: e.target.checked ? [...f.refs, i.id] : f.refs.filter((x) => x !== i.id),
                            })
                          }
                        />
                        {i.date} · {clip(i.text, 20)} · {i.images!.length} 张 · {i.level}
                      </label>
                    ))}
                </details>
              )}
              {show('library') && (
                <button className="link" onClick={() => go(1)}>
                  打开灵感库 <ArrowRight />
                </button>
              )}
              {script && <ScriptExample />}
            </section>
          )}
        </div>
      )}
    </>
  )
}
export function Library({ guard, db, updateItems, start, say }: Props) {
  const show = useVisible()
  const [mapping, mapOpen] = useState(false)
  const [paste, setPaste] = useState('')
  const [reading, read] = useState(false)
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])
  function collect(text: string) {
    if (!linksIn(text).length) return say('请粘贴含 http 或 https 地址的文字')
    const note = { ...blank(), text: text.trim(), q: '收藏链接' }
    if (updateItems({ items: [note, ...db.items] })) {
      if (paste === text) setPaste('')
      enter(folder)
      say('链接已收进灵感库，仅在本地保存')
    }
  }
  async function clipboard() {
    read(true)
    try {
      const clips = await navigator.clipboard.read()
      if (!active.current) return
      for (const clip of clips) {
        const image = clip.types.find((t) => t.startsWith('image/'))
        if (image) {
          const file = new File([await clip.getType(image)], '截图.png', { type: image })
          if (active.current) await uploads.add([file])
          return
        }
        if (clip.types.includes('text/plain')) {
          const text = await (await clip.getType('text/plain')).text()
          if (active.current) collect(text)
          return
        }
      }
      say('未找到截图或链接')
    } catch {
      say('无法读取剪贴板，请手动粘贴链接或添加图片')
    } finally {
      read(false)
    }
  }
  const [folder, openFolder] = useState('')
  const [bulk, organize] = useState(false)
  function blank() {
    return { ...newNote(), folder: folder || undefined }
  }
  const [saved] = useState<{ edit: Item; base?: Item } | null>(() => {
    try {
      return JSON.parse(sessionStorage.getItem('dwp.note.edit') ?? 'null')
    } catch {
      return null
    }
  })
  const initial = useRef(saved?.base)
  const [edit, change] = useState<Item | null>(saved?.edit ?? null),
    [search, set] = useState(''),
    [date, calendar] = useState(''),
    [kind, filter] = useState('全部'),
    [pick, select] = useState<string[]>([]),
    [limit, more] = useState(12)
  const [pictures, showPictures] = useState(false)
  const uploads = useImages(
    true,
    () => {
      change((current) => current ?? blank())
      requestAnimationFrame(focusEditor)
    },
    say,
    'dwp.note.photos',
  )
  function focusEditor() {
    const area = document.querySelector<HTMLTextAreaElement>('[aria-label="素材原话"]')
    area?.focus({ preventScroll: true })
    area?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
  useLayoutEffect(() => {
    if (edit) focusEditor()
  }, [edit?.id])
  // Keep the original blobs alive while another tab can remove its references.
  const originalImages = useRef(new Map<string, Promise<Photo | null>>())
  useLayoutEffect(() => {
    const originals = originalImages.current
    originals.clear()
    for (const k of edit?.images ?? [])
      originals.set(
        k,
        Promise.all([readPhoto(k, 'full'), readPhoto(k, 'thumb')])
          .then(([full, thumb]) => ({ id: id(), full, thumb }))
          .catch(() => null),
      )
  }, [edit?.id])
  const current = db.items.find((x) => x.id === edit?.id)
  const conflict =
    !!edit &&
    JSON.stringify(initial.current && itemSchema.safeParse(initial.current).data) !==
      JSON.stringify(current && itemSchema.parse(current))
  useLayoutEffect(() => {
    try {
      if (edit) sessionStorage.setItem('dwp.note.edit', JSON.stringify({ edit, base: initial.current }))
      else {
        sessionStorage.removeItem('dwp.note.edit')
        initial.current = undefined
      }
    } catch {
      if (edit) say('无法暂存，请先保存再刷新')
    }
  }, [edit])
  function discard() {
    uploads.clear()
    change(null)
    try {
      sessionStorage.removeItem('dwp.note.edit')
    } catch {}
  }
  async function storeNote() {
    if (edit?.folder && edit.folder !== unfiled && destination(db, edit.folder) === unfiled) {
      say('目标文件夹已删除，请重新选择所在文件夹')
      return Promise.resolve(false)
    }
    if (
      !edit ||
      !validDate(edit.date) ||
      !edit.q.trim() ||
      (!edit.text.trim() && !edit.images?.length && !uploads.has)
    ) {
      say('请检查日期、原始问题及灵感内容')
      return Promise.resolve(false)
    }
    const removed = (edit.images ?? []).filter((k) => conflict && !current?.images?.includes(k))
    if (!removed.length) return uploads.commit((ids) => commit(ids, edit.images))
    try {
      const copies = await Promise.all(removed.map((k) => originalImages.current.get(k)))
      if (!copies.every((p): p is Photo => !!p)) throw Error()
      await storePhotos(copies)
      const existing = edit.images?.map((k) => copies[removed.indexOf(k)]?.id ?? k)
      return uploads.commit((ids) => commit(ids, existing))
    } catch {
      say('原图已被另一页移除。请核对并移除缺失的图片或重新添加。')
      return false
    }
  }
  useLayoutEffect(() => {
    guard.current = edit ? { save: storeNote, discard, busy: uploads.processing } : null
    return () => {
      guard.current = null
    }
  })
  const byId = useMemo(() => new Map(db.items.map((i) => [i.id, i])), [db.items])
  const list = db.items.filter(
    (i) =>
      (!folder || folderOf(db, i) === folder) &&
      (!pictures || !!i.images?.length) &&
      (!date || i.date === date) &&
      (kind === '全部' || kind === i.kind) &&
      [i.text, i.tags, i.q].join(' ').toLowerCase().includes(search.toLowerCase()),
  )
  const worker = useRef<Worker | null>(null)
  const serial = useRef(0)
  const [links, linked] = useState<{ items: Item[]; folder: string; cards: ReturnType<typeof link> } | null>(
    null,
  )
  useEffect(() => {
    const w = new Worker(new URL('./associate.ts', import.meta.url), { type: 'module' })
    worker.current = w
    return () => w.terminate()
  }, [])
  useEffect(() => {
    const w = worker.current!,
      n = ++serial.current
    w.onmessage = ({ data }) => {
      if (data.serial === n) linked({ items: db.items, folder, cards: data.cards })
    }
    const timer = setTimeout(
      () =>
        w.postMessage({
          serial: n,
          items: folder ? db.items.filter((i) => folderOf(db, i) === folder) : db.items,
        }),
      16,
    )
    return () => clearTimeout(timer)
  }, [db.items, db.folders, folder])
  const combos = links?.folder === folder && links.items === db.items ? links.cards : []
  const chosen = pick.map((k) => byId.get(k)).filter((x): x is Item => !!x)
  const visible = new Set(list)
  const selected = chosen.filter((i) => visible.has(i))
  const hiddenCount = chosen.length - selected.length
  const [undo, remember] = useState<{ before: Item[]; after: Item[] } | null>(null)
  const [dragCount, dragging] = useState(0)
  function organizeItems({ items }: Partial<Props['db']>) {
    if (!items || !updateItems({ items })) return false
    remember({ before: db.items, after: items })
    return true
  }
  const group = chosen.length && !bulk ? chosen : (combos[0]?.group ?? [])
  const pub = group.filter((i) => i.level === '可公开' && i.role === '素材')
  function enter(key: string) {
    if (edit && key) {
      update({ folder: key })
      requestAnimationFrame(focusEditor)
    }
    dragging(0)
    openFolder(key)
    set('')
    calendar('')
    filter('全部')
    showPictures(false)
    select([])
    more(12)
  }
  const [deletion, confirmNotes] = useState<Item[]>([])
  function remove(items: Item[]) {
    if (edit) return say('请先保存或取消编辑')
    confirmNotes(items)
  }
  function deleteNotes() {
    const ids = new Set(deletion.map((i) => i.id))
    const unlink = (f: Flow) => ({
      ...f,
      refs: f.refs.filter((x) => !ids.has(x)),
      answers: f.answers.filter((x) => !ids.has(x)),
    })
    if (
      updateItems({
        items: db.items.filter((i) => !ids.has(i.id)),
        flow: unlink(db.flow),
        history: db.history.map(unlink),
      })
    ) {
      confirmNotes([])
      select(pick.filter((x) => !ids.has(x)))
      say('已删除 ' + ids.size + ' 条灵感')
    }
  }
  const update = (o: Partial<Item>) => change({ ...edit!, ...o })
  function commit(images: string[], existing?: string[]) {
    if (!edit || !validDate(edit.date) || !edit.q.trim()) return false
    const merged = [...(existing ?? []), ...images]
    const i = {
      ...edit,
      id: conflict ? id() : edit.id,
      folder: edit.folder ?? folderOf(db, { ...edit, q: noteTitle(edit) }),
      text: edit.text.trim() ? edit.text : '图片灵感',
      images: merged.length ? merged : undefined,
      q: noteTitle(edit),
    }
    if (
      !updateItems({
        items: db.items.some((x) => i.id === x.id)
          ? db.items.map((x) => (x.id === i.id ? i : x))
          : [i, ...db.items],
      })
    )
      return false
    change(null)
    try {
      sessionStorage.removeItem('dwp.note.edit')
    } catch {}
    if (folder && folder !== i.folder) openFolder(i.folder)
    set('')
    calendar('')
    filter('全部')
    showPictures(false)
    more(Math.max(12, db.items.findIndex((x) => x.id === i.id) + 1))
    say(conflict ? '已另存副本，另一页的版本保留' : '已保存这条灵感')
  }
  return (
    <>
      <div className="row library-heading">
        <h1>普通人的灵感库</h1>
        <span className="spacer" />
        {!edit && uploads.input}
        <button className="primary" disabled={!!edit} onClick={() => change(blank())}>
          <Plus />
          记一条灵感
        </button>
      </div>
      {!edit && (
        <>
          <div className="row mind-tools">
            <button onClick={() => mapOpen(!mapping)} aria-expanded={mapping}>
              <Network />
              思维导图
            </button>
            <button disabled={reading || uploads.busy || !!paste} onClick={clipboard}>
              {reading ? '正在读取…' : '导入剪贴板截图或链接'}
            </button>
            <input
              className="grow"
              aria-label="收藏链接"
              placeholder="粘贴网址，可附一句说明"
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
            />
            <button disabled={!paste.trim()} onClick={() => collect(paste)}>
              收藏链接
            </button>
          </div>
          {mapping && (
            <MindMap
              items={list.filter((i) => i.role === '素材')}
              start={start}
              edit={(i) => {
                initial.current = i
                change(i)
              }}
            />
          )}
        </>
      )}
      {!!deletion.length && (
        <Modal label="删除灵感" className="folder-dialog" close={() => confirmNotes([])}>
          <h2>删除 {deletion.length} 条灵感？</h2>
          <p>
            将删除这些灵感及其附图（共 {deletion.reduce((n, i) => n + (i.images?.length ?? 0), 0)}{' '}
            张），并解除草稿中的引用。正文会保留。删除后无法撤销。
          </p>
          {deletion.some((i) => !list.includes(i)) && (
            <p className="bad">
              其中 {deletion.filter((i) => !list.includes(i)).length} 条不在当前筛选结果内。
            </p>
          )}
          <div className="row folder-footer">
            <button onClick={() => confirmNotes([])}>取消</button>
            <button className="remove-folder" onClick={deleteNotes}>
              确认删除灵感
            </button>
          </div>
        </Modal>
      )}
      {dragCount > 0 && (
        <div className="toast" style={{ pointerEvents: 'none' }}>
          将移动 {dragCount} 条，隐藏的 {hiddenCount} 条不动
        </div>
      )}
      {undo && undo.after === db.items && (
        <div className="row" role="status">
          刚整理了 {undo.after.filter((x, k) => x !== undo.before[k]).length} 条灵感
          <button
            onClick={() => {
              if (updateItems({ items: undo.before })) {
                remember(null)
                enter('')
                say('已撤销整理')
              }
            }}
          >
            撤销整理
          </button>
        </div>
      )}
      <Shelf
        move={organizeItems}
        hiddenCount={hiddenCount}
        db={db}
        updateItems={updateItems}
        say={say}
        folder={folder}
        enter={enter}
        picked={selected.map((i) => i.id)}
        editing={!!edit}
      />
      {edit && (
        <section>
          {conflict && (
            <p className="bad" role="alert">
              另一页已修改或删除这条灵感，保存将另存副本。当前库中版本为「{current?.text ?? '已删除'}」。
            </p>
          )}
          <h2>{db.items.some((i) => i.id === edit.id) ? '编辑灵感' : '记下一个片段'}</h2>
          <div className="row fields">
            <label>
              日期
              {!validDate(edit.date) && (
                <small role="alert" className="bad">
                  请填写有效的四位年份日期
                </small>
              )}
              <input
                type="date"
                max="9999-12-31"
                value={edit.date}
                onChange={(e) => update({ date: e.target.value })}
              />
            </label>
            <label>
              原始问题
              <input value={edit.q} onChange={(e) => update({ q: e.target.value })} />
            </label>
          </div>
          <VoiceText
            key={edit.id}
            aria-label="素材原话"
            placeholder="日常吐槽、评论回复、暂时拿掉的故事片段…"
            value={edit.text}
            onText={(text) => update({ text: text })}
          />
          {uploads.input}
          <Gallery
            images={edit.images}
            remove={(k) => update({ images: edit.images?.filter((_, n) => k !== n) })}
          />
          {uploads.preview}
          <Fields v={edit} set={update} />
          <FolderSelect
            db={db}
            value={edit.folder ?? ''}
            label="所在文件夹"
            empty="根据类型自动归档"
            set={(v) => update({ folder: v || undefined })}
          />
          <div className="row">
            <button
              className="primary"
              disabled={
                uploads.busy ||
                (!edit.text.trim() && !edit.images?.length && !uploads.has) ||
                !edit.date ||
                !edit.q.trim()
              }
              onClick={storeNote}
            >
              保存灵感
            </button>
            <button
              disabled={uploads.processing}
              onClick={() => {
                discard()
              }}
            >
              取消
            </button>
          </div>
        </section>
      )}
      <div className="columns library">
        <div>
          <a className="jump" href="#links">
            查看关联联想 ↓
          </a>
          <section>
            <div className="row search-bar">
              <Search />
              <input
                className="grow"
                placeholder="搜索原话、问题、标签"
                value={search}
                onChange={(e) => set(e.target.value)}
              />
              <button
                aria-pressed={pictures}
                className={pictures ? 'primary' : ''}
                onClick={() => showPictures(!pictures)}
              >
                <Image />
                含图片
              </button>
              <button onClick={() => calendar(date === day() ? '' : day())}>
                {date === day() ? '全部日期' : '只看今天'}
              </button>
            </div>
            <div className="row fields">
              <label>
                回答日期
                <input type="date" value={date} onChange={(e) => calendar(e.target.value)} />
              </label>
              <Select label="类型" list={['全部', ...types]} value={kind} set={filter} />
            </div>
            <div className="row">
              <small>
                找到 {list.length} 条 · {bulk ? '已选 ' + pick.length + ' 条' : '可勾选 1–3 条，自由组合'}
                {hiddenCount > 0 &&
                  '（其中 ' + hiddenCount + ' 条已选灵感不在筛选结果内，整理和拖动只处理可见项）'}
              </small>
              <span className="spacer" />
              <button
                disabled={!!edit}
                onClick={() => {
                  if (bulk) select([])
                  organize(!bulk)
                }}
              >
                {bulk ? '退出整理' : '批量整理'}
              </button>
              {bulk && (
                <button className="link" onClick={() => select(list.map((i) => i.id))}>
                  全选筛选结果
                </button>
              )}
              {bulk && !!pick.length && (
                <button className="link" onClick={() => select([])}>
                  取消选择
                </button>
              )}
            </div>
            {!bulk && pick.length > 0 && (
              <div className="row space">
                <button onClick={() => document.getElementById('links')?.scrollIntoView()}>
                  查看已选 {pick.length} 条的联想
                </button>
                <button className="link" onClick={() => select([])}>
                  取消选择
                </button>
              </div>
            )}
          </section>
          {bulk && !edit && (
            <Organize
              key={JSON.stringify(db.folders)}
              db={db}
              updateItems={organizeItems}
              say={say}
              chosen={selected}
              remove={() => remove(selected)}
              done={() => {
                select([])
                organize(false)
              }}
            />
          )}
          {!list.length && (
            <section>
              <NotebookPen />
              {search || date || pictures || kind !== '全部' ? (
                <>
                  <h3>没找到符合条件的灵感</h3>
                  <button onClick={() => enter(folder)}>清除筛选</button>
                </>
              ) : (
                <>
                  <h3>{folder ? '这个文件夹还是空的' : '第一条灵感，从今天开始'}</h3>
                  <button disabled={!!edit} onClick={() => change(blank())}>
                    在此记录
                  </button>
                  {show('tweet') && !folder && (
                    <button onClick={() => start(0)}>
                      去答一道题 <ArrowRight />
                    </button>
                  )}
                </>
              )}
            </section>
          )}
          {list.slice(0, limit).map((i) => (
            <section
              key={i.id}
              draggable={!edit}
              onDragStart={(e) => {
                dragging(pick.includes(i.id) ? selected.length : 1)
                e.dataTransfer.setData('application/x-dream-note', i.id)
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragEnd={() => dragging(0)}
              className={'note-card' + (pick.includes(i.id) ? ' picked' : '')}
            >
              <label className="check">
                <input
                  type="checkbox"
                  checked={pick.includes(i.id)}
                  disabled={!bulk && pick.length >= 3 && !pick.includes(i.id)}
                  onChange={(e) =>
                    select(e.target.checked ? [...pick, i.id] : pick.filter((x) => x !== i.id))
                  }
                />
                选择
              </label>
              <Note
                i={i}
                location={
                  folderOf(db, i) === unfiled
                    ? '未归类'
                    : folders(db).find((f) => f.id === folderOf(db, i))?.name
                }
              />
              <div className="row note-actions">
                <button
                  className="link"
                  onClick={() => {
                    if (edit) return say('请先保存或取消正在编辑的灵感')
                    initial.current = i
                    change(i)
                  }}
                >
                  编辑
                </button>
                <button className="link danger" onClick={() => remove([i])}>
                  删除
                </button>
                {i.level === '需匿名' && (
                  <button
                    className="link"
                    onClick={() => {
                      if (edit) return say('请先保存或取消正在编辑的灵感')
                      change({ ...i, images: undefined, id: id(), tags: '', q: '匿名整理', text: '' })
                      requestAnimationFrame(focusEditor)
                    }}
                  >
                    另存匿名版
                  </button>
                )}
                {show(i.kind === '剧本' ? 'script' : i.kind === '小说' ? 'novel' : 'tweet') && (
                  <button
                    className="link"
                    onClick={() =>
                      i.kind === '剧本'
                        ? start(scriptStart, [i.id])
                        : i.kind === '小说'
                          ? start(novelStart, [i.id])
                          : start(
                              i.kind === '故事碎片' ? 4 : 3,
                              [i.id],
                              i.kind === '评论与交流' ? '当时你在回谁的什么问题？' : '当时还发生了什么？',
                            )
                    }
                  >
                    {i.kind === '评论与交流'
                      ? '评论转原创'
                      : i.kind === '剧本' || i.kind === '小说'
                        ? '带入' + i.kind
                        : '带入写作'}{' '}
                    <ArrowRight />
                  </button>
                )}
              </div>
              {show('tweet') && (
                <details>
                  <summary>展开六个后续选题</summary>
                  {stages.map((s, k) => (
                    <button key={s} className="choice" onClick={() => start(3, [i.id], prompts[k])}>
                      <small>
                        {s} · {clip(i.text, 16)}
                      </small>
                      {prompts[k]}
                    </button>
                  ))}
                </details>
              )}
            </section>
          ))}
          {list.length > limit && <button onClick={() => more(limit + 12)}>再看 12 条</button>}
        </div>
        <div id="links">
          <section className="mint">
            <h2>
              <Network /> 关联联想
            </h2>
            <small>本地计算 · 可跨日期和主题</small>
            {chosen
              .filter((i) => i.role === '受众')
              .map((i) => (
                <p key={i.id}>给「{clip(i.text, 22)}」写时，先补上对方还不知道的那一步。</p>
              ))}
            {chosen.length > 0 && (
              <button className="link" onClick={() => select([])}>
                清空已选
              </button>
            )}
            {!group.length &&
              (db.items.length > 1 && (links?.items !== db.items || links.folder !== folder) ? (
                <p role="status">正在查找相关灵感…</p>
              ) : (
                <p>收下两条素材后，这里会试着找出相似的经历、共同的困扰和意外的反差。</p>
              ))}
            {group.map((i) => (
              <div className="fragment" key={i.id}>
                <small>
                  {i.date} · {i.level}
                </small>
                {clip(i.text, 80)}
              </div>
            ))}
            {!chosen.length && combos[0] && <em>{combos[0].reason}</em>}
            {show('tweet') && group.length > 0 && (
              <button
                className="primary full"
                onClick={() =>
                  start(
                    3,
                    group.map((i) => i.id),
                    '这几段经历里，你最想从哪一件开始说？',
                  )
                }
              >
                带入写作 · {group.length} 条 <ArrowRight />
              </button>
            )}
            {(show('novel') || show('script')) && group.length > 0 && (
              <div className="row space">
                {show('novel') && (
                  <button
                    onClick={() =>
                      start(
                        novelStart,
                        group.map((i) => i.id),
                      )
                    }
                  >
                    <BookOpen /> 写小说
                  </button>
                )}
                {show('script') && (
                  <button
                    onClick={() =>
                      start(
                        scriptStart,
                        group.map((i) => i.id),
                      )
                    }
                  >
                    <Clapperboard /> 写剧本
                  </button>
                )}
              </div>
            )}
            {show('tweet') && group.length > 1 && (
              <>
                <h3 className="space">这组可以怎么写？</h3>
                {ideas(group).map((t, k) => (
                  <button
                    className="choice"
                    key={k}
                    onClick={() =>
                      start(
                        3,
                        group.map((i) => i.id),
                        [
                          '你怎么发现这两件事有联系的？',
                          '把中间发生的事补上，哪一步最关键？',
                          '第一篇先说哪件小事？',
                        ][k],
                      )
                    }
                  >
                    {t}
                    <ArrowUpRight />
                  </button>
                ))}
              </>
            )}
            <AI
              key={pub.map((i) => i.id).join()}
              task="做跨日语义联想。结合素材日期与原话，说明共同经历、转折或反差及不确定之处，从中提炼选题和具体追问。不要代写开头和正文。"
              items={pub}
              data={pub.length >= 2 ? JSON.stringify(context(pub), null, 2) : ''}
            />
          </section>
          {combos.length > 0 && (
            <section>
              <h3>灵感关联卡片</h3>
              {combos.map(({ group: g, reason }, k) => (
                <button
                  className="choice"
                  key={k}
                  onClick={() => {
                    select(g.map((i) => i.id))
                    document.getElementById('links')?.scrollIntoView()
                  }}
                >
                  <small>{reason}</small>
                  {g.map((i) => clip(i.text, 20)).join(' × ')}
                </button>
              ))}
            </section>
          )}
        </div>
      </div>
    </>
  )
}
