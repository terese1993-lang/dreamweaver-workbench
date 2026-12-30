// audience-rhythm (H10) / review-checklist. 预设是可调的写作起点。
import { z } from 'zod'
import { passages, stages } from './diagnosis.ts'

import { methods, rewards, writing, type Method, type Reward } from './tweet-methods.ts'
export const moods = [
  '好奇',
  '意外',
  '疑惑',
  '着急',
  '期待',
  '紧张',
  '共鸣',
  '会心',
  '痛快',
  '释然',
  '安心',
  '平静',
  '感动',
  '惊喜',
  '不甘',
  '无奈',
] as const
export const tempos = ['快进', '展开', '停一停'] as const
export const hooks = [
  {
    反常结果: '先摆出和平时不同的结果。读者会想知道哪一步出了岔子？',
    眼前难题: '说清谁被卡在哪一步，先省下用不着的背景。',
    一句原话: '听到这句话时，你手上正在做什么？',
    生活细节: '挑一个读者能想象出来的动作，带他到现场。',
  },
  {
    动作停顿: '把打断原来动作的那一刻写清楚，留到下一句再解释。',
    对照实测: '两次做法差在哪里？把测量条件或记录放在差异旁边。',
    新线索: '哪件小事让原来的解释说不通了？',
    试了一招: '写出你实际改动的一步，留下起作用的条件。',
    条件变化: '什么限制变了？接下来你多了哪种选择？',
    对方回应: '对方接下来做了什么，让你有了新的感受？',
  },
  {
    揭开答案: '回看首句，前面哪条线索能解释这个结果？',
    交代结果: '让人看见具体变化，保留代价和适用范围。',
    呼应开头: '回到开头的物件或原话，此刻它有了什么新意思？',
    留点余味: '停在一个能让人明白心意的动作上。',
    引出下篇: '先交代本帖的结果，再留下由它带来的新问题。',
  },
] as const
export const paceTip = {
  快进: '试着删掉重复的解释，检查有没有一起删掉必要条件。',
  展开: '把做法和发生的变化连起来读，哪一步值得多说一句？',
  停一停: '给反应留点位置。读到这里已经明白，就别再解释一遍。',
}
type Setting = [(typeof moods)[number], number, (typeof tempos)[number]]
type Preset = {
  payoff: string
  beats: [Setting, Setting, Setting]
  check: string
}
const presets: Record<Reward, Preset> = {
  认知反转: {
    payoff: '揭晓后，哪个细节有了另一种解释？',
    beats: [
      ['好奇', 3, '快进'],
      ['疑惑', 5, '展开'],
      ['意外', 2, '停一停'],
    ],
    check: '回头能找到线索吗？别为了反转藏起理解事情必需的事实。',
  },
  解决难题: {
    payoff: '改了什么？别人照做时要满足哪些条件？',
    beats: [
      ['共鸣', 4, '快进'],
      ['期待', 3, '展开'],
      ['释然', 1, '快进'],
    ],
    check: '对照改动前后，读者能照着试哪一步？',
  },
  拿回主动: {
    payoff: '做完这件事，你现在能自己决定什么？',
    beats: [
      ['不甘', 4, '展开'],
      ['紧张', 5, '快进'],
      ['痛快', 3, '展开'],
    ],
    check: '哪个选择改变了结果？把付出的代价也留下。',
  },
  喜剧反差: {
    payoff: '哪句原话或哪个后果让人笑出来？',
    beats: [
      ['好奇', 2, '展开'],
      ['期待', 4, '停一停'],
      ['会心', 1, '快进'],
    ],
    check: '反差出来之后，试着去掉解释笑点的那一句。',
  },
  温情余韵: {
    payoff: '哪个动作让你知道对方一直记得？',
    beats: [
      ['平静', 1, '展开'],
      ['共鸣', 2, '展开'],
      ['安心', 1, '停一停'],
    ],
    check: '照顾落在哪个小动作上？可以安心停在这里。',
  },
}
function beatSchema(options: object) {
  return z.object({
    mood: z.enum(moods),
    tension: z.int().min(1).max(5),
    pace: z.enum(tempos),
    hook: z.enum(Object.keys(options) as [string, ...string[]]),
    note: z.string(),
  })
}
export const planSchema = z.object({
  method: z.enum(methods).default(methods[0]),
  reward: z.enum(rewards),
  at: z.enum(stages),
  beats: z.tuple([beatSchema(hooks[0]), beatSchema(hooks[1]), beatSchema(hooks[2])]),
})
export type Plan = z.infer<typeof planSchema>
const entries: Record<Method, [keyof (typeof hooks)[0], keyof (typeof hooks)[1], keyof (typeof hooks)[2]]> = {
  从动作打断预期: ['生活细节', '动作停顿', '揭开答案'],
  先亮出意外结果: ['反常结果', '对照实测', '交代结果'],
  从一次改口讲观点: ['一句原话', '新线索', '揭开答案'],
  把卡点拆给新人: ['眼前难题', '试了一招', '交代结果'],
  让后果自己逗人: ['生活细节', '条件变化', '呼应开头'],
  把关心写进小事: ['生活细节', '对方回应', '留点余味'],
  说清变化和选择: ['眼前难题', '条件变化', '交代结果'],
}
export function makePlan(method: Method = methods[0], previous?: Plan): Plan {
  const reward = writing[method].reward
  const preset = presets[reward]
  return planSchema.parse({
    method,
    reward,
    at: previous?.at ?? '结尾',
    beats: preset.beats.map(([mood, tension, pace], i) => ({
      mood,
      tension,
      pace,
      hook: entries[method][i],
      note: previous?.beats[i].note ?? '',
    })),
  })
}
export function cue(plan: Plan, index: number) {
  const at = stages.indexOf(plan.at)
  const method = writing[plan.method]
  if (index === at) return plan.reward === method.reward ? method.cues[2] : presets[plan.reward].payoff
  if (index > at)
    return index === 1
      ? '先说了结果，哪一步最值得回过头展开？'
      : '结果已经揭晓，后来有什么变化？也可以在这里停下。'
  return method.cues[index]
}
export function hookTip(i: number, hook: string) {
  const choices: Readonly<Record<string, string>> = hooks[i]
  return choices[hook]
}
export function planBrief(plan: Plan, notes = false) {
  return {
    写法: plan.method,
    试读重点: writing[plan.method].focus,
    爽点: plan.reward,
    兑现位置: plan.at,
    核对: presets[plan.reward].check,
    分段设计: plan.beats.map((b, i) => ({
      段落: stages[i],
      读者情绪: b.mood,
      张力: b.tension,
      节奏: b.pace,
      钩子: b.hook,
      构思: notes ? b.note : undefined,
    })),
  }
}
export const planTask =
  '将设计视作作者意图，张力 1 到 5 代表从松到紧。分开看情绪与张力，按开头、中段、结尾检查钩子、铺垫、行动与爽点兑现，指出可精简或该停留的地方。引用已有原句并给最小调整建议。没有正文时按可用素材提问。贴着当时的动作和想法，优先保留作者原话，用实际后果表达幽默或关心。数字、期限和消息要查证，不编内幕或人为制造紧迫感，不用空泛的总结收尾。短帖可以合段，允许温情收尾，不强加冲突或反转。'
export function readBeats(plan: Plan, text: string) {
  const parts = passages(text)
  const groups = [parts.slice(0, 1), parts.slice(1, -1), parts.slice(-1)]
  return groups.map((group, i) => {
    const b = plan.beats[i],
      first = group[0],
      last = group.at(-1)
    const passage =
      first && last
        ? { start: first.start, text: text.slice(first.start, last.start + last.text.length) }
        : undefined
    const reward = plan.at === stages[i]
    const tips: string[] = []
    if (!passage) {
      if (i === 1 && parts.length)
        tips.push(reward ? '没有独立中段。把爽点放到首句或结尾，也可以补上实际经过。' : '短帖可跳过中段。')
      else tips.push(cue(plan, i))
    } else {
      if (i === 0 && /^(?:先等等|等一下|别划走|震惊|没想到吧|万万没想到)[，！!。…\s]*$/.test(first.text))
        tips.push('先读下一句。能直接把让你吃惊的事提到开头吗？')
      if (
        /(?:仅剩|最后|还剩)\s*[一二三四五六七八九十百千万0-9]+\s*(?:个|份|天|名|席)|过会儿就删|限时抢/.test(
          passage.text,
        )
      )
        tips.push('名额或期限有出处吗？只留下能核实的限制。')
      if (
        /(?:\d{1,14}(?:\.\d{1,8})?\s*(?:[%％]|倍|分钟|小时|元|次|天|遍)|[一二三四五六七八九十百千万]{1,12}(?:分钟|小时|倍|遍))/.test(
          passage.text,
        )
      )
        tips.push('数字来自哪次记录？对比时核对时长、样本和条件。')
      if (i === 2 && parts.length === 1) tips.push('首句兼作结尾，看看这一句有没有交代结果。')
      if (i === 2 && parts.length > 1 && first.text === parts[0].text)
        tips.push('首尾原句相同。再读中段，重复这句话时，意思变了吗？')
      if (reward && /[?？][”」』’）】]*$/.test(last?.text ?? ''))
        tips.push('这里以问句收住，前面已经给出读者等的答案了吗？')
      if (b.pace === '快进' && (group.length > 2 || passage.text.length > 70))
        tips.push('这段打算快进，试着只留必要的动作和结果。')
      if (i === 1 && plan.beats.every((b) => b.tension >= 4))
        tips.push('三段张力都偏高，读者在哪儿能停下来弄清经过？')
      if (reward) tips.push(presets[plan.reward].check)
      else if (!tips.length) tips.push(hookTip(i, b.hook))
    }
    return { passage, count: group.length, tip: tips.join(' '), reward }
  })
}
