import { useState } from 'react'
import { Activity, LocateFixed, Sparkles, Star, ArrowUp } from 'lucide-react'
import { AI, Select } from './common'
import { context, shareable } from './agent'
import { clip, type Item } from './data'
import { stages } from './diagnosis'
import {
  hooks,
  hookTip,
  makePlan,
  moods,
  paceTip,
  planBrief,
  planTask,
  cue,
  readBeats,
  tempos,
  type Plan,
} from './tweet-plan'
import { methods, rewards, writing } from './tweet-methods'
import './tweet.css'

export function TweetTools({
  index,
  focus,
  plan,
  change,
  items,
  draft,
  back,
}: {
  index: number
  focus: (i: number) => void
  plan: Plan
  change: (plan: Plan) => void
  items: Item[]
  draft: string
  back: () => void
}) {
  const [source, choose] = useState('')
  const [grant, allow] = useState('')
  const reference = items.find((x) => x.id === source)
  const visible = items.filter(shareable)
  const beat = plan.beats[index]
  const signature = JSON.stringify([plan, draft, visible.map((i) => i.id)])
  const include = grant === signature
  function apply(next: Plan) {
    allow('')
    change(next)
  }
  function update(patch: Partial<typeof beat>) {
    const beats: Plan['beats'] = [...plan.beats]
    beats[index] = { ...beat, ...patch }
    apply({ ...plan, beats })
  }
  const method = writing[plan.method]
  function setMethod(next: Plan['method']) {
    const original = makePlan(plan.method, plan)
    if (
      (plan.reward !== original.reward || JSON.stringify(plan.beats) !== JSON.stringify(original.beats)) &&
      !confirm('切换写法会重设爽点、情绪、张力、钩子和节奏。保留构思、兑现位置和正文，继续？')
    )
      return
    apply(makePlan(next, plan))
  }
  const points = plan.beats.map((b, i) => [i * 100 + 50, 92 - b.tension * 16])
  const line = points.map((p) => p.join(',')).join(' ')
  return (
    <div className="tweet-tools" id="tweet-tools" tabIndex={-1}>
      <h2>
        <Activity /> 推文设计 <small>剧本 Skill</small>
        <button className="link" onClick={back}>
          <ArrowUp className="tweet-back" />
          去写草稿
        </button>
      </h2>
      <Select label="推文写法" list={methods} value={plan.method} set={setMethod} />
      <details className="tweet-sample">
        <summary>看三段示例与写法来源</summary>
        <p>{method.focus}</p>
        {method.sample.map((line, i) => (
          <p key={i}>
            <b>{stages[i]}</b>　{line}
          </p>
        ))}
        <small>
          虚构示例，仅供试读。参考{' '}
          <a href="https://x.com/0xjackkk/status/2137566424596091218" target="_blank" rel="noreferrer">
            @0xjackkk 原图
          </a>{' '}
          第 {method.origin} 条，结合剧本写作指南的铺垫与兑现方法改编。
        </small>
      </details>
      <div className="row fields">
        <Select
          label="爽点类型"
          list={rewards}
          value={plan.reward}
          set={(reward) => apply({ ...plan, reward })}
        />
        <Select label="在哪段兑现" list={stages} value={plan.at} set={(at) => apply({ ...plan, at })} />
      </div>
      <div className="tweet-curve">
        <div className="row">
          <strong>情绪曲线</strong>
          <span className="spacer" />
          <small>张力 1 松 — 5 紧</small>
        </div>
        <div className="tweet-plot">
          <svg viewBox="0 0 300 88" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="tint-tweet" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".25" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M10 12H290 M10 44H290 M10 76H290"
              strokeDasharray="3 4"
              stroke="currentColor"
              strokeOpacity=".23"
              strokeWidth="1"
            />
            <polygon points={'50,88 ' + line + ' 250,88'} fill="url(#tint-tweet)" />
            <polyline
              points={line}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </svg>
          {points.map(([x, y], i) => (
            <span
              key={x}
              className={plan.at === stages[i] ? 'payoff' : ''}
              style={{ left: x / 3 + '%', top: y + 'px' }}
            >
              {plan.beats[i].tension}
            </span>
          ))}
        </div>
        <div className="tweet-tabs">
          {plan.beats.map((b, i) => (
            <button key={i} aria-pressed={index === i} onClick={() => focus(i)}>
              <b>
                {stages[i]}
                {plan.at === stages[i] && <Star aria-label="爽点" />}
              </b>
              <span>
                {b.mood} · {b.pace}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="row fields">
        <Select label="读者情绪" list={moods} value={beat.mood} set={(mood) => update({ mood })} />
        <label>
          张力 · {beat.tension}
          <input
            aria-label="张力"
            type="range"
            min="1"
            max="5"
            step="1"
            value={beat.tension}
            onChange={(e) => update({ tension: +e.target.value })}
          />
        </label>
      </div>
      <div className="row fields">
        <Select
          label={stages[index] + '钩子'}
          list={Object.keys(hooks[index])}
          value={beat.hook}
          set={(hook) => update({ hook })}
        />
        <Select label="行文节奏" list={tempos} value={beat.pace} set={(pace) => update({ pace })} />
      </div>
      <div className="tweet-hint">
        {hookTip(index, beat.hook)} {paceTip[beat.pace]}
      </div>
      {items.length > 0 && (
        <label className="tweet-source">
          对照灵感
          <select aria-label="对照灵感" value={reference?.id ?? ''} onChange={(e) => choose(e.target.value)}>
            <option value="">从本稿带入的灵感中选一条</option>
            {items.map((i) => (
              <option value={i.id} key={i.id}>
                {i.level} · {clip(i.text, 18)}
              </option>
            ))}
          </select>
          {reference && <span>{reference.text}</span>}
        </label>
      )}
      <label className="tweet-note">
        {stages[index]}构思 · {cue(plan, index)}
        <textarea
          aria-label={stages[index] + '构思'}
          value={beat.note}
          placeholder="记下这一段想写的事，不会填进正文"
          onChange={(e) => update({ note: e.target.value })}
        />
      </label>
      <small>构思随草稿保存。曲线表示你的安排。</small>
      {plan.beats.some((b) => b.note.trim()) && (
        <label className="inline">
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => allow(e.target.checked ? signature : '')}
          />
          已核对三段构思，附到下方设计任务
        </label>
      )}
      <AI
        title="Agent 打磨推文设计"
        task={planTask}
        items={visible}
        data={JSON.stringify(
          {
            推文设计: planBrief(plan, include),
            当前草稿: draft,
            素材: context(visible),
          },
          null,
          2,
        )}
      />
    </div>
  )
}

export function Readback({
  plan,
  text,
  locate,
}: {
  plan: Plan
  text: string
  locate: (p: { start: number; text: string }) => void
}) {
  return (
    <div className="tweet-read">
      <h3>
        <Sparkles /> 对照设计{' '}
        <small>
          {plan.reward} · {plan.at}兑现
        </small>
      </h3>
      <p className="tweet-focus">
        <b>{plan.method}</b>　{writing[plan.method].focus}
      </p>
      {readBeats(plan, text).map(({ passage, tip, count, reward }, i) => {
        const b = plan.beats[i]
        return (
          <div key={i}>
            <strong>
              {stages[i]} {reward && <Star aria-label="爽点" />}
            </strong>
            <small>
              {b.hook} · {b.mood} · 张力 {b.tension} · {b.pace}
            </small>
            {b.note && <p className="tweet-intent">构思　{b.note}</p>}
            {passage && (
              <button className="tweet-line" title="选中原文" onClick={() => locate(passage)}>
                <LocateFixed />
                <span>
                  {count > 1 && count + ' 句 · '}
                  {clip(passage.text, 64)}
                </span>
              </button>
            )}
            <p>{tip}</p>
          </div>
        )
      })}
    </div>
  )
}
