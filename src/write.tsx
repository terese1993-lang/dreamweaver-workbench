import { Shelf, Organize, FolderSelect } from './folders'
import { item as itemSchema, validDate, folderOf, folders, destination, unfiled } from './data'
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
    f.phase === 'home',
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
  function home() {
    if (!save({ history: [f, ...db.history], flow: empty() })) return
    window.scrollTo(0, 0)
  }
  function answer(skip = false, finish = false) {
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
          step: last ? f.step : f.step + 1,
          phase: last ? (script ? 'draft' : 'choose') : 'ask',
        },
      })
    )
      return
    if (!skip) say('这条回答已收入灵感库')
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
            <p>从一件小事聊起，一次只答一个问题。</p>
            <div className="row">
              <button className="primary" onClick={() => start(0)}>
                <PenLine /> X 推文
              </button>
              <button onClick={() => start(novelStart)}>
                <BookOpen /> 小说
              </button>
              <button onClick={() => start(scriptStart)}>
                <Clapperboard /> 剧本
              </button>
            </div>
          </div>
          <img src="./desk.svg" alt="趴在笔记本上写作的小狐狸" />
        </div>
        {db.history.length > 0 && (
          <details>
            <summary>
              <History /> 接着上次写 · {db.history.length} 份记录
            </summary>
            {db.history.map((h, k) => (
              <button key={k} onClick={() => save({ flow: h, history: db.history.filter((x) => x !== h) })}>
                {starts[h.start][0]}
                {h.start === scriptStart && ' · ' + (h.scriptMode ?? scriptModes[0])} ·{' '}
                {clip(
                  h.draft || h.input || h.shot?.join(' ') || material(h, db.items)[0]?.text || '刚开始',
                  24,
                )}
              </button>
            ))}
          </details>
        )}
        <div className="workspace">
          <div>
            <h2>
              X 推文 <small>选个起点</small>
              <button className="link" onClick={() => go(2)}>
                <ClipboardCheck /> 写好了，去体检
              </button>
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
          </div>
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
        </div>
      </>
    )
  return (
    <>
      <button className="link" onClick={home}>
        <ArrowLeft /> 保存进度，换个起点
      </button>
      <h1>{starts[f.start][0]}</h1>
      <div className="columns">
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
                <small>回答后自动收入灵感库</small>
              </div>
              <progress max={qs.length} value={f.step + 1} />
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
                placeholder="直接打字，或者按下面的按钮说给我听…"
                value={f.input}
                onText={(text) => patch({ input: text })}
              />
              <Fields v={f} set={patch} />
              <p className="muted">自留和需匿名的原话只作本地参考。可以在灵感库另存匿名版，再标成可公开。</p>
              <div className="row">
                <button className="primary" disabled={!f.input.trim()} onClick={() => answer()}>
                  {f.step === qs.length - 1 ? (script ? '收好，去写剧本' : '收好，选个角度') : '收好，下一题'}
                  <ArrowRight />
                </button>
                <button
                  onClick={() => {
                    if (!f.input.trim() || confirm('跳过后不保存输入框里的文字，继续？')) answer(true)
                  }}
                >
                  跳过
                </button>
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
              <button onClick={() => patch({ phase: 'draft' })}>
                {f.draft.trim() ? '接着自己写' : '打开空白草稿'}
              </button>
            </>
          ) : (
            <>
              {script ? (
                <p className="muted">可以直接写，也可以粘贴原稿。下方有当前任务的模板和写法。</p>
              ) : (
                <div className="row">
                  <strong>{guide[f.draft.trim() ? 2 : 1]}</strong>
                  <button
                    className="link"
                    onClick={() => patch({ guide: ((f.guide ?? 0) + 1) % guides.length })}
                  >
                    换个问题
                  </button>
                </div>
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
                <button onClick={storePart}>把选中片段移到灵感库</button>
                <CopyButton text={f.draft} />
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
                {!script && !novel && (
                  <button
                    className="primary"
                    disabled={!f.draft.trim()}
                    onClick={() => {
                      if (db.review && db.review !== f.draft && !confirm('替换体检台里的原文？')) return
                      if (save({ review: f.draft })) go(2)
                    }}
                  >
                    写好了，去体检 <ArrowRight />
                  </button>
                )}
              </div>
              {script && <ScriptTools key={f.scriptMode} f={f} items={all} patch={patch} />}
            </>
          )}
          {!script && (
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
        <section>
          <h3>这次用到的灵感</h3>
          {!all.length && <p className="muted">答过的原话会留在这里，暂时用不上的也可以以后再看。</p>}
          {all.map((i) => (
            <div className="fragment" key={i.id}>
              <Note i={i} />
            </div>
          ))}
          {db.items.some((i) => i.images?.length && !f.answers.includes(i.id)) && (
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
          <button className="link" onClick={() => go(1)}>
            打开灵感库 <ArrowRight />
          </button>
          {script && <ScriptExample />}
        </section>
      </div>
    </>
  )
}
export function Library({ guard, db, updateItems, start, say }: Props) {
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
                  {!folder && (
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
              </div>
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
            {group.length > 0 && (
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
            {group.length > 0 && (
              <div className="row space">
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
              </div>
            )}
            {group.length > 1 && (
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
