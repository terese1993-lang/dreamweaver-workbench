import { z } from 'zod'
import { commerceSchema } from './brief.ts'
import { planSchema } from './tweet-plan.ts'

import { columns, scriptModes, scriptQuestions } from './screenplay.ts'

export const unfiled = '@unfiled'
export const folderIcons = [
  'auto',
  'folder',
  'feather',
  'book',
  'film',
  'idea',
  'star',
  'coffee',
  'camera',
  'heart',
] as const
export const defaultFolders = [
  { id: 'x', name: 'X 推文' },
  { id: 'novel', name: '小说' },
  { id: 'script', name: '剧本' },
  { id: 'misc', name: '随想杂记' },
]
export const types = [
  '工作经历',
  '行业常识',
  '踩坑经历',
  '实际测试',
  '情绪触动',
  '评论与交流',
  '故事碎片',
  '小说',
  '剧本',
] as const
export const privacy = ['仅自留', '需匿名', '可公开'] as const
export const formats = ['普通主帖', 'X 长文', '原创视频', '引用帖'] as const
export const aims = ['拉新', '深耕', '日常分享', '作品展示', '商业合作'] as const
// 起点序号保存在 v1 备份中，保留原有 0–5。
export const novelStart = 6
export const scriptStart = 7
export const starts = [
  [
    '不知道今天写什么',
    '从今天的小事里找',
    '今天哪件事，你回家以后还想再说两句？',
    '哪一个细节还记得特别清楚？',
    '你当时是怎么处理的？',
  ],
  [
    '有一件事想吐槽',
    '先把想说的话倒出来',
    '今天最让你忍不住想吐槽的是什么？',
    '对方哪句话让你有这个反应？',
    '你当时最想回一句什么？',
  ],
  [
    '有观点，缺素材',
    '找例子，也看看反例',
    '你最想让人听见的那句话是什么？',
    '你见过哪件事能说明它？有原文链接也可以贴进来。',
    '什么情况下，这句话可能不成立？',
  ],
  [
    '一堆素材，理不出来',
    '从舍不得删的那句开始',
    '把手头的碎片贴一段进来吧，哪段都行。',
    '哪一句是你最舍不得删的？',
    '这些事之间，哪两件有前后关系？',
  ],
  [
    '想讲一个故事',
    '从人物和场面开始',
    '你的主角现在最想得到什么？',
    '谁或者什么挡住了他？',
    '他愿意付出什么代价？',
    '你最想写的那个场面里，他做了什么？',
  ],
  [
    '把工作经历写成内容',
    '想想刚入行时的自己',
    '今天工作里，哪件小事让你多花了时间？',
    '你习以为常的哪一步，新人可能不知道？',
    '再来一次，你会提前做什么？',
  ],
  [
    '小说',
    '从人物眼下的事写起',
    '这一段跟着谁看？他眼下最在意哪件事？',
    '他先看到或听到了什么？当时怎么想？',
    '他接着做了什么？旁边的人怎么回应？',
    '到这一段结束，什么变了？也可以停在一个日常细节上。',
  ],
  ['剧本', '分集、拆镜、局部改稿与审读'],
]
export const stages = ['遇到问题', '尝试', '结果', '方法', '反馈', '复盘']
export const prompts = [
  '最早卡在哪一步？',
  '你先动手试了什么？',
  '结果跟你预想的差在哪儿？',
  '再来一次，你会按什么顺序做？',
  '别人照着试过以后，怎么跟你说的？',
  '过了一段时间，哪一步你又改了？',
]
export const audience = '这次最想说给谁听？'
export const day = (d = new Date()) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
export const time = () => new Date().toTimeString().slice(0, 5)
export const id = () => crypto.randomUUID()
export const clip = (s: string, n = 46) => (s.length > n ? s.slice(0, n) + '…' : s)
export const baseline = {
  post_video: 25,
  quote: 7,
  reply: 5,
  favorite: 0.708,
  not_interested: -61.8,
  retweet: 1,
  photo_expand: 0.05,
  video_open: 0,
  click: 0.274,
  open_link: 0.2,
  profile_click: 0,
  vqv: 0,
  share: 2.118,
  share_via_dm: 5,
  share_via_copy_link: 20,
  dwell: 0.05,
  quoted_click: 0.05,
  quoted_vqv: 0,
  follow_author: 4,
  post_unexplored: 0.02,
  grok_analyze: 0,
  completion: 0,
  cont_dwell_time: 0.0075,
  cont_click_dwell_time: 0.385,
  block_author: -31.2,
  mute_author: -58.8,
  report: -234,
  not_dwelled: -0.02,
}
const s = z.string(),
  uid = z.uuid(),
  date = z.iso.date(),
  num = z.int().nonnegative(),
  level = z.enum(privacy)
export const validDate = (d: string) => date.safeParse(d).success
export const item = z.object({
  id: uid,
  date,
  q: s,
  text: s.min(1),
  images: z.array(uid).optional(),
  folder: s.optional(),
  kind: z.enum(types),
  tags: s,
  level,
  role: z.enum(['素材', '受众']),
})
export const post = z.object({
  id: uid,
  date,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  format: z.enum(formats),
  title: s,
  focus: z.boolean(),
  intro: s,
  views: num.nullable(),
  quotes: num.nullable(),
  saves: num.nullable(),
  follow: z.array(z.object({ text: s, done: z.boolean() })).max(2),
  uncertain: z.array(z.enum(['views', 'quotes', 'saves'])).optional(),
  hash: s,
})
const flow = z.object({
  start: z
    .int()
    .min(-1)
    .max(starts.length - 1),
  step: num,
  scriptMode: z.enum(scriptModes).optional(),
  shot: z.array(s).length(columns.length).optional(),
  guide: num.max(2).optional(),
  plan: planSchema.optional(),
  planPaused: z.boolean().optional(),
  freeFrom: z.enum(['ask', 'choose', 'draft']).optional(),
  preview: z.boolean().optional(),
  starter: s.trim().min(1).max(120).optional(),
  refs: z.array(uid),
  answers: z.array(uid),
  input: s,
  kind: z.enum(types),
  level,
  tags: s,
  topic: s,
  phase: z.enum(['home', 'ask', 'choose', 'draft']),
  draft: s,
})
export const schema = z.object({
  version: z.literal(1),
  commerce: commerceSchema.optional(),
  items: z.array(item),
  folderLayout: z.literal(2).optional(),
  folders: z
    .array(
      z.object({
        id: s.min(1).refine((id) => id !== unfiled),
        name: s.trim().min(1).max(24),
        color: z.int().min(0).max(5).optional(),
        icon: z.enum(folderIcons).optional(),
        cover: uid.optional(),
      }),
    )
    .optional(),
  posts: z.array(post),
  flow,
  history: z.array(flow),
  review: s,
  reviewPlan: planSchema.optional(),
  format: z.enum(formats),
  aim: z.enum(aims),
  reach: num.nullable(),
  metricsVersion: z.literal(2).optional(),
  uncertainReach: z.boolean().optional(),
  asOf: date,
  weights: z.record(s.regex(/^[a-z][a-z0-9_]*$/), z.number()),
  ruleHistory: z
    .array(z.object({ weights: z.record(s.regex(/^[a-z][a-z0-9_]*$/), z.number()), source: s }))
    .optional(),
  source: s,
  quick: s,
  quickKind: z.enum(types).optional(),
})
export type State = z.infer<typeof schema>
export type Folder = NonNullable<State['folders']>[number]
export function folders(db: State): Folder[] {
  return db.folders ?? defaultFolders
}
export function destination(db: State, key: string) {
  return folders(db).some((f) => f.id === key) ? key : unfiled
}
export function folderOf(db: State, i: Item) {
  if (i.folder) return i.folder
  return destination(
    db,
    i.kind === '小说'
      ? 'novel'
      : i.kind === '剧本'
        ? 'script'
        : i.q === '随手记' || i.kind === '故事碎片' || i.kind === '情绪触动'
          ? 'misc'
          : 'x',
  )
}
export type Item = z.infer<typeof item>
export type Post = z.infer<typeof post>
export type Flow = z.infer<typeof flow>
export const empty = (): Flow => ({
  start: -1,
  step: 0,
  refs: [],
  answers: [],
  input: '',
  kind: '情绪触动',
  level: '仅自留',
  tags: '',
  topic: '',
  phase: 'home',
  draft: '',
})
export const fresh = (): State => ({
  version: 1,
  items: [],
  posts: [],
  flow: empty(),
  history: [],
  review: '',
  format: formats[0],
  aim: aims[0],
  metricsVersion: 2,
  reach: null,
  asOf: day(),
  weights: baseline,
  source: '内置 · 303c941',
  quick: '',
})
export function validate(data: string) {
  return validateState(JSON.parse(data))
}
export function validateState(data: unknown) {
  const v = schema.parse(data)
  if (!v.metricsVersion) {
    v.metricsVersion = 2
    if (v.reach === 0) {
      v.reach = null
      v.uncertainReach = true
    }
    for (const p of v.posts)
      for (const k of ['views', 'quotes', 'saves'] as const)
        if (p[k] === 0) {
          p[k] = null
          ;(p.uncertain ??= []).push(k)
        }
  }
  if (v.folderLayout && !v.folders) throw Error()
  if (v.folders) {
    if (new Set(v.folders.map((f) => f.id)).size !== v.folders.length) throw Error()
    // Legacy lists overlaid the presets. Layout 2 stores the exact order, including an empty shelf.
    if (!v.folderLayout) {
      const previous = new Map<string, Folder>(defaultFolders.map((f) => [f.id, f]))
      for (const f of v.folders) previous.set(f.id, f)
      v.folders = [...previous.values()]
      v.folderLayout = 2
    }
  }
  const all = folders(v)
  const keys = new Set([unfiled, ...all.map((f) => f.id)])
  if (
    new Set(all.map((f) => f.name)).size !== all.length ||
    v.items.some((i) => i.folder !== undefined && !keys.has(i.folder))
  )
    throw Error()
  const ids = new Set(v.items.map((i) => i.id))
  if (
    ids.size !== v.items.length ||
    new Set(v.posts.map((p) => p.id)).size !== v.posts.length ||
    Object.keys(baseline).some((k) => !Object.hasOwn(v.weights, k))
  )
    throw Error()
  if (v.history.some((f) => f.phase === 'home')) throw Error()
  for (const f of [v.flow, ...v.history])
    if (
      (f.phase !== 'home' && (!starts[f.start] || f.step >= questions(f).length)) ||
      (f.start === scriptStart && f.phase === 'choose') ||
      [...f.refs, ...f.answers].some((x) => !ids.has(x))
    )
      throw Error()
  return v
}
export const key = 'dreamweaver.public.v1'
export function read() {
  const data = localStorage.getItem(key)
  return data === null ? fresh() : validate(data)
}
export function tags(i: Item) {
  return i.tags.split(/[,，\s#、]+/).filter(Boolean)
}
export function questions(f: Flow) {
  if (f.start === scriptStart) return scriptQuestions[f.scriptMode ?? scriptModes[0]]
  const qs = starts[f.start]?.slice(2) ?? []
  if (f.starter && f.start >= 0 && f.start < novelStart) qs[0] = f.starter
  if (f.topic) qs[0] = f.topic
  return f.start === novelStart ? qs : [...qs, audience]
}
export function material(f: Flow, items: Item[]) {
  return [...new Set([...f.refs, ...f.answers])].map((x) => items.find((i) => i.id === x)!).filter(Boolean)
}
// Skip nested Rust comments and mask quoted examples, keeping parameter names only.
function ruleCode(input: string) {
  let out = '',
    depth = 0
  for (let i = 0; i < input.length;) {
    if (input.startsWith('/*', i)) {
      depth++
      i += 2
      out += ' '
      continue
    }
    if (depth) {
      if (input.startsWith('*/', i)) {
        depth--
        i += 2
      } else i++
      continue
    }
    if (input.startsWith('//', i)) {
      const end = input.indexOf('\n', i)
      i = end < 0 ? input.length : end
      continue
    }
    if (input[i] === 'r' && /^r#*"/.test(input.slice(i, i + 260))) {
      const hashes = input.slice(i + 1, input.indexOf('"', i))
      const end = input.indexOf('"' + hashes, i + hashes.length + 2)
      if (end === -1) throw Error('源文件格式异常，保留当前版本。')
      i = end + 1 + hashes.length
      out += ' '
      continue
    }
    if (input[i] === '"') {
      const start = i++
      while (i < input.length && input[i] !== '"') i += input[i] === '\\' ? 2 : 1
      if (i >= input.length) throw Error('源文件字符串不完整。')
      const quoted = input.slice(start, ++i)
      out += /^"rust_home_mixer_\w+_weight"$/.test(quoted) ? quoted : '""'
      continue
    }
    out += input[i++]
  }
  if (depth) throw Error('源文件注释不完整，保留现有版本。')
  return out
}
export function parseRules(weights: string, params: string) {
  weights = ruleCode(weights)
  params = ruleCode(params)
  if ([...weights.matchAll(/pub\s+struct\s+ValueModelWeights\s*\{/g)].length !== 1)
    throw Error('源文件字段缺失或结构重复，保留现有版本。')
  const fields = Array.from(
    (weights.match(/pub struct ValueModelWeights\s*\{([^}]+)\}/)?.[1] ?? '').matchAll(/pub\s+(\w+):\s*f64/g),
    (m) => m[1],
  )
  if (new Set(fields).size !== fields.length) throw Error('源文件字段重复，保留现有版本。')
  const names = new Set<string>()
  for (const m of params.matchAll(/"rust_home_mixer_(\w+)_weight"/g)) {
    if (!fields.includes(m[1])) continue
    if (names.has(m[1])) throw Error('参数重复定义，保留现有版本。')
    names.add(m[1])
  }
  const result: Record<string, number> = {}
  for (const m of params.matchAll(
    /param!\(\s*\w+,\s*f64,\s*"rust_home_mixer_(\w+)_weight",\s*([-+\deE.]+)\s*,?\s*\)/g,
  )) {
    if (fields.includes(m[1]) && Number.isFinite(+m[2])) result[m[1]] = +m[2]
  }
  if ([...names, ...Object.keys(baseline)].some((k) => !Object.hasOwn(result, k)))
    throw Error('源文件字段缺失或格式变化，保留现有版本。')
  return result
}
