import { z } from 'zod'
import bundled from './styles.json' with { type: 'json' }

const line = z.string().trim().min(1).max(200)
const style = z.object({
  id: line.optional(),
  description: line.optional(),
  name: line,
  example: line,
  hook: line,
  pace: line,
  tone: line,
  ending: line.optional(),
  phrases: line.optional(),
  evidence: z.string().optional(),
  questions: z.array(line).length(3),
})
export const styles = z.array(style).min(4).max(6)
export const defaults = styles.parse(bundled)
export type Style = z.infer<typeof style>
const https = z.string().url().startsWith('https://')
const topic = z.object({
  title: z.string().trim().min(1),
  angle: line,
  url: https.optional(),
  source: line,
  category: line.optional(),
  summary: line.optional(),
  publishedAt: z.iso.datetime({ offset: true }).optional(),
})
export const feed = z.object({
  updatedAt: z.iso.datetime({ offset: true }),
  items: z.array(topic.required()).min(1).max(20),
})
export type Topic = z.infer<typeof topic>
export const examples: Topic[] = [
  { title: '最近删掉的一个常用应用', angle: '哪次使用让你决定删掉它？后来用什么代替？', source: '示例' },
  {
    title: '第一次用 AI 帮自己做家务计划',
    angle: '哪些建议你照做了，哪条在你家根本行不通？',
    source: '示例',
  },
]
export const standard = { voice: true, hot: true, corpus: true, checks: false, commerce: false, full: false }
export type Options = typeof standard
export const palettes = ['morandi', 'song'] as const
export type Palette = (typeof palettes)[number]
const conversation = z.object({
  question: z.number().int().min(0).max(4),
  answer: z.string(),
  detail: z.string(),
  follow: z.boolean(),
})
export type Conversation = z.infer<typeof conversation>
const archive = z.object({ body: z.string().min(1), time: z.number() })
export const saved = z.object({
  palette: z.enum(palettes).optional().catch(undefined),
  options: z
    .object({
      voice: z.boolean(),
      hot: z.boolean(),
      corpus: z.boolean(),
      checks: z.boolean(),
      commerce: z.boolean(),
      full: z.boolean(),
    })
    .optional()
    .catch(undefined),
  step: z.number().int().min(0).max(3),
  dark: z.boolean(),
  free: z.boolean(),
  draft: z.string(),
  idea: z.string(),
  news: z.string(),
  chosen: style.optional(),
  tab: z.enum(['idea', 'news', 'chat']).optional(),
  chat: conversation.optional(),
  angle: z.number().int().min(0).max(2).optional(),
  history: z.array(archive).optional(),
  custom: z.array(style),
  subject: topic.optional(),
  prompt: z.number().int().min(0).max(2),
})
export type State = z.infer<typeof saved>
export const key = 'dreamweaver.lite.v1'
// Recover independently so one invalid card can't erase unrelated writing.
export function recover(raw: unknown, dark = false): State {
  const s: State = { step: 0, dark, free: false, draft: '', idea: '', news: '', custom: [], prompt: 0 }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s
  for (const [k, field] of Object.entries(saved.shape)) {
    const v = Reflect.get(raw, k)
    if (v === undefined) continue
    if (k === 'custom' && Array.isArray(v)) {
      s.custom = v.flatMap((item) => {
        const parsed = style.safeParse(item)
        return parsed.success ? [parsed.data] : []
      })
    } else if (k === 'history' && Array.isArray(v)) {
      s.history = v.flatMap((item) => {
        const parsed = archive.safeParse(item)
        return parsed.success ? [parsed.data] : []
      })
    } else {
      const parsed = field.safeParse(v)
      if (parsed.success) Object.assign(s, { [k]: parsed.data })
    }
  }
  const active = s.custom.findIndex((st) =>
    s.chosen?.id ? st.id === s.chosen.id : JSON.stringify(st) === JSON.stringify(s.chosen),
  )
  const ids = new Set<string>()
  for (const st of s.custom) {
    if (!st.id || ids.has(st.id)) st.id = crypto.randomUUID()
    ids.add(st.id)
  }
  if (active >= 0) s.chosen = s.custom[active]
  else if (s.chosen?.id || s.chosen?.evidence) s.chosen = defaults[0]
  if (s.step === 3 && !s.draft.trim()) s.step = 2
  if (s.step === 2 && !s.subject) s.free = true
  if (s.step > 0 && !s.free && !s.chosen) s.chosen = defaults[0]
  return s
}

export function restore(storageKey = key) {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches
  try {
    const source = localStorage.getItem(storageKey)
    const raw = source === null ? {} : JSON.parse(source)
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error()
    return { state: recover(raw, dark), source }
  } catch {
    // Undefined prevents overwriting unreadable storage.
    return { state: recover({}, dark), source: undefined }
  }
}

export function archiveDraft(s: State, body = s.draft) {
  const history = s.history ?? []
  return body.trim() ? [{ body, time: Date.now() }, ...history.filter((item) => item.body !== body)] : history
}
export const emptyWork: Partial<State> = {
  draft: '',
  idea: '',
  news: '',
  chat: undefined,
  tab: undefined,
  subject: undefined,
  angle: undefined,
  free: false,
  step: 0,
  prompt: 0,
}

export function analyze(name: string, samples: string[]): Style {
  const first = (s: string) => s.split(/(?<=[。！？!?])|\n/)[0]
  const starts = samples.map(first)
  const lines = samples.flatMap((s) =>
    s
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean),
  )
  const sentences = lines.flatMap((p) =>
    p
      .split(/[。！？!?…]+/)
      .map((v) => v.trim())
      .filter((v) => /[\p{L}\p{N}]/u.test(v)),
  )
  const avg = Math.round(
    sentences.reduce((n, p) => n + Array.from(p).length, 0) / Math.max(sentences.length, 1),
  )
  const text = samples.join('\n')
  const paragraphs = Math.round(lines.length / samples.length)
  const counts = (pattern: RegExp) => sentences.filter((s) => pattern.test(s)).length
  const questions = (text.match(/[？?]+/g) || []).length
  const you = counts(/你|咱们|大家/)
  const me = counts(/我/)
  const q = starts.filter((x) => /[？?]/.test(x)).length
  const digits = starts.filter((x) => /\d|[一二三四五六七八九十]个/.test(x)).length
  const personal = starts.filter((x) => /我|今天|昨|上周|上次|刚才/.test(x)).length
  const majority = (n: number) => n > samples.length / 2
  const hook = majority(q)
    ? '提问开场'
    : majority(digits)
      ? '数字开场'
      : majority(personal)
        ? '经历开场'
        : samples.length === 1
          ? '直接点题'
          : '开头多样'
  const list = lines.filter((s) => /^(?:[-•·]|\d+[.、)]|[一二三]、)/.test(s)).length >= 2
  const pace = (list ? '逐条列举' : paragraphs > 1 ? '分行展开' : '单段叙述') + '，平均每句约 ' + avg + ' 字'
  const tone =
    you > 0 && you >= me
      ? '和读者对话'
      : me > 0
        ? '第一人称自述'
        : questions > sentences.length / 3
          ? '多用问句'
          : '平实陈述'
  const endQ = samples.filter((s) => /[？?][”」’"]?$/.test(s)).length
  const endDo = samples.filter((s) =>
    /下次|准备|打算|试试|以后|建议/.test(
      s
        .split(/(?<=[。！？!?])|\n/)
        .filter(Boolean)
        .at(-1) || '',
    ),
  ).length
  const ending = majority(endQ) ? '留个问题' : majority(endDo) ? '交代下一步' : '陈述收尾'
  const frequent = [
    '其实',
    '然后',
    '所以',
    '但是',
    '后来',
    '结果',
    '不过',
    '比如',
    '因为',
    '反而',
    '于是',
    '发现',
    '感觉',
    '原来',
    '还是',
    '直接',
    '居然',
    '如果',
    '没想到',
    '终于',
    '可能',
    '竟然',
    '刚好',
    '好像',
    '确实',
    '当然',
    '反正',
    '总之',
    '尤其',
    '换句话说',
  ]
    .map((word) => ({ word, n: text.split(word).length - 1 }))
    .filter((x) => x.n >= 2)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
  const phrases = frequent.map((x) => x.word + ' ×' + x.n).join('、') || '没有明显重复的常用连接词'
  const evidence =
    samples.length +
    ' 份语料 · ' +
    lines.length +
    ' 段 · ' +
    sentences.length +
    ' 句。' +
    '开头含问号 ' +
    q +
    ' 份，含数字 ' +
    digits +
    ' 份，含第一人称或时间词 ' +
    personal +
    ' 份。' +
    '含“我” ' +
    me +
    ' 句，称呼读者 ' +
    you +
    ' 句，问句收尾 ' +
    endQ +
    ' 份。' +
    (samples.length === 1 ? '只有一份，开头和收尾仅供参考。' : '')
  return {
    name,
    example: hook + ' · ' + tone + ' · ' + ending,
    hook,
    pace,
    tone,
    ending,
    phrases,
    evidence,
    questions: [
      hook === '提问开场'
        ? '你读完最想问的是什么？'
        : hook === '数字开场'
          ? '哪个可核实的数字能说明变化？'
          : hook === '经历开场'
            ? '你亲身碰到过什么类似的事？'
            : '用一句话写清你自己的看法。',
      list
        ? '每行列一个你亲自验证过的细节。'
        : you > me
          ? '朋友要是追问原因，你会拿哪件事举例？'
          : '哪一个亲眼看到或能核实的细节，让你有了这个判断？',
      ending === '留个问题'
        ? '还有哪件事你真想听听读者的经验？'
        : ending === '交代下一步'
          ? '接下来你打算怎么验证？'
          : '这件事对你有什么具体影响？',
    ],
  }
}

export function overlap(draft: string, sources: string[]) {
  const simplify = (str: string) =>
    str
      .replace(/https?:\/\/\S+/g, '')
      .replace(/[^\p{L}\p{N}]/gu, '')
      .toLowerCase()
  const body = simplify(draft)
  if (body.length < 12) return false
  const pieces = new Set<string>()
  for (const raw of sources) {
    const source = simplify(raw)
    for (let i = 0; i <= source.length - 12; i++) pieces.add(source.slice(i, i + 12))
  }
  for (let i = 0; i <= body.length - 12; i++) if (pieces.has(body.slice(i, i + 12))) return true
  return false
}

export function manual(text: string, news: boolean): Topic {
  const title = text.trim()
  const link = title.match(/https?:\/\/[^\s，。！？、）]+/i)?.[0]
  const url = https.safeParse(link)
  return {
    title,
    source: news ? '自选新闻' : '自己的事',
    url: url.success ? url.data : undefined,
    angle: news
      ? link
        ? '读完原文，挑出最意外的一点。这个变化会影响谁？'
        : '这条消息里，哪个细节跟你的生活有关？'
      : '先想想当时的场景，哪个细节让你想把它写下来？',
  }
}

export function inspect(text: string) {
  const head = text.trim().split(/[。\n！!]/)[0]
  const links = /https?:\/\/[^\s，。！？、）]+/gi
  const units = (s: string) =>
    Array.from(s.normalize('NFC')).reduce((n, c) => {
      const cp = c.codePointAt(0)!
      return (
        n +
        (cp <= 4351 || (cp >= 8192 && cp <= 8205) || (cp >= 8208 && cp <= 8223) || (cp >= 8242 && cp <= 8247)
          ? 1
          : 2)
      )
    }, 0)
  const weight = units(text.replace(links, '')) + (text.match(links)?.length || 0) * 23
  return {
    weight,
    count: Array.from(text).length,
    tips: [
      head.length > 42
        ? '第一句有点长，试试把结果提前。'
        : /[?？\d]|昨天|今天|刚才|结果/.test(head)
          ? '开头有问题、时间或数字，看看是否点明了主题。'
          : '开头可试试具体场景、数字或问题。',
      text.split('\n').some((p) => p.length > 70)
        ? '有一段超过 70 字，换个意思时可以换行。'
        : '段落较短，手机上容易扫读。',
      links.test(text)
        ? '含外链，发布前点开核对来源和访问权限。'
        : '正文没有外链。如需注明出处，可以补上链接。',
    ],
  }
}
