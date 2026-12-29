import type { baseline } from './data.ts'

type Rule = keyof typeof baseline
type Weights = Record<string, number>

// Keep the wording separate from the numbers. Imported and newly applied versions
// can change the sign of a field, or introduce one we haven't interpreted yet.
const labels: Record<Rule, string> = {
  post_video: '帖子带视频',
  quote: '读者引用你的帖子',
  reply: '读者回复',
  favorite: '点赞',
  not_interested: '点“不感兴趣”',
  retweet: '转发',
  photo_expand: '放大图片',
  video_open: '点开视频',
  click: '点击帖子',
  open_link: '打开链接',
  profile_click: '点进作者主页',
  vqv: '符合条件的视频观看',
  share: '分享帖子',
  share_via_dm: '通过私信分享',
  share_via_copy_link: '复制链接分享',
  dwell: '停下来看帖',
  quoted_click: '点开被引用的帖子',
  quoted_vqv: '被引用视频的有效观看',
  follow_author: '关注作者',
  post_unexplored: '还没得到充分展示的帖子',
  grok_analyze: '用 Grok 分析帖子',
  completion: '看完视频',
  cont_dwell_time: '在帖子上停留多久',
  cont_click_dwell_time: '点开后看了多久',
  block_author: '拉黑作者',
  mute_author: '静音作者',
  report: '举报',
  not_dwelled: '很快划走',
}

export function ruleLabel(key: string) {
  return Object.hasOwn(labels, key) ? labels[key as Rule] : undefined
}

// One example per writing decision. Pick only examples supported by the active version.
const tips = [
  {
    title: '问个读者答得上的问题',
    example: '晒完一周的午饭，试试把「大家怎么看」换成「你们公司楼下，15 块能吃到什么？」',
    positive: ['reply', 'quote'],
  },
  {
    title: '让人转给朋友就能用',
    example: '推荐一家小店，顺手写上哪个地铁口近、两个人花了多少。朋友收到就能约着去。',
    positive: ['share_via_copy_link', 'share_via_dm', 'share', 'retweet'],
  },
  {
    title: '开头答应的，正文给全',
    example: '标题写「三步修好模糊照片」，就把三步写出来。读到最后才发现要私信领教程，很容易让人扫兴。',
    negative: ['not_interested', 'not_dwelled', 'mute_author', 'block_author'],
  },
  {
    title: '把最想给人看的放前面',
    example: '拍旧家具翻新，先让大家看看修好的椅子，再从拆坐垫讲起。',
    positive: ['dwell', 'cont_click_dwell_time', 'cont_dwell_time', 'post_video'],
  },
  {
    title: '把下次要写的事说具体',
    example: '今天晒了阳台种的番茄，下周还打算记录收成，就告诉读者下次能看到什么。',
    positive: ['follow_author'],
  },
] satisfies { title: string; example: string; positive?: Rule[]; negative?: Rule[] }[]

export function summarizeRules(weights: Weights) {
  return tips
    .flatMap(({ title, example, positive, negative }) => {
      const key = positive?.find((k) => weights[k] > 0) ?? negative?.find((k) => weights[k] < 0)
      if (!key) return []
      return [{ title, example, reason: labels[key] + (weights[key] > 0 ? '对推荐有利' : '对推荐不利') }]
    })
    .slice(0, 3)
}

export function describeChange(key: string, before?: number, after?: number) {
  const label = ruleLabel(key)
  if (after === undefined) return (label ?? key) + '这次没读到，暂时无法判断还起不起作用。'
  if (!label) return (before === undefined ? '新增了' : '改动了') + '「' + key + '」，具体用途还不清楚。'
  const subject = '「' + label + '」'
  const direction = after > 0 ? '有利' : '不利'
  if (before === undefined)
    return '新列出了' + subject + (after === 0 ? '，默认不计入。' : '，对推荐' + direction + '。')
  if (before === after) return subject + '没变。'
  if (after === 0) return subject + '这项从' + (before > 0 ? '有利' : '不利') + '变为默认不计入。'
  if (before === 0) return subject + '以前默认不计入，现在对推荐' + direction + '。'
  if (Math.sign(before) !== Math.sign(after))
    return subject + '从' + (before > 0 ? '有利' : '不利') + '变成了' + direction + '。'
  if (after < 0) return subject + '带来的不利影响' + (after < before ? '加重了。' : '减轻了。')
  return subject + '对推荐的帮助' + (after > before ? '变大了。' : '变小了。')
}
