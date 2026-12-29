import type { State } from './data'

export const stages = ['开头', '中段', '结尾'] as const
type Draft = Pick<State, 'review' | 'format' | 'aim'>
type Passage = { text: string; start: number }
export const levels = ['优先核对', '建议调整', '可以斟酌'] as const
type Level = 0 | 1 | 2
type Issue = {
  level: Level
  title: string
  reason: string
  action: string
  passage?: Passage
  locations: Passage[]
}

export const purpose = {
  拉新: '让新读者认识我',
  深耕: '跟老读者接着聊',
  日常分享: '分享日常',
  作品展示: '展示作品',
  商业合作: '介绍合作',
}

const openingTip = {
  拉新: '只读第一句，能说出谁遇到了什么事吗？如果要读到后面才明白，就把那件事提到前面。',
  深耕: '用半句带过上次的进展，把这次的变化留在前面。',
  日常分享: '可以从当时听见的一句话，或你手上正在做的事说起。',
  作品展示: '先说做出了什么，或让读者看看用它前后的区别。',
  商业合作: '交代你和商家的关系，让读者知道这次是谁请你试用的。',
}
const formatTip = {
  普通主帖: '先说一件事，再补背景。',
  'X 长文': '先让人知道这篇想讲什么，细节可以慢慢展开。',
  原创视频: '对照视频的第一个画面，看字幕和第一句话讲的是不是同一件事。',
  引用帖: '用半句说清原帖的意思，再说你怎么看。',
}

// 保留原稿中的位置，让重复的句子也能选中正确的一处。问号可能属于网址。
export function passages(text: string) {
  const parts: Passage[] = []
  let start = 0
  function take(end: number) {
    const raw = text.slice(start, end)
    const value = raw.trim()
    if (value) parts.push({ text: value, start: start + raw.indexOf(value) })
    start = end
  }
  for (const m of text.matchAll(
    /(?:https?:\/\/|www\.)[^\s，。！？“”「」]+|\n+|[。！？!?]+[”」』’）】]*|\.(?=\s|$)/gi,
  )) {
    if (!/^(https?:|www\.)/i.test(m[0])) take(m.index + m[0].length)
  }
  take(text.length)
  return parts
}

const vague =
  /赋能|闭环|底层逻辑|颠覆认知|在这个.{0,10}时代|全网最全|干货满满|重磅来袭|深度解析|降维打击|重新定义|综上所述|首先.{0,30}其次/
const sweeping = /(?<!不)一定(?!程度|数量|范围|时间)|从来|所有人|百分之百|必然|绝对|100%|肯定/
const exchange =
  /互粉|互赞|求转发|求点赞|点赞.{0,5}(关注|转发|领取)|转发.{0,6}(抽奖|领取)|评论(区)?.{0,4}(扣|回复|打|留|发)(个)?[1一]|关注.{0,5}(私信|领取|送)|扣1|评论区见福利/
const link = /https?:\/\/|www\./i

// 每段归并同类问题。优先提醒隐私和承诺，再看理解障碍，最后是措辞和节奏。
function inspect(
  sentences: Passage[],
  index: number,
  draft: Draft,
  seen: Set<string>,
  repeated: boolean,
  long: Set<number>,
) {
  const { format, aim } = draft
  const first = sentences[0]
  const issues = new Map<string, Issue>()
  function add(level: Level, title: string, reason: string, action: string, passage?: Passage) {
    const previous = issues.get(title)
    if (!previous)
      issues.set(title, { level, title, reason, action, passage, locations: passage ? [passage] : [] })
    else if (passage) previous.locations.push(passage)
  }
  for (const p of sentences) {
    const s = p.text
    const risks = [
      ...s.matchAll(
        /(?<!\d)1[3-9]\d[ \t\u00a0\u3000\-‐‑–—]*\d{4}[ \t\u00a0\u3000\-‐‑–—]*\d{4}(?!\d)|[\w.-]+@[\w.-]+\.\w+|身份证|住址|客户名|内部资料|聊天截图/g,
      ),
    ]
    for (const hit of risks)
      add(
        0,
        '可能含有私人信息',
        '联系方式、内部资料或截图里的名字，发出去后别人也能看到。',
        '核对公开授权，遮住不该公开的姓名和联系方式，也看看截图边角。',
        risks.length > 1 ? { text: hit[0], start: p.start + hit.index } : p,
      )
    const claims = s.replace(
      /(?:从来|从)?(?:不可能|不能|不曾|不会|无法|不要|别|未曾|没有|没|不|未)(?:向你|对你|说过|说|承诺过|承诺|相信|能|会|是|再|所谓的|可以|做出|[“「"： ]){0,6}(?:保证收益|稳赚不赔|保本保收益)/g,
      '',
    )
    const quoted =
      /[“「"][^”」"]*(?:保证收益|稳赚不赔|保本保收益)[^”」"]*[”」"]|(?:他们|对方|商家|他|她)说/.test(claims)
    if (/保证收益|稳赚不赔|保本保收益/.test(claims))
      add(
        quoted ? 1 : 0,
        quoted ? '核对引述中的收益说法' : '这里可能在承诺收益',
        '读者可能以为自己也能得到同样的回报。',
        '核实原始记录，去掉无法保证的承诺，只写实际发生的结果和条件。',
        p,
      )
    if (/据说|网传|研究表明|数据显示/.test(s))
      add(
        1,
        '这句话的出处需要核实',
        '只看这句话，读者很难判断消息从哪儿来。',
        '对照原始报道或数据，标明来源和时间，没核实的说法先留在草稿里。',
        p,
      )
    if (index === 0 && /^(这个|那个|果然|接上|上次|继续|他|她|如图|还是|又来|前面说)/.test(s))
      add(
        aim === '拉新' ? 1 : 2,
        '第一句可能需要前文',
        '第一次看到这条的人可能不知道你在说谁、说哪件事。',
        aim === '深耕' ? openingTip.深耕 : '把具体的人或事放到第一句里。再单独读一遍，看看还需不需要前文。',
        p,
      )
    if (s.length > 5 && seen.has(s))
      add(
        1,
        '这句话前面写过了',
        '相同的话再出现一次，读者可能以为自己看串了行。',
        '如果想强调，可以保留。否则删掉后面这句，再读一遍。',
        p,
      )
    seen.add(s)
    if (exchange.test(s))
      add(
        1,
        '这里在要求读者互动',
        '读者的注意力容易从内容转到要完成什么操作上。',
        '有资料就直接说去哪儿找。想听反馈，可以问读者遇到过什么情况。',
        p,
      )
    const word = claims.replace(/从来[没不未]|[“「"][^”」"]*[”」"]/g, '').match(sweeping)?.[0]
    if (word)
      add(
        1,
        '这句话说得有点满',
        '「' + word + '」容易让人以为，换个人、换个条件也是这个结果。',
        /省下|耗时|分钟|小时/.test(s)
          ? '写清你这次做的是什么，前后各用了多久。没计过时，就说省了哪一步。'
          : '说说你在什么情况下试过，结果怎么样。',
        p,
      )
    const phrase = s.match(vague)?.[0]
    if (phrase)
      add(
        2,
        '这句话有点笼统',
        '读到「' + phrase + '」，还得猜它指的是哪件事。',
        '把这个说法换成你做的一件事，或做完以后看得见的变化。',
        p,
      )
    if (long.has(p.start))
      add(
        2,
        '这一段比较长',
        '在手机上连着读一大段，容易看串行。',
        '从这句附近找找，时间、地点或做法变了，就在那里另起一段。',
        p,
      )
    if (format === '普通主帖' && link.test(s))
      add(
        2,
        '正文里的外链可能打断阅读',
        '读者点进去以后，可能还没看完你的正文。',
        '如果链接不影响理解，也可以放在第一条回复里。',
        p,
      )
  }
  if (index === 2 && repeated)
    add(
      2,
      '这张配图以前用过',
      '本机有一条主帖记录用了完全相同的图片。',
      '看看是否选中了旧截图。系列封面可以继续用。',
    )
  if (index === 1 && first && !issues.size && aim !== '日常分享') {
    const text = sentences.map((p) => p.text).join('\n')
    if (format === '引用帖' && !/我|认为|觉得|同意|不同意|实测/.test(text))
      add(
        2,
        '你的看法还不太明显',
        '如果只讲原帖的内容，读者可能还想知道你怎么看。',
        '挑一个你同意或有疑问的地方，补一句原因。',
        first,
      )
    else if (
      !/\d|昨天|今天|上周|小时|分钟|回家|打开|「|“|试了|做了|收到|看到|换了/.test(text) &&
      /道理|方法|思路|经验|效率|效果|提升|改善/.test(text)
    )
      add(
        2,
        '这里少了个具体例子',
        '只讲想法，读者可能想象不出当时的情形。',
        '挑一个当时的动作或一句原话，让人看见你是怎么做的。',
        first,
      )
  }
  const hints = [
    openingTip[aim] + (format === '普通主帖' ? '' : formatTip[format]),
    aim === '日常分享'
      ? '把当时最在意的动作或原话留下来就好。'
      : '从这里读到结果。如果中间跳了一步，补一句你当时做了什么。',
    aim === '日常分享'
      ? '停在你想分享的那个瞬间就好。'
      : aim === '作品展示'
        ? '想让人试用的话，可以告诉读者第一步点哪里。'
        : aim === '商业合作'
          ? '写清实际用过的条件，方便读者和自己的情况比较。'
          : '把第一句和最后一句连起来读。事情的结果已经说清楚就可以收尾，有新进展再单独写。',
  ]
  return { issues: [...issues.values()].sort((a, b) => a.level - b.level), first, hint: hints[index] }
}

export function examine(draft: Draft, repeated: boolean) {
  const parts = passages(draft.review)
  if (!parts.length) return null
  const long = new Set<number>()
  const limit = draft.format === 'X 长文' ? 240 : 135
  // 一段即使跨越开头、中段和结尾，也只提醒一次。
  let cursor = 0
  for (const line of draft.review.matchAll(/[^\n]+/g)) {
    if (line[0].trim().length <= limit) continue
    while (parts[cursor]?.start < line.index) cursor++
    const p = parts[cursor]
    if (p) long.add(p.start)
  }
  const seen = new Set<string>()
  const groups = [parts.slice(0, 1), parts.slice(1, -1), parts.length > 1 ? parts.slice(-1) : []]
  const steps = groups.map((group, i) => inspect(group, i, draft, seen, repeated, long))
  return { steps, parts }
}
