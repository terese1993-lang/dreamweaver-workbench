import { tags, clip, type Item } from './data'
const stop = new Set(
  '今天 当时 觉得 我们 自己 一个 什么 怎么 如果 这个 那个 然后 还是 那么 之前 就是 时候 后来 已经'.split(' '),
)
export function terms(text: string) {
  const words = new Set<string>()
  for (const term of text.toLowerCase().match(/[a-z0-9]+|[\u4e00-\u9fff]+/g) || []) {
    if (/^[a-z0-9]/.test(term)) words.add(term)
    else
      for (let j = 0; j < term.length - 1; j++) {
        const s = term.slice(j, j + 2)
        if (!stop.has(s) && !/[了的我你他她也在就着是个很]/.test(s)) words.add(s)
      }
  }
  return [...words].slice(0, 180)
}
const pains = [
  ['反复修改', /改稿|返工|重来|重做|反复|改了/],
  ['时间不够', /熬夜|通宵|加班|来不及|赶工|超时/],
  ['不知道怎么开始', /卡住|不会写|没思路|第一句|空白|写不出/],
  ['沟通成本', /沟通|误会|没说清|没听懂|对接/],
] as const
function tokenize(a: Item) {
  return [
    ...new Set([
      ...tags(a).map((t) => '#' + t.toLowerCase()),
      ...pains.filter(([, re]) => re.test(a.text)).map(([s]) => '困扰·' + s),
      ...terms(a.text),
    ]),
  ]
}
const cache = new Map<string, { text: string; tags: string; words: string[] }>()
function tokens(a: Item) {
  const old = cache.get(a.id)
  if (old && old.text === a.text && old.tags === a.tags) return old.words
  const words = tokenize(a)
  if (cache.size >= 4096) cache.delete(cache.keys().next().value!)
  cache.set(a.id, { text: a.text, tags: a.tags, words })
  return words
}
const trouble = /失败|不行|没用|踩坑|没想到|放弃|白忙|不敢|卡住/
const win = /成功|终于|解决|省了|完成|好用|有用|做到了/
export function link(items: Item[]) {
  const cards: { group: Item[]; score: number; reason: string }[] = []
  const index = new Map<string, number[]>()
  const sorted = items
    .slice()
    .reverse()
    .filter((x) => x.role === '素材')
    .sort((a, b) => a.date.localeCompare(b.date))
  sorted.forEach((a, i) => {
    const matches = new Map<number, string[]>()
    for (const word of tokens(a)) {
      const hits = index.get(word) || []
      for (let j = Math.max(0, hits.length - 40); j < hits.length; j++) {
        const n = hits[j],
          words = matches.get(n)
        if (words) words.push(word)
        else matches.set(n, [word])
      }
      hits.push(i)
      index.set(word, hits)
    }
    for (let n = Math.max(i - 12, 0); n < i; n++) {
      const b = sorted[n]
      if (
        !matches.has(n) &&
        ((win.test(a.text) && trouble.test(b.text)) || (win.test(b.text) && trouble.test(a.text)))
      )
        matches.set(n, [])
    }
    const pairs = Array.from(matches, ([n, words]) => {
      const b = sorted[n],
        contrast = (win.test(a.text) && trouble.test(b.text)) || (win.test(b.text) && trouble.test(a.text))
      const score =
        words.reduce((s, w) => s + (w.startsWith('#') ? 9 : w.startsWith('困扰') ? 6 : 2), 0) +
        Number(a.date !== b.date) * 3 +
        Number(a.kind !== b.kind) * 2 +
        Number(contrast) * 4
      const reason = [
        words.slice(0, 3).join('、'),
        contrast ? '一处受阻，一处有了进展' : '',
        a.date !== b.date ? '跨日期' : '',
        a.kind !== b.kind ? '跨主题' : '',
      ]
        .filter(Boolean)
        .join(' · ')
      return { group: [b, a], score, reason }
    }).sort((x, y) => y.score - x.score)
    if (pairs.length > 1)
      cards.push({
        group: [pairs[0].group[0], pairs[1].group[0], a].sort((x, y) => x.date.localeCompare(y.date)),
        score: pairs[0].score + 1,
        reason: pairs[0].reason + ' / ' + pairs[1].reason,
      })
    cards.push(...pairs.slice(0, 2))
  })
  if (!cards.length && sorted.length >= 2)
    cards.push({
      group: [sorted[0], sorted.at(-1)!],
      score: 0,
      reason: '还没找到共同词，试着对照最早和最近的两条',
    })
  return cards
    .reverse()
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
}
export function ideas(group: Item[]) {
  const [a, b, c] = group.map((i) => '「' + clip(i.text.replace(/[。！？!?]+$/, ''), 24) + '」')
  return [
    '新选题 · ' + a + '跟' + b + '，卡住的地方一样吗？',
    '长文骨架 · 从' + a + '说起，接着写' + b + (c ? '，再回到' + c : '') + '。中间发生了什么？',
    '连续更新 · 第一篇讲' + a + '，下一篇跟进' + b + (c ? '，再用' + c + '做复盘。' : '。后来有什么变化？'),
  ]
}
