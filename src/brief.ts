import { z } from 'zod'
const s = z.string()
export const fields = {
  name: '品牌 / 项目',
  platform: '发布平台',
  goal: '推广目标',
  audience: '目标受众',
  timing: '交付 / 发布日期',
  duration: '视频时长',
  spec: '画面及交付规格',
  tags: '必带话题',
  link: '正式发布链接',
  cta: '观看 / 行动引导',
  facts: '内容亮点与实测素材',
  must: '必做与预审流程',
  avoid: '禁用项',
  sources: '参考链接',
}
export const outputs = {
  title: '标题',
  intro: '简介',
  voice: '口播稿',
  shots: '分镜时间表',
  post: '发布文案',
  check: '提审清单',
}
function strings<T extends Record<string, string>>(names: T) {
  return z.object(Object.fromEntries(Object.keys(names).map((k) => [k, s])) as Record<keyof T, z.ZodString>)
}
export const requirement = strings(fields)
export const resultSchema = strings(outputs)
export type Brief = z.infer<typeof requirement>
export type Pack = z.infer<typeof resultSchema>
const project = z.object({
  raw: s,
  file: s,
  fields: requirement,
  pack: resultSchema.optional(),

  method: s.optional(),
  pendingParse: z.boolean().optional(),
  savedRequirements: requirement.optional(),
  savedRaw: s.optional(),
})
export type Project = z.infer<typeof project>
export const commerceSchema = z.object({ current: project, history: z.array(project) })
export const blank = (): Project => ({ raw: '', file: '', fields: parseBrief('') })
export const clean = (x: string) => x.replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
const uniq = (a: string[]) => Array.from(new Set(a.map(clean).filter(Boolean)))
const platforms = [
  ['B站', /B\s*站|哔哩哔哩|bilibili/i],
  ['X', /\bX\b|推特|twitter|推文/i],
  ['小红书', /小红书/],
  ['抖音', /抖音/],
  ['视频号', /视频号/],
  ['公众号', /公众号/],
  ['微博', /微博/],
  ['YouTube', /youtube/i],
  ['TikTok', /tiktok/i],
  ['Instagram', /instagram/i],
  ['知乎', /知乎/],
] as const
const prohibited =
  /禁用|避免|禁止|不要|(?<!总|能)不能|不得|不可|不允许|规避|严禁|不带|不提|不出现|不露出|不含|限制产品|禁词|红线|避开|禁提|不许|禁忌|不要出现|排除|不涉及/
const privateLine =
  /预算|报价|费用|结算|佣金|人民币|返点|付款|税费|银行|手机号|微信号|联系人|收款|粉丝量|单价|保密|内部|合同|打款|邮箱|报酬|尾款/
const take = (a: string[], rx: RegExp) => a.filter((l) => rx.test(l)).join('\n')
// 候选视频只在明确的清单段落中查找，不把报价、投放示例或链接当成实测。
export function candidates(raw: string, avoid: string) {
  const rows = raw.split(/(?:视频清单|候选视频|参考视频列表|备选素材)[：:\s]+/).slice(1)
  const banned: string[] = avoid.match(/吊桥|喂鱼|豆包|二维码|视频号|抖音|小红书/g) || []
  if (avoid.includes('鱼')) banned.push('喂鱼')
  return uniq(
    rows.flatMap((block) =>
      block
        .split(/\r?\n/)
        .map((x) => x.replace(/_哔哩哔哩_bilibili|https?:\/\/\S+/gi, '').trim())
        .filter(
          (x) =>
            x.length >= 6 &&
            x.length <= 125 &&
            !prohibited.test(x) &&
            !privateLine.test(x) &&
            !/发布|预审|参考|建议|合作|也可以搜|^第.类|注意|要求|必带|^#|^平台|^请|截止|^(?:发布|平台|项目|品牌|主题|合作|时间|时长|类型|选题|备注|文案|交付|素材|联系人)[：:]/.test(
              x,
            ) &&
            !banned.some((w) => x.includes(w)) &&
            /AI|测评|模型|GPT|Astra|评测|测试|比赛|大赛|挑战|游戏|[《》]/i.test(x),
        ),
    ),
  ).slice(0, 60)
}
export function parseBrief(raw: string) {
  const lines = uniq(
    raw
      .replace(
        /[,，\s](?=(?:发布平台|平台|项目|品牌|推广目标|目标受众|产品|受众|时长|视频时长|发布链接|发布时间|截止时间|发布时间|核心卖点|卖点|亮点|要求|必带话题|话题|禁用词|禁止|禁用项|禁用|报价|预算|结算|联系方式|引导语|CTA)\s*[:：])/gi,
        '\n',
      )
      .split(/[\n\r；;]+/)
      .map((x) => x.replace(/^\s*(?:#{1,6}\s+|[-*•>]+\s*|\d+[、.]\s+)/, '').replace(/\*\*/g, '')),
  )
  const pick = (re: string) =>
    lines
      .filter((l) => !privateLine.test(l))
      .map((l) => l.match(new RegExp('^(?:' + re + ')\\s*[：:]\\s*(.+)', 'i'))?.[1])
      .find(Boolean)
      ?.trim() || ''
  let block = ''
  const banned: string[] = [],
    positive: string[] = [],
    features: string[] = [],
    musts: string[] = []
  for (const line of lines) {
    if (
      /^(?:[一二三四五六七八九十\d]+[、.]|文案参考|参考示例|发布内容要求|补充说明|合作渠道|参考视频|示例文案)/.test(
        line,
      )
    )
      block = ''
    const k = line.match(/^([^：:]{1,18})[：:]/)?.[1]
    if (
      k ||
      /^(?:必带话题|禁止事项|交付要求|核心卖点|推荐理由|选题清单|参考素材|注意事项|产品亮点|禁用项|发布要求)$/.test(
        line,
      )
    )
      block = k && !/^https?$/i.test(k) ? k : line
    // “禁止：A、B”只约束本行。只有单独的禁止标题才继承到下一行。
    const sectionBan = prohibited.test(block)
    if (k && line.replace(/^[^：:]*[：:]/, '').trim() && sectionBan) block = ''
    if (privateLine.test(line) || /^(?:联系方式|电话|联系邮箱|联系人|地址)[：:]/.test(line)) {
      block = ''
      continue
    }
    if (prohibited.test(line) || sectionBan) {
      banned.push(line)
      continue
    }
    positive.push(line)
    if (
      /必需|必须|要求|请(?:在|将|用|标|注|务必|于|先|提交|发布|带|遵守)|预审|审核|发布流程|发布次数|需提供|需包含|必带|必提|必做|必选|需带|需标注|强制|可见性|引导|挂载|保留|选题方向|交付|至少|不低于/.test(
        line + ' ' + block,
      )
    )
      musts.push(line)
    if (
      !k &&
      !/^(?:卖点|亮点|内容要点|实测素材|案例|核心卖点|推荐理由|产品亮点|素材|选题|选题清单|产品功能|功能点|产品特点)$/.test(
        line,
      ) &&
      /^(?:时长|必带|话题|交付|审核|发布|推广|需|请|日期|平台|联系|权益|截止)/.test(line)
    )
      block = ''
    if (
      /卖点|亮点|实测素材|产品介绍|产品优势|主打功能|产品特色|主要功能|核心功能|^素材$|^选题$|^选题清单$|推荐理由|功能点|产品特点|产品功能|^内容要点$|^案例$/.test(
        block,
      ) &&
      !line.includes('http')
    ) {
      const f = line.replace(/^[^：:]{1,18}[：:]/, '').trim()
      if (f && f !== block && !/^(?:必带|合作|口播|发布时间|发布平台|受众|目标)/.test(f)) features.push(f)
    }
  }
  const topic = pick(
    '项目名称|项目名|品牌名称|合作项目|项目|活动主题|活动名称|推广主题|推广产品|主题|产品名称|产品名|产品|品牌|商单名称|Campaign',
  )
  const heading =
    lines.find(
      (l) =>
        !privateLine.test(l) &&
        !prohibited.test(l) &&
        !l.includes('http') &&
        l.length <= 56 &&
        !/[：:]/.test(l) &&
        !/^(?:飞书|登录|与我分享|下载|Brief$|一、|合作要求|文档|发布平台)/i.test(l),
    ) || ''
  const name =
    topic ||
    positive
      .join(' ')
      .match(/(?:推广|安利|介绍|宣传|推荐)(?:一下|一款|这款|产品)?[「《“]([^」》”]{2,32})[」》”]/)?.[1] ||
    positive.join(' ').match(/(?:B\s*站\s*)?AI\s*无限竞技场/i)?.[0] ||
    heading.replace(/(?:商单|合作)?\s*brief$/i, '').trim()
  const scope = pick('发布平台|推广平台|渠道|平台|合作渠道|投放平台')
  const platform =
    scope ||
    platforms
      .filter(([, re]) => positive.some((l) => re.test(l.replace(/https?:\/\/\S+/g, ''))))
      .map(([name]) => name)
      .join('、')
  const goal =
    pick(
      '目标|推广目标|传播目标|活动目标|合作目标|核心诉求|任务目标|本周选题方向|选题方向|内容方向|合作方向',
    ) ||
    positive.find((l) => /^(?:推荐|介绍|盘点|分享|展示|邀请)/.test(l)) ||
    ''
  const duration =
    pick('视频时长|时长|主片时长|主视频时长|口播时长') ||
    positive
      .join(' ')
      .match(/[\d一二三四五六七八九十两]+\s*分(?:钟)?\s*[\d一二三四五六七八九十两]+秒/)?.[0] ||
    positive
      .join(' ')
      .match(
        /(?:不少于|不低于|至少|大于|超过|约|控制在|不超过|最多|≥|≤|>|<)?\s*[\d一二三四五六七八九十两半]+(?:\.\d+)?\s*(?:秒|分钟)?(?:\s*[-—~～至到]\s*[\d一二三四五六七八九十两半]+(?:\.\d+)?)?\s*(?:秒钟?|分钟)(?:以上|以内|以下|左右)?/,
      )?.[0]
      ?.trim() ||
    ''
  const timing =
    pick(
      '交付日期|交付时间|交稿时间|截止日期|截止时间|档期|上线时间|发布时间|本次周期|活动周期|日程|排期|DDL|Deadline',
    ) ||
    take(positive, /截止|交稿|日期|发布日|上线日|[0-9]+月[0-9]+日/)
      .split('\n')
      .slice(0, 3)
      .join('\n')
  const tagLines = take(positive, /必带|话题|标签|hashtag/i)
  const tags = uniq(
    (tagLines.includes('#') ? tagLines : positive.join('\n')).match(/#[\p{L}\p{N}_]+/gu) || [],
  ).join(' ')
  const refs = uniq(positive.join('\n').match(/https?:\/\/[^\s，。！？、；）>】)]+/gu) || [])
  const link =
    pick('发布链接|推广链接|正式链接|落地页|落地页链接|正式发布链接|跳转链接|购买链接').match(
      /^https?:\/\/[^\s，。]+/,
    )?.[0] || ''
  const spec = take(
    positive,
    /横[屏版]|竖[屏版]|[0-9]{3,4}[pP]|[0-9]+[×x*][0-9]+|分辨率|[0-9]+\s*(?:MB|帧|fps)|图文|原创视频|切片|字数|字以内|真人配音/i,
  )
  return {
    name,
    platform,
    goal,
    audience: pick('目标人群|受众|目标用户|用户画像|人群|目标受众'),
    timing,
    duration,
    spec,
    tags,
    link,
    cta: pick('引导语|行动引导|观看引导|结尾引导|CTA|引导|口号|slogan'),
    facts: uniq(
      features.length
        ? features
        : /视频清单|候选视频|参考视频列表|备选素材/.test(raw)
          ? []
          : positive
              .flatMap((line) => line.split(/[。；;\n]/))
              .map((x) => x.trim())
              .filter(
                (x) =>
                  x.length < 130 &&
                  !/https?:|发布|预审|合作|引导|必带|广告|平台|推广|交付|#|须|数据要求/.test(x) &&
                  /支持|可以一键|实测|包含了|能够|特色是|主打|只需|内置/.test(x),
              )
              .map((x) => x.replace(/^.*?(?:功能|主打|特色|优点|特点|产品介绍)[：:]/, '')),
    ).join('\n'),
    must: uniq(musts).join('\n'),
    avoid: uniq(banned).join('\n'),
    sources: refs.filter((u) => u !== link).join('\n'),
  }
}
export function seconds(text: string) {
  const t = text
    .replace(/半分钟/g, '30秒')
    .replace(/分(?=\s*[\d零一二两三四五六七八九十]+秒)/g, '分钟')
    .replace(/[零一二两三四五六七八九十]+/g, (s) => {
      const digit = (c: string) => '零一二三四五六七八九'.indexOf(c === '两' ? '二' : c)
      const [a, b] = s.split('十')
      return b === undefined
        ? Array.from(s, digit).join('')
        : String((a ? digit(a) : 1) * 10 + (b ? digit(b) : 0))
    })
  const m = t.match(/(\d+(?:\.\d+)?)\s*(秒|分钟)?(?:\s*[-—~～至到]\s*(\d+(?:\.\d+)?))?\s*(秒|分钟)?/)
  if (!m) return 60
  const unit = (m[4] || m[2]) === '分钟' ? 60 : 1
  const a = Number(m[1]) * (m[2] ? (m[2] === '分钟' ? 60 : 1) : unit)
  const other = t.match(/分钟\s*(\d+)秒/)
  const n = m[3]
    ? (a + Number(m[3]) * unit) / 2
    : other
      ? a + Number(other[1])
      : a + (/以上|超过|大于|至少|不少于|不低于|≥|>/.test(text) && !/不超过/.test(text) ? 3 : 0)
  return Number.isFinite(n) ? Math.max(1, Math.round(n)) : 60
}
const stamp = (n: number) => [Math.floor(n / 60), n % 60].map((t) => String(t).padStart(2, '0')).join(':')
export function storyboard(voice: string, time: number) {
  const paragraphs = voice.split(/\n+/).map(clean).filter(Boolean)
  const n = Math.min(paragraphs.length, time),
    total = paragraphs.join('').length
  let start = 0,
    used = 0
  return paragraphs
    .slice(0, n)
    .map((text, i) => {
      const last = i === n - 1
      if (last) text = paragraphs.slice(i).join(' ')
      used += text.length
      const end = last
        ? time
        : Math.min(time - (n - 1 - i), Math.max(start + 1, Math.round((time * used) / total)))
      const visual =
        i === 0
          ? '开场特写，展示问题或结果'
          : last
            ? '收尾，展示项目名与行动引导'
            : /对比|差别|区别/.test(text)
              ? '同条件对照，标出差异'
              : '展示对应操作与细节，标注素材出处'
      const line = stamp(start) + '–' + stamp(end) + '  ' + visual + '\n' + text
      start = end
      return line
    })
    .join('\n\n')
}
export function produce(b: Brief): Pack {
  const name = b.name.trim() || '【项目名待补】'
  const info = uniq(b.facts.split(/\n|[；;]/)).filter((x) => !privateLine.test(x) && !prohibited.test(x))
  const focus = info[0]?.replace(/[。！]$/, '') || ''
  const goal = b.goal.split(/[。（\n]/)[0].trim()
  const safeGoal =
    goal &&
    !privateLine.test(goal) &&
    !prohibited.test(goal) &&
    !/(必须|预审|要求|发布|甲方|转化|曝光|传播|引流)/.test(goal)
      ? goal
      : ''
  const where = /B站|B\s*站|哔哩哔哩/i.test(b.platform)
  const lead =
    b.cta ||
    (where
      ? '去 B 站搜「' + name.replace(/^B\s*站\s*/, '') + '」，看看完整内容。'
      : b.link
        ? '点开链接，看看具体怎么用。'
        : '【补充指定的行动引导】')
  const sentence = (x: string) => (/[。？！!?…]$/.test(x) ? x : x + '。')
  const subtitle = (focus || safeGoal)
    .split(/[。！？；]/)[0]
    .split('，')
    .slice(0, 2)
    .join('，')
    .slice(0, 32)
  const title = subtitle ? subtitle + '｜' + name : name + '，有哪些值得看的细节？'
  const opening = (b.audience ? '如果你是' + b.audience + '，' : '') + '这次聊聊「' + name + '」。'
  const hook = focus
    ? sentence(info[0])
    : safeGoal
      ? sentence(safeGoal.replace(/^核心分享/, '这次来聊聊'))
      : '「' + name + '」最值得看的地方在哪儿？'
  const parts = info.length
    ? info.slice(1).map(sentence)
    : ['【补充一个具体场景，说明做法和结果】', '【补一条真实观察或推荐理由】']
  const context =
    safeGoal && focus && safeGoal !== focus && /^(盘点|介绍|分享|实测|对比|看看)/.test(safeGoal)
      ? '这次在「' + name + '」里，' + sentence(safeGoal)
      : opening
  const voice = [hook, context, ...parts, lead].join('\n\n')
  const intro = [
    opening,
    info.length ? info.map(sentence).join('') : safeGoal || '【补充本期具体内容】',
    lead,
  ].join('\n')
  const post = [
    hook,
    context,
    ...parts.filter((part) => !part.startsWith('【补')).slice(0, 2),
    lead,
    b.link || (where ? '【B站视频链接】' : /链接|跳转|落地页/.test(b.must) ? '【发布链接待补】' : ''),
    b.tags,
  ]
    .filter(Boolean)
    .join('\n\n')
  const check = [
    b.timing && '排期　' + b.timing,
    b.platform && '平台　' + b.platform,
    b.duration && '视频时长　' + b.duration,
    ...uniq([b.spec, b.must].join('\n').split('\n')),
    b.avoid && '限制项\n' + b.avoid,
    b.tags && '话题　' + b.tags,
    '核对实际账号、素材来源、可见性与最终链接。',
  ]
    .filter(Boolean)
    .join('\n')
  return { title, intro, voice, shots: storyboard(voice, seconds(b.duration)), post, check }
}
export function review(b: Brief, o: Pack) {
  const pending: string[] = []
  if (!b.name.trim()) pending.push('补项目名')
  if (!b.platform.trim()) pending.push('确认发布平台')
  if (!b.timing.trim()) pending.push('确认交付日期')
  if (!b.duration.trim() && /视频|口播/.test(b.spec + b.must)) pending.push('确认视频时长')
  if (!b.facts.trim()) pending.push('补充真实素材或实测结果')
  if (Object.values(o).some((x) => !x.trim())) pending.push('有空白稿件，请补齐后交付')
  const pub = [o.title, o.intro, o.voice, o.post, o.shots].join('\n')
  if (/【[^】]*(?:待补|补充|补一条|展示一个|视频链接)[^】]*】/.test(pub)) pending.push('替换文案中的待补项')
  if (
    b.duration &&
    Math.abs(o.voice.replace(/\s/g, '').length / 4 - seconds(b.duration)) >
      Math.max(3, seconds(b.duration) * 0.18)
  )
    pending.push('口播估算与目标时长有差距，请试读计时')
  if (
    (/链接|落地页|跳转/.test(b.must + o.post) && !/https?:\/\/\S+/.test(o.post)) ||
    (b.link && !o.post.includes(b.link))
  )
    pending.push('发布文案需核对正式链接')
  const postedTags = o.post.match(/#[\p{L}\p{N}_]+/gu) || []
  const lost = b.tags
    .split(/[ \s,，、]+/)
    .filter((t) => t && !(t.startsWith('#') ? postedTags.some((x) => x === t) : o.post.includes(t)))
  if (lost.length) pending.push('漏掉话题 ' + lost.join(' '))
  const ban = uniq([
    ...(b.avoid.match(/二维码|联系方式|微信|小红书|抖音|TikTok|视频号|豆包|吊桥|薅羊毛/gi) || []),
    ...b.avoid
      .split(/[\n，、,；]/)
      .map((w) =>
        w.replace(/^(?:禁用词|禁用项|禁止出现|禁止|禁用|禁提|禁词|不得出现|不提|不要提及)[：: ]*/, '').trim(),
      )
      .filter((w) => w && w.length <= 18),
  ])
  if (b.avoid.includes('鱼')) ban.push('喂鱼')
  for (const word of new Set(ban))
    if (pub.toLowerCase().includes(word.toLowerCase())) pending.push('核对限制词「' + word + '」')
  return pending
}
