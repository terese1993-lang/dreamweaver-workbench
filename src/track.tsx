import { VoiceText } from './voice'
import { useState, useEffect, useLayoutEffect } from 'react'
import { BookMarked, ChevronDown, RefreshCw, Clock3, Plus, BookOpenText } from 'lucide-react'
import { describeChange, ruleLabel, summarizeRules } from './rule-summary'
import './rule-summary.css'
import { AI, type Props, Select, CopyButton } from './common'
import { Picture } from './review'
import { validDate, day, time, formats, id, type Post, parseRules } from './data'
function nextDay(date: string, n = 1) {
  const d = new Date(date + 'T12:00')
  d.setDate(d.getDate() + n)
  return day(d)
}
function freshPost(): Post {
  return {
    id: id(),
    date: day(),
    time: time(),
    title: '',
    format: formats[0],
    focus: false,
    intro: '直接说事',
    views: null,
    quotes: null,
    saves: null,
    hash: '',
    follow: [],
  }
}
const intros = ['直接说事', '个人经历', '提问', '场景或对话', '结果在前', '其他']
function number(t: string) {
  if (!t.trim()) return null
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(+t || 0)))
}
export function Rhythm({ guard, db, save, say }: Props) {
  const [now, tick] = useState(Date.now()),
    [p, set] = useState<Post>(() => {
      try {
        return JSON.parse(sessionStorage.getItem('dwp.post.edit') ?? 'null') ?? freshPost()
      } catch {
        return freshPost()
      }
    }),
    [n, count] = useState(1)
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])
  const posts = db.posts,
    stamp = (p: Post) => +new Date(p.date + 'T' + p.time)
  const last = posts.filter((i) => i.focus && stamp(i) <= now).sort((a, b) => stamp(b) - stamp(a))[0]
  const gap = last ? (now - stamp(last)) / 60000 : Infinity
  const level = gap < 60 ? '红灯' : gap <= 180 ? '黄灯' : '绿灯'
  const update = (o: Partial<Post>) => set({ ...p, ...o })
  function patch(a: Post, o: Partial<Post>) {
    save({ posts: posts.map((i) => (i === a ? { ...a, ...o } : i)) }, true)
  }
  useLayoutEffect(() => {
    if (p.title || p.hash) {
      guard.current = {
        busy: false,
        save: async () => !!record(),
        discard: () => {
          try {
            sessionStorage.removeItem('dwp.post.edit')
          } catch {}
        },
      }
      try {
        sessionStorage.setItem('dwp.post.edit', JSON.stringify(p))
      } catch {}
    } else
      try {
        sessionStorage.removeItem('dwp.post.edit')
      } catch {}
    return () => {
      guard.current = null
    }
  })
  function record() {
    if (!p.title.trim() || !validDate(p.date) || !p.time || stamp(p) > Date.now()) {
      say('请填写主题和已发布的时间')
      return
    }
    const follow =
      p.format === 'X 长文'
        ? [
            '昨天写了篇《' + p.title + '》。有个细节我想单独拿出来聊聊。',
            '《' + p.title + '》里有一步，我想换个例子再说说。',
          ]
            .slice(0, n)
            .map((text) => ({ text, done: false }))
        : []
    if (!save({ posts: [{ ...p, follow }, ...posts] })) return
    try {
      sessionStorage.removeItem('dwp.post.edit')
    } catch {}
    set(freshPost())
    tick(Date.now())
    say('已记录，不会自动发帖')
    return true
  }
  const due = posts
    .flatMap((a) => a.follow.map((r, k) => ({ r, a, k })))
    .filter(({ r, a }) => !r.done && nextDay(a.date) <= day())
  return (
    <>
      <h1>节奏与复盘</h1>
      <div className="columns">
        <div>
          <section className="mint">
            <h2>
              <Clock3 /> 今日主帖 {posts.filter((i) => i.date === day()).length} 条{' '}
              <em className={'light ' + level}>{level}</em>
            </h2>
            {last ? (
              <p>
                上一条重点帖「{last.title}」发在 {last.date} {last.time}，已过 {Math.floor(gap / 60)} 小时{' '}
                {Math.floor(gap % 60)} 分钟。
              </p>
            ) : (
              <p>还没有重点帖记录。</p>
            )}
            <small>
              个人节奏建议 · 重点帖间隔不足 1 小时红灯，1–3 小时黄灯，超过 3 小时绿灯。日常发几条由你决定。
            </small>
          </section>
          {due.length > 0 && (
            <section className="risk">
              <h3>有 {due.length} 条长文短帖到期</h3>
              {due.map(({ a, k }) => (
                <a key={a.id + k} href={'#p' + a.id}>
                  《{a.title}》第 {k + 1} 条　
                </a>
              ))}
            </section>
          )}
          <section>
            <h2>记一条已发主帖</h2>
            <label>
              标题或主题
              <input
                placeholder="这条主要讲了什么？"
                value={p.title}
                onChange={(e) => update({ title: e.target.value })}
              />
            </label>
            <div className="row fields">
              <label>
                发布日期
                <input
                  type="date"
                  max={day()}
                  value={p.date}
                  onChange={(e) => update({ date: e.target.value })}
                />
              </label>
              <label>
                本地时间
                <input type="time" value={p.time} onChange={(e) => update({ time: e.target.value })} />
              </label>
            </div>
            <div className="row fields">
              <Select
                label="帖型"
                list={formats}
                value={p.format}
                set={(format) => update({ format, focus: format === 'X 长文' })}
              />
              <Select label="开头类型" list={intros} value={p.intro} set={(intro) => update({ intro })} />
            </div>
            <label className="inline">
              <input
                type="checkbox"
                checked={p.focus}
                onChange={(e) => update({ focus: e.target.checked })}
              />
              重点帖 · 实操成品或观点长文
            </label>
            {p.format === 'X 长文' && (
              <Select
                label="隔天短帖提醒"
                list={['1 条', '2 条']}
                value={n + ' 条'}
                set={(v) => count(+v[0])}
              />
            )}
            <Picture key={p.id} hash={p.hash} set={(hash) => update({ hash })} />
            <button className="primary space" onClick={record}>
              <Plus />
              记录主帖
            </button>
          </section>
          <h2>发布记录</h2>
          {[...posts]
            .sort((a, b) => stamp(b) - stamp(a))
            .map((a) => (
              <section key={a.id} id={'p' + a.id}>
                <small>
                  {a.date} {a.time}　{a.format} · {a.intro} {a.focus ? ' · 重点帖' : ''}
                </small>
                <h3>{a.title}</h3>
                <div className="row fields">
                  {(['views', 'quotes', 'saves'] as const).map((k, j) => (
                    <label key={k}>
                      {['曝光', '引用', '收藏'][j]}
                      <input
                        type="number"
                        min="0"
                        value={a[k] ?? ''}
                        placeholder={a.uncertain?.includes(k) ? '旧值 0 待核实' : '未填写'}
                        onChange={(e) =>
                          patch(a, {
                            [k]: number(e.target.value),
                            uncertain: a.uncertain?.filter((v) => v !== k),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
                {a.follow.map((r, j) => (
                  <div key={j} className="fragment">
                    <label className="inline">
                      <input
                        type="checkbox"
                        checked={r.done}
                        onChange={(e) =>
                          patch(a, {
                            follow: a.follow.map((v) => (v === r ? { ...r, done: e.target.checked } : v)),
                          })
                        }
                      />
                      {r.done ? '已完成' : nextDay(a.date) + ' 提醒'} · 短帖 {j + 1}
                    </label>
                    <VoiceText
                      aria-label="引流短帖"
                      value={r.text}
                      onText={(text) =>
                        patch(a, {
                          follow: a.follow.map((v) => (v === r ? { ...r, text: text } : v)),
                        })
                      }
                    />
                    <CopyButton text={r.text} />
                  </div>
                ))}
              </section>
            ))}
        </div>
        <div>
          <section>
            <h3>近 90 天蓝 V 首页曝光</h3>
            <div className="metric-big">
              {db.reach?.toLocaleString() ?? (db.uncertainReach ? '旧值 0 待核实' : '未填写')}{' '}
              <span>/ 500,000</span>
            </div>
            <progress value={db.reach ?? 0} max={500000} />
            <label>
              按后台手动更新
              <input
                type="number"
                min="0"
                placeholder="输入近 90 天总量"
                value={db.reach ?? ''}
                onChange={(e) =>
                  save({ uncertainReach: false, reach: number(e.target.value), asOf: day() }, true)
                }
              />
            </label>
            <small>
              {nextDay(db.asOf, -89)} 至 {db.asOf} · 手动目标，单帖总曝光不计入。
              <a
                target="_blank"
                rel="noreferrer"
                href="https://help.x.com/en/using-x/original-content-rewards"
              >
                查看平台说明
              </a>
            </small>
          </section>
          <section>
            <h3>数据分析</h3>
            <small>仅带发布记录、复盘指标与进度，不含引流短帖原文和图片。</small>
            <AI
              analysis
              title="用 Grok 做数据分析"
              task="分析发帖时间、帖型、开头与曝光、收藏、引用的关系。分开看后台近 90 天总量与单帖样本，不要相加。列出进度、样本局限以及下一次可验证的尝试。不推断因果或承诺收益。null 是未填写或旧值待核实，忽略这些样本，0 为明确填写。"
              data={JSON.stringify(
                {
                  近90天: {
                    自: nextDay(db.asOf, -89),
                    至: db.asOf,
                    后台曝光: db.reach,
                    个人目标: 500000,
                    还差: db.reach === null ? null : Math.max(0, 500000 - db.reach),
                  },
                  发帖记录: posts.map(
                    ({ date, time, title, format, intro, focus, views, saves, quotes, follow }) => ({
                      date,
                      time,
                      title,
                      format,
                      intro,
                      focus,
                      views,
                      saves,
                      quotes,
                      跟进数: follow.length,
                      已完成: follow.filter((f) => f.done).length,
                    }),
                  ),
                },
                null,
                2,
              )}
            />
          </section>
          <section>
            <h3>开头类型对比</h3>
            <small>
              个人实测 · 各项均为单帖平均数，括号内为有效样本数 / 总数。空白和待核实的旧零值不计入。
            </small>
            {intros.map((t) => {
              const a = posts.filter((i) => i.intro === t)
              if (!a.length) return null
              const avg = (k: 'views' | 'quotes' | 'saves') => {
                const filled = a.flatMap((i) => (i[k] === null ? [] : [i[k]]))
                return (
                  (filled.length
                    ? +(filled.reduce((s, n) => s + n, 0) / filled.length).toFixed(1)
                    : '未填写') +
                  '（' +
                  filled.length +
                  '/' +
                  a.length +
                  '）'
                )
              }
              return (
                <div className="fragment" key={t}>
                  <b>
                    {t} · {a.length} 条
                  </b>
                  <p>
                    曝光 {avg('views')}　引用 {avg('quotes')}　收藏 {avg('saves')}
                  </p>
                </div>
              )
            })}
            {!posts.length && <p>记录主帖并填入数据后就能对照。</p>}
          </section>
        </div>
      </div>
    </>
  )
}
const root = 'https://raw.githubusercontent.com/xai-org/x-algorithm/'
const repo = root + 'main/'
function shortSource(source: string) {
  const parts = source.match(/^GitHub · ([a-f0-9]{40}) · (.+)$/)
  return parts
    ? 'GitHub · ' + parts[1].slice(0, 10) + ' · ' + new Date(parts[2]).toLocaleString('zh-CN')
    : source
}
const commitURL = 'https://api.github.com/repos/xai-org/x-algorithm/commits/main'
function RuleSummary({
  weights,
  previous,
}: {
  weights: Record<string, number>
  previous?: Record<string, number>
}) {
  const [open, setOpen] = useState(false)
  const cards = summarizeRules(weights)
  const changed = previous
    ? [...new Set([...Object.keys(previous), ...Object.keys(weights)])].filter(
        (k) => previous[k] !== weights[k],
      )
    : []
  return (
    <>
      <div className="row rule-heading">
        <h1>算法规则库</h1>
        <button
          className="primary"
          aria-expanded={open}
          aria-controls="plain-rules"
          onClick={() => setOpen(!open)}
        >
          <BookOpenText />
          {open ? '收起大白话总结' : '看大白话总结'}
          <ChevronDown className="rule-chevron" />
        </button>
      </div>
      <section id="plain-rules" hidden={!open} aria-label="大白话总结">
        {previous && (
          <div className="applied-diff">
            <b>最近一次变化 · {changed.length} 项</b>
            <ul>
              {changed.map((k) => (
                <li key={k}>{describeChange(k, previous[k], weights[k])}</li>
              ))}
            </ul>
            <small>
              其余 {Object.keys(weights).filter((k) => previous[k] === weights[k]).length}{' '}
              项数值未变。发布节奏和个人复盘不参与这次更新。
            </small>
          </div>
        )}
        <h2>平时发帖，记住这几条</h2>
        <div className="rule-tips">
          {cards.map(({ title, example, reason }, index) => (
            <div key={title}>
              <h3>
                <span>0{index + 1}</span>
                {title}
              </h3>
              <p>{example}</p>
              <small>{reason}</small>
            </div>
          ))}
        </div>
        {!cards.length && <p>当前版本没有足够的依据给出这几条建议，可以直接看下方的中文对照。</p>}
        <small>根据当前版本整理。例子是写作建议，不能用来预测曝光量。</small>
      </section>
    </>
  )
}

function RuleChanges({
  diff,
  current,
  next,
}: {
  diff: string[]
  current: Record<string, number>
  next: Record<string, number>
}) {
  const [all, showAll] = useState(false)
  return (
    <div className="rule-changes">
      <h3>这次更新了什么？</h3>
      <ul>
        {diff.slice(0, all ? diff.length : 3).map((k) => (
          <li key={k}>{describeChange(k, current[k], next[k])}</li>
        ))}
      </ul>
      {diff.length > 3 && (
        <button aria-expanded={all} onClick={() => showAll(!all)}>
          {all ? '只看前三项' : '再看 ' + (diff.length - 3) + ' 项变化'}
        </button>
      )}
      <small>这份预览还没应用。确认后，当前版本和大白话总结会一起更新。</small>
    </div>
  )
}

export function Rules({ db, save, say }: Props) {
  const [next, preview] = useState<Record<string, number> | null>(null),
    [state, status] = useState(''),
    [busy, wait] = useState(false)
  const [sha, version] = useState('')
  const dailyKey = 'dreamweaver.rules.daily'
  const [daily, enable] = useState(() => {
    try {
      return localStorage.getItem(dailyKey) === 'on'
    } catch {
      return false
    }
  })
  const [last, checked] = useState(() => {
    try {
      return localStorage.getItem(dailyKey + '.last') || ''
    } catch {
      return ''
    }
  })
  useEffect(() => {
    if (!daily) return
    function refresh() {
      if (!document.hidden && !busy && !next && !state && last !== day()) void check()
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [daily, busy, next, state, last])
  const [technical, showFields] = useState(false)
  const sourceSHA = db.source.match(/^GitHub · ([a-f0-9]{40}) ·/)?.[1]
  const sourceRoot = sourceSHA ? root + sourceSHA + '/' : repo
  const previous = db.ruleHistory?.[0]
  const lastChanges = previous
    ? [...new Set([...Object.keys(previous.weights), ...Object.keys(db.weights)])].filter(
        (k) => previous.weights[k] !== db.weights[k],
      )
    : []
  function apply(weights: Record<string, number>, source: string) {
    const ruleHistory = [{ weights: db.weights, source: db.source }, ...(db.ruleHistory ?? [])].slice(0, 10)
    if (!save({ weights, source, ruleHistory })) return
    preview(null)
    status('已更新')
    say('已应用差异')
  }
  const keys = [...new Set([...Object.keys(db.weights), ...Object.keys(next || {})])]
  const diff = keys.filter((k) => next && db.weights[k] !== next[k])
  async function check() {
    wait(true)
    preview(null)
    status('正在读取两个公开源文件…')
    try {
      const commit = await fetch(commitURL, {
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(15000),
      })
      if (!commit.ok) throw Error('GitHub 返回 ' + commit.status + '，未能核对版本，现有版本不变。')
      const { sha } = await commit.json()
      if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha))
        throw Error('无法确定来源版本，保留现有版本。')
      version(sha)
      const [w, p] = await Promise.all(
        ['xai-value-model/weights.rs', 'home-mixer/params/param.rs'].map(async (path) => {
          const r = await fetch(root + sha + '/' + path, {
            cache: 'no-store',
            credentials: 'omit',
            signal: AbortSignal.timeout(15000),
          })
          if (!r.ok) throw Error('GitHub 返回 ' + r.status + '，现有版本不变。')
          return r.text()
        }),
      )
      const parsed = parseRules(w, p)
      preview(parsed)
      if (Object.keys({ ...db.weights, ...parsed }).every((k) => db.weights[k] === parsed[k])) {
        checked(day())
        try {
          localStorage.setItem(dailyKey + '.last', day())
        } catch {}
      } else {
        checked('')
        try {
          localStorage.removeItem(dailyKey + '.last')
        } catch {}
      }
      status('已核对字段 · ' + sha.slice(0, 12))
    } catch (e) {
      status(
        e instanceof TypeError || e instanceof DOMException
          ? '网络不可用或请求超时，继续使用当前版本。'
          : (e as Error).message,
      )
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <RuleSummary weights={db.weights} previous={previous?.weights} />
      <div className="columns">
        <section className="rule-source">
          <h2>
            <BookMarked /> 平台公开机制
          </h2>
          <p title={db.source}>当前版本 · {shortSource(db.source)}</p>
          {db.source.match(/[a-f0-9]{40}/) && (
            <details>
              <summary>查看完整来源版本</summary>
              <p>{db.source}</p>
            </details>
          )}
          <p>
            检查更新时，织梦者会对照两份公开文件，从{' '}
            <a href={sourceRoot + 'xai-value-model/weights.rs'} target="_blank" rel="noreferrer">
              weights.rs
            </a>{' '}
            看有哪些项目，从{' '}
            <a href={sourceRoot + 'home-mixer/params/param.rs'} target="_blank" rel="noreferrer">
              param.rs
            </a>{' '}
            查每项的默认值。
          </p>
          <button disabled={busy} onClick={check}>
            <RefreshCw />从 GitHub 检查更新
          </button>
          <label className="inline">
            <input
              type="checkbox"
              checked={daily}
              onChange={(e) => {
                const value = e.target.checked
                enable(value)
                try {
                  localStorage.setItem(dailyKey, value ? 'on' : 'off')
                } catch {
                  say('偏好仅在本页生效')
                }
              }}
            />
            每天首次打开规则库时检查 GitHub 公开代码
          </label>
          <small>
            只读取公开文件，差异需手动确认。{last === day() ? '今天已核对一致。' : ''}
            平台实际线上参数可能不同。
          </small>
          <p role="status">
            {state}
            {next ? ' · ' + diff.length + ' 项差异' : ''}
            {next && !diff.length && '，这次和你手里的版本一样。'}
          </p>
          {next && diff.length > 0 && <RuleChanges diff={diff} current={db.weights} next={next} />}
          {next && diff.length > 0 && (
            <div className="row">
              <button
                onClick={() => {
                  apply(next, 'GitHub · ' + sha + ' · ' + new Date().toISOString())
                }}
              >
                确认应用更新
              </button>
              <button
                onClick={() => {
                  preview(null)
                  status('已保留原版本')
                }}
              >
                暂不应用
              </button>
            </div>
          )}
          {previous && !next && (
            <details className="rule-changes">
              <summary>回看上次差异 · {lastChanges.length} 项</summary>
              <p>
                从 {shortSource(previous.source)} 到 {shortSource(db.source)}
              </p>
              {lastChanges.map((k) => (
                <p key={k}>
                  {describeChange(k, previous.weights[k], db.weights[k])} {previous.weights[k] ?? '无'} →{' '}
                  {db.weights[k] ?? '无'}
                </p>
              ))}
              {db.ruleHistory?.map((r, i) => (
                <button
                  key={i}
                  onClick={() => {
                    if (confirm('恢复该版规则？当前版本将留在历史中。')) apply(r.weights, r.source)
                  }}
                >
                  恢复版本 · {shortSource(r.source)}
                </button>
              ))}
            </details>
          )}
          <section className="mint">
            <h3>表里的数字怎么看？</h3>
            正数表示对推荐有利，负数可能不利，0
            表示默认不计入。数值不能换算成曝光次数，实际使用的参数也可能不同。
          </section>
          <button aria-expanded={technical} onClick={() => showFields(!technical)}>
            {technical ? '收起技术字段' : '展开技术字段'}
          </button>
          <table>
            <thead>
              <tr>
                <th>看的是哪一项</th>
                <th>当前值</th>
                {next && <th>最新值</th>}
              </tr>
            </thead>
            <tbody>
              {keys
                .sort((a, b) => Number(diff.includes(b)) - Number(diff.includes(a)))
                .map((k) => (
                  <tr className={diff.includes(k) ? 'changed' : ''} key={k}>
                    <td>
                      {ruleLabel(k) ?? '含义待核实'}
                      <code hidden={!technical}>{k}</code>
                    </td>
                    <td>{db.weights[k] ?? '新增'}</td>
                    {next && <td>{next[k] ?? '缺失'}</td>}
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
        <div>
          <section>
            <h3>个人实测</h3>节奏页的曝光、引用和收藏由你填写。比较时尽量选主题和发布时间接近的帖子。
          </section>
          <section>
            <h3>哪些只是写作建议？</h3>
            链接放哪儿、两条重点帖隔多久发、怎么邀请读者留言、有没有重复用图、文字像不像套话，这些都留给你自己判断。工作台不会按这些给帖子扣分。
          </section>
        </div>
      </div>
    </>
  )
}
