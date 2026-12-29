import { useMemo, useState, type DragEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowDownUp,
  FolderPlus,
  FolderOpen,
  Pencil,
  Trash2,
  X,
  Feather,
  BookOpen,
  Clapperboard,
  Lightbulb,
  Star,
  Coffee,
  Camera,
  Heart,
  Images,
  Check,
  Inbox,
} from 'lucide-react'
import { AI, Select, type Props } from './common'
import {
  folders,
  folderOf,
  folderIcons,
  unfiled,
  id,
  tags,
  types,
  clip,
  type Folder,
  type State,
  type Item,
} from './data'
import { context, shareable } from './agent'
import { Modal, Picture } from './photos-ui'

type Management = Pick<Props, 'db' | 'say' | 'updateItems'>
const icons = {
  auto: Images,
  folder: FolderOpen,
  feather: Feather,
  book: BookOpen,
  film: Clapperboard,
  idea: Lightbulb,
  star: Star,
  coffee: Coffee,
  camera: Camera,
  heart: Heart,
}
const labels = {
  auto: '自动封面',
  folder: '文件夹',
  feather: '羽毛',
  book: '书本',
  film: '场记板',
  idea: '灵感',
  star: '星标',
  coffee: '咖啡',
  camera: '相机',
  heart: '心形',
}
const colors = ['燕麦', '陶粉', '雾蓝', '丁香', '鼠尾草', '豆沙']
const noteDrag = 'application/x-dream-note'
const folderDrag = 'application/x-dream-folder'
const inbox = { id: unfiled, name: '未归类' }
function arrange(all: Folder[], from: number, to: number) {
  const next = all.slice()
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
function symbol(f: Folder, images: string[]) {
  const photo = f.cover && images.includes(f.cover) ? f.cover : images[0]
  if ((!f.icon || f.icon === 'auto') && photo) return <Picture src={photo} />
  const Icon = f.icon && f.icon !== 'auto' ? icons[f.icon] : FolderOpen
  return <Icon aria-hidden="true" />
}
function Face({ folder, items }: { folder: Folder; items: Item[] }) {
  return (
    <>
      <span>
        <strong>{folder.name || '新文件夹'}</strong>
        <small>{items.length} 条</small>
      </span>
      {symbol(
        folder,
        items.flatMap((i) => i.images ?? []),
      )}
    </>
  )
}

export function FolderSelect({
  db,
  value,
  set,
  label = '移入文件夹',
  empty = '保持原位置',
}: {
  db: State
  value: string
  set: (v: string) => void
  label?: string
  empty?: string
}) {
  return (
    <label className="folder-select">
      {label}
      <select value={value} aria-label={label} onChange={(e) => set(e.target.value)}>
        <option value="">{empty}</option>
        {[...folders(db), inbox].map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
    </label>
  )
}

function Editor({
  initial,
  all,
  items,
  close,
  save,
}: {
  initial: Folder
  all: Folder[]
  items: Item[]
  close: () => void
  save: (f: Folder) => boolean
}) {
  const [draft, set] = useState(initial)
  const [error, show] = useState('')
  const creating = !all.some((f) => f.id === initial.id)
  const title = creating ? '新建文件夹' : '编辑文件夹'
  const name = draft.name.trim()
  const images = items.flatMap((i) => i.images ?? [])
  const cover = draft.cover && images.includes(draft.cover) ? draft.cover : undefined
  const invalid = !name
    ? '请填写文件夹名称'
    : (name === '全部灵感' || name === inbox.name) && name !== initial.name
      ? '这个名称用于灵感库导航'
      : all.some((f) => f.id !== draft.id && f.name.toLocaleLowerCase() === name.toLocaleLowerCase())
        ? '已经有同名文件夹，请换个名称'
        : ''
  return (
    <Modal label={title} close={close} className="folder-dialog">
      <div className="row">
        <h2>
          <FolderOpen />
          {title}
        </h2>
        <span className="spacer" />
        <button aria-label="关闭" onClick={close}>
          <X />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (invalid) {
            show(invalid)
            return
          }
          if (!save({ ...draft, name, cover })) show('保存失败，请检查可用空间再试')
        }}
      >
        <div className="folder-setup">
          <div className={'folder folder-preview t' + draft.color}>
            <Face folder={{ ...draft, name }} items={items} />
          </div>
          <label>
            文件夹名称
            <input
              aria-label="文件夹名称"
              maxLength={24}
              value={draft.name}
              placeholder="例如，旅行见闻"
              onChange={(e) => {
                show('')
                set({ ...draft, name: e.target.value })
              }}
            />
            <small>{draft.name.length} / 24</small>
          </label>
        </div>
        <fieldset>
          <legend>标签颜色 · {colors[draft.color ?? 0]}</legend>
          <div className="color-options">
            {colors.map((title, k) => (
              <button
                key={title}
                type="button"
                title={title}
                aria-label={title}
                className={'t' + k}
                aria-pressed={draft.color === k}
                onClick={() => set({ ...draft, color: k })}
              >
                {draft.color === k && <Check />}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>图标 · {cover ? '指定封面' : labels[draft.icon ?? 'auto']}</legend>
          <div className="icon-options">
            {folderIcons.map((icon) => {
              const Icon = icons[icon]
              return (
                <button
                  key={icon}
                  type="button"
                  title={labels[icon]}
                  aria-label={labels[icon]}
                  aria-pressed={!cover && icon === draft.icon}
                  onClick={() => set({ ...draft, icon, cover: undefined })}
                >
                  <Icon />
                </button>
              )
            })}
          </div>
        </fieldset>
        {images.length > 0 ? (
          <fieldset>
            <legend>从文件夹选封面</legend>
            <div className="cover-options">
              {images.map((src, k) => (
                <button
                  type="button"
                  key={src}
                  aria-label={'设为封面 ' + (k + 1)}
                  aria-pressed={cover === src}
                  onClick={() => set({ ...draft, icon: 'auto', cover: src })}
                >
                  <Picture src={src} />
                </button>
              ))}
            </div>
          </fieldset>
        ) : (
          <small>选择「自动封面」后，文件夹会显示列表里的第一张图片。你也可以随时改用图标。</small>
        )}
        {error && (
          <p role="alert" className="bad">
            {error}
          </p>
        )}
        <div className="row folder-footer">
          <button type="button" onClick={close}>
            取消
          </button>
          <button className="primary" type="submit">
            {creating ? '创建文件夹' : '保存修改'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
function Reorder({
  all,
  save,
  close,
  error,
}: {
  all: Folder[]
  save: (v: Folder[]) => void
  close: () => void
  error: string
}) {
  const [list, set] = useState(all)
  return (
    <Modal label="调整顺序" close={close} className="folder-dialog">
      <h2>
        <ArrowDownUp />
        调整顺序
      </h2>
      <p className="muted">按箭头移动文件夹，也可以在灵感库里直接拖动文件夹排序。</p>
      <div className="order-list">
        {list.map((f, i) => (
          <div className="row" key={f.id}>
            <span className={'folder-dot t' + f.color} />
            <strong>{f.name}</strong>
            <button aria-label={'上移 ' + f.name} disabled={!i} onClick={() => set(arrange(list, i, i - 1))}>
              <ArrowUp />
            </button>
            <button
              aria-label={'下移 ' + f.name}
              disabled={i === list.length - 1}
              onClick={() => set(arrange(list, i, i + 1))}
            >
              <ArrowDown />
            </button>
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
      <div className="row folder-footer">
        <button onClick={close}>取消</button>
        <button className="primary" onClick={() => save(list)}>
          保存顺序
        </button>
      </div>
    </Modal>
  )
}
function DeleteFolder({
  error,
  all,
  current,
  items,
  save,
  close,
}: {
  all: Folder[]
  current: Folder
  items: Item[]
  error: string
  save: (to: Folder) => void
  close: () => void
}) {
  const [to, set] = useState(unfiled)
  const choices = [inbox, ...all.filter((f) => f.id !== current.id)]
  const target = choices.find((f) => f.id === to)!
  const total = items.reduce((n, i) => n + (i.images?.length ?? 0), 0)
  return (
    <Modal label="删除文件夹" close={close} className="folder-dialog">
      <h2>
        <Trash2 />
        删除「{current.name}」？
      </h2>
      {items.length ? (
        <>
          <p>
            这里有 {items.length} 条灵感{total > 0 ? '、' + total + ' 张图片' : ''}
            。移动后会保留原文、图片、公开范围和草稿引用。
          </p>
          <label>
            将灵感移到
            <select aria-label="将灵感移到" value={to} onChange={(e) => set(e.target.value)}>
              {choices.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <p>这个文件夹是空的，删除后不会影响其他灵感。</p>
      )}
      {error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
      <div className="row folder-footer">
        <button onClick={close}>取消</button>
        <button className="remove-folder" onClick={() => save(target)}>
          {items.length ? '移动并删除文件夹' : '确认删除文件夹'}
        </button>
      </div>
    </Modal>
  )
}

type Panel = { mode: 'edit'; folder: Folder } | { mode: 'sort' } | { mode: 'delete'; folder: Folder }
export function Shelf({
  db,
  say,
  updateItems,
  folder,
  enter,
  picked,
  move,
  hiddenCount,
  editing,
}: Management & {
  folder: string
  enter: (f: string) => void
  picked: string[]
  editing: boolean
  move: Props['updateItems']
  hiddenCount: number
}) {
  const all = folders(db).map((f, index) => ({
    ...f,
    color: f.color ?? index % colors.length,
    icon: f.icon ?? 'auto',
  }))
  const grouped = useMemo(() => {
    const map = new Map<string, Item[]>()
    for (const item of db.items) {
      const k = folderOf(db, item)
      if (!map.has(k)) map.set(k, [])
      map.get(k)!.push(item)
    }
    return map
  }, [db.items, db.folders])
  const group = (id: string) => grouped.get(id) ?? []
  const current = all.find((f) => f.id === folder)
  const [over, hover] = useState('')
  const [panel, open] = useState<Panel | null>(null)
  const [error, fail] = useState('')
  function close() {
    open(null)
    fail('')
  }
  function store(list: Folder[], items = db.items) {
    if (!updateItems({ folders: list, folderLayout: 2, items })) {
      fail('未能保存，请检查可用空间')
      return false
    }
    close()
    return true
  }
  function edit(f: Folder) {
    open({ mode: 'edit', folder: f })
  }
  function dragOver(e: DragEvent, key: string) {
    if (
      !editing &&
      (e.dataTransfer.types.includes(noteDrag) ||
        (key !== unfiled && e.dataTransfer.types.includes(folderDrag)))
    ) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      hover(key)
    }
  }
  function drop(e: DragEvent, target: Folder) {
    hover('')
    if (editing) return
    const from = all.findIndex((f) => f.id === e.dataTransfer.getData(folderDrag))
    const to = all.findIndex((f) => f.id === target.id)
    if (from >= 0 && to >= 0) {
      e.preventDefault()
      if (from !== to && store(arrange(all, from, to))) say('已调整文件夹顺序')
      return
    }
    const note = e.dataTransfer.getData(noteDrag)
    if (!note || !db.items.some((i) => i.id === note)) return
    e.preventDefault()
    const keys = new Set(picked.includes(note) ? picked : [note])
    if (move({ items: db.items.map((i) => (keys.has(i.id) ? { ...i, folder: target.id } : i)) })) {
      enter(target.id)
      say(
        '已移入「' +
          target.name +
          '」' +
          keys.size +
          ' 条' +
          (hiddenCount ? '，隐藏 ' + hiddenCount + ' 条未移动' : ''),
      )
    }
  }
  return (
    <>
      <div className="row shelf-tools">
        <button aria-pressed={!folder} className="link" onClick={() => enter('')}>
          <FolderOpen />
          全部灵感 · {db.items.length}
        </button>
        <button
          className={'link' + (over === unfiled ? ' over' : '')}
          aria-pressed={folder === unfiled}
          onClick={() => enter(unfiled)}
          onDragOver={(e) => dragOver(e, unfiled)}
          onDragLeave={() => hover('')}
          onDrop={(e) => drop(e, inbox)}
        >
          <Inbox />
          未归类 · {group(unfiled).length}
        </button>
        <span className="spacer" />
        {all.length > 1 && (
          <button className="link" disabled={editing} onClick={() => open({ mode: 'sort' })}>
            <ArrowDownUp />
            调整顺序
          </button>
        )}
        <button
          className="link"
          disabled={editing}
          onClick={() => edit({ id: id(), name: '', color: all.length % colors.length, icon: 'auto' })}
        >
          <FolderPlus />
          新建文件夹
        </button>
      </div>
      {!!all.length && (
        <div className="shelf">
          {all.map((f) => (
            <button
              key={f.id}
              className={'folder t' + f.color + (over === f.id ? ' over' : '')}
              aria-pressed={folder === f.id}
              onClick={() => enter(f.id)}
              draggable={!editing}
              title="点击查看，拖动排序"
              onDragStart={(e) => {
                e.dataTransfer.setData(folderDrag, f.id)
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragOver={(e) => dragOver(e, f.id)}
              onDragEnd={() => hover('')}
              onDragLeave={() => hover('')}
              onDrop={(e) => drop(e, f)}
            >
              <Face folder={f} items={group(f.id)} />
            </button>
          ))}
        </div>
      )}
      {!all.length && <p className="muted">灵感都在「未归类」。新建文件夹后，可以把灵感拖进去。</p>}
      {current && (
        <div className="row folder-current">
          <span className={'folder-dot t' + current.color} />
          <strong>{current.name}</strong>
          <button className="link" disabled={editing} onClick={() => edit(current)}>
            <Pencil />
            编辑文件夹
          </button>
          <button
            className="link danger"
            disabled={editing}
            onClick={() => open({ mode: 'delete', folder: current })}
          >
            <Trash2 />
            删除文件夹
          </button>
        </div>
      )}
      {panel?.mode === 'edit' && (
        <Editor
          initial={panel.folder}
          items={group(panel.folder.id)}
          all={all}
          close={close}
          save={(f) => {
            const create = !all.some((x) => x.id === f.id)
            if (!store(create ? [...all, f] : all.map((x) => (x.id === f.id ? f : x)))) return false
            if (create) enter(f.id)
            return true
          }}
        />
      )}
      {panel?.mode === 'sort' && (
        <Reorder error={error} all={all} close={close} save={(list) => store(list)} />
      )}
      {panel?.mode === 'delete' && (
        <DeleteFolder
          error={error}
          current={panel.folder}
          all={all}
          items={group(panel.folder.id)}
          close={close}
          save={(to) => {
            const key = panel.folder.id
            if (
              store(
                all.filter((f) => f.id !== key),
                db.items.map((i) => (folderOf(db, i) === key ? { ...i, folder: to.id } : i)),
              )
            ) {
              enter(to.id)
              say('文件夹已删除，灵感已保留')
            }
          }}
        />
      )}
      {error && !panel && <p className="bad">{error}</p>}
    </>
  )
}

export function Organize({
  db,
  updateItems,
  say,
  chosen,
  done,
  remove,
}: Management & { chosen: Item[]; done: () => void; remove: () => void }) {
  const [kind, setKind] = useState('')
  const [folder, setFolder] = useState('')
  const [extra, label] = useState('')
  const all = folders(db)
  const pub = chosen.filter(shareable)
  function apply(items: Item[]) {
    if (updateItems({ items })) {
      done()
      say('已整理 ' + items.filter((x, i) => x !== db.items[i]).length + ' 条灵感')
    }
  }
  return (
    <section className="organize">
      <h3>整理 {chosen.length} 条灵感</h3>
      <div className="row fields">
        <FolderSelect db={db} value={folder} set={setFolder} />
        <Select
          label="批量分类"
          list={['保持原分类', ...types]}
          value={kind || '保持原分类'}
          set={(s) => setKind(s === '保持原分类' ? '' : s)}
        />
        <label>
          追加标签
          <input value={extra} onChange={(e) => label(e.target.value)} placeholder="多个标签用空格分开" />
        </label>
      </div>
      <div className="row">
        <button
          className="primary"
          disabled={!chosen.length || !(folder || kind || extra.trim())}
          onClick={() =>
            apply(
              db.items.map((i) =>
                !chosen.includes(i)
                  ? i
                  : {
                      ...i,
                      kind: (kind as Item['kind']) || i.kind,
                      folder: folder || folderOf(db, i),
                      tags: extra.trim()
                        ? [...new Set(tags({ ...i, tags: i.tags + ' ' + extra }))].join(' ')
                        : i.tags,
                    },
              ),
            )
          }
        >
          应用整理
        </button>
        <button className="danger" disabled={!chosen.length} onClick={remove}>
          <Trash2 />
          删除所选
        </button>
      </div>
      <AI
        key={pub.map((i) => i.id).join()}
        title="Agent 智能归类"
        items={pub}
        task="逐条分析所选素材的用途，每条推荐一个已有文件夹并说明依据。不要改写素材。"
        data={
          pub.length && all.length
            ? JSON.stringify({ 文件夹: all.map((f) => f.name), 素材: context(pub) }, null, 2)
            : ''
        }
        emptyHint={all.length ? '请勾选可公开素材。自留、需匿名和受众记录仅可手动整理。' : '请先新建文件夹。'}
        organize={(cards) => {
          const moves = new Map<Item, (typeof all)[number]>()
          const warnings: string[] = []
          const counts = new Map<number, number>()
          for (const c of cards)
            if (c.index !== undefined) counts.set(c.index, (counts.get(c.index) ?? 0) + 1)
          cards.forEach((c, k) => {
            const n = c.index ?? 0
            const item = pub[n - 1],
              dest = all.find((f) => f.name === c.folder)
            if (!Number.isInteger(n) || !item) warnings.push('回执第 ' + (k + 1) + ' 项的素材序号无效')
            else if (counts.get(n)! > 1) warnings.push('序号 ' + n + ' 重复，未移动')
            else if (!dest) warnings.push('序号 ' + n + ' 未匹配到已有文件夹')
            else moves.set(item, dest)
          })
          return (
            <>
              <p>
                匹配 {moves.size} / {pub.length} 条，仅应用下面已匹配的建议。
              </p>
              {warnings.map((t, k) => (
                <p className="bad" key={k}>
                  {t}
                </p>
              ))}
              {pub.map(
                (i, k) =>
                  !moves.has(i) && (
                    <p key={i.id}>
                      第 {k + 1} 条「{clip(i.text, 22)}」缺少可用建议，未处理
                    </p>
                  ),
              )}
              {Array.from(moves, ([i, d]) => (
                <p key={i.id}>
                  {clip(i.text, 22)} → <b>{d.name}</b>
                </p>
              ))}
              <button
                disabled={!moves.size}
                onClick={() =>
                  apply(db.items.map((i) => (moves.has(i) ? { ...i, folder: moves.get(i)!.id } : i)))
                }
              >
                应用归类建议 · {moves.size} 条
              </button>
            </>
          )
        }}
      />
    </section>
  )
}
