import { Readback } from './tweet-tools'
import { planBrief, planTask } from './tweet-plan'
import { VoiceText } from './voice'
import { rewrites } from './openings'
import { useLayoutEffect, useRef, useState } from 'react'
import { ClipboardCheck, Check as Tick, ImagePlus, ChevronDown, LocateFixed, Lightbulb } from 'lucide-react'
import { type State, aims, formats, clip } from './data'
import { examine, levels, stages, purpose } from './diagnosis'
import { type Props, AI, Select, CopyButton } from './common'
export function Picture({ hash, set }: { hash: string; set: (v: string) => void }) {
  const [error, fail] = useState(false)
  return (
    <div className="row">
      <label className="btn">
        <ImagePlus />
        {hash ? '已记录图片指纹' : '选择配图'}
        <input
          type="file"
          hidden
          accept="image/*"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              set(
                Array.from(
                  new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())),
                  (n) => n.toString(16).padStart(2, '0'),
                ).join(''),
              )
              fail(false)
            } catch {
              fail(true)
            }
          }}
        />
      </label>
      {hash && <button onClick={() => set('')}>移除</button>}
      <small>{error ? '读取失败，请重新选择' : '只查是否用过这张图，不存图'}</small>
    </div>
  )
}
type Report = NonNullable<ReturnType<typeof examine>>

export function Check({ db, save, say }: Props) {
  const [hash, set] = useState(''),
    [report, show] = useState<Report | null>(null),
    [open, expand] = useState<number | null>(null),
    [kept, keep] = useState<number[]>([])
  const { review, format, aim } = db
  const editor = useRef<HTMLTextAreaElement>(null)
  const results = useRef<HTMLElement>(null)
  const anchor = useRef<{ button: HTMLElement; y: number } | null>(null)
  function toggleAdvice(index: number, button: HTMLElement) {
    anchor.current = { button, y: button.getBoundingClientRect().top }
    expand((current) => (current === index ? null : index))
  }
  useLayoutEffect(() => {
    const previous = anchor.current
    anchor.current = null
    if (!previous || !previous.button.isConnected) return
    const delta = previous.button.getBoundingClientRect().top - previous.y
    if (Math.abs(delta) > 0.5) window.scrollBy({ top: delta, behavior: 'instant' })
  }, [open])
  function reset(change?: Partial<State>) {
    if (change)
      save(
        change.review !== undefined && change.review !== review
          ? { ...change, reviewPlan: undefined }
          : change,
        true,
      )
    show(null)
    expand(null)
    keep([])
  }
  function check() {
    show(examine(db, !!hash && db.posts.some((p) => p.hash === hash)))
    expand(null)
    keep([])
    requestAnimationFrame(() => {
      const panel = results.current
      if (panel && panel.getBoundingClientRect().bottom > window.innerHeight)
        panel.scrollIntoView({ block: 'start' })
    })
  }
  function locate({ start, text }: Report['parts'][number]) {
    const area = editor.current
    if (!area) return
    area.focus({ preventScroll: true })
    area.setSelectionRange(start, start + text.length)
    area.scrollIntoView({ block: 'nearest' })
  }
  function swap(line: string) {
    if (!report) return
    const [first, ...rest] = report.parts
    const moved = rest.find((p) => p.text === line || p.text + '。' === line)
    const tail = moved ? review.slice(0, moved.start) + review.slice(moved.start + moved.text.length) : review
    reset({ review: review.slice(0, first.start) + line + tail.slice(first.start + first.text.length) })
  }
  return (
    <>
      <h1>发之前，顺着读一遍</h1>
      <div className="columns review-workspace">
        <section className="review-draft">
          <div className="row fields">
            <Select label="帖型" value={format} list={formats} set={(format) => reset({ format })} />
            <label>
              这次想做什么
              <select
                aria-label="这次想做什么"
                value={aim}
                onChange={(e) => reset({ aim: e.target.value as State['aim'] })}
              >
                {aims.map((a) => (
                  <option key={a} value={a}>
                    {purpose[a]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <VoiceText
            ref={editor}
            className="draft"
            aria-label="体检原文"
            placeholder="把写好的内容贴在这里，或用下方的语音输入。"
            value={review}
            onText={(text) => reset({ review: text })}
          />
          <Picture
            hash={hash}
            set={(v) => {
              set(v)
              reset()
            }}
          />
          <div className="row space">
            <button className="primary" disabled={!review.trim()} onClick={check}>
              <ClipboardCheck />
              {report ? '重新体检' : '开始体检'}
            </button>
            <CopyButton text={review} title="复制原文" />
          </div>
          {db.reviewPlan ? (
            <>
              <Readback plan={db.reviewPlan} text={review} locate={locate} />
              <small>改动体检原文后会解除对照，写作区的草稿和构思仍会保留。</small>
            </>
          ) : (
            db.flow.plan &&
            !db.flow.planPaused &&
            review.trim() && (
              <button className="link space" onClick={() => save({ reviewPlan: db.flow.plan })}>
                对照当前草稿的推文设计
              </button>
            )
          )}
        </section>
        <section className="diagnosis" ref={results} aria-label="分段体检">
          <h2>
            分段体检{' '}
            <small role="status">{report ? '已检查全文' : review.trim() ? '待检查' : '等你放入原文'}</small>
          </h2>
          <ol className="review-flow" key={report ? 'report' : 'guide'}>
            {stages.map((name, i) => {
              const step = report?.steps[i]
              const issue = step?.issues[0]
              const active = open === i
              const retained = kept.includes(i)
              const available = step && (step.first || issue)
              return (
                <li key={name} className={active ? 'expanded' : ''}>
                  <span className="stage-number" aria-hidden="true">
                    {retained ? <Tick /> : i + 1}
                  </span>
                  <div className="stage-content">
                    <h3>
                      {name}
                      {issue && (
                        <span className={'severity level-' + issue.level}>{levels[issue.level]}</span>
                      )}
                    </h3>
                    <p className="stage-summary">
                      {!step ? (
                        ['第一句能读懂吗？', '事情的经过讲清了吗？', '最后一句收得住吗？'][i]
                      ) : issue ? (
                        <>
                          {issue.title}
                          {step.issues.length > 1 && <span> · 共 {step.issues.length} 项</span>}
                        </>
                      ) : step.first ? (
                        '没发现明显问题'
                      ) : i === 1 ? (
                        '没有单独的中段，可跳过'
                      ) : (
                        '这一句也是结尾'
                      )}
                    </p>
                    {available && (
                      <div className="row stage-actions">
                        <button
                          aria-expanded={active}
                          aria-controls={'advice-' + i}
                          onClick={(e) => toggleAdvice(i, e.currentTarget)}
                        >
                          {active ? '收起建议' : '优化建议'} <ChevronDown />
                        </button>
                        <button
                          className="link"
                          aria-pressed={retained}
                          onClick={() => keep(retained ? kept.filter((x) => x !== i) : [...kept, i])}
                        >
                          {retained ? '已保留原文' : '保留原文'}
                        </button>
                      </div>
                    )}
                    <div className="advice-panel" id={'advice-' + i}>
                      {active && step && report && (
                        <div className="stage-detail">
                          {step.issues.map((item, k) => (
                            <div className="stage-note" key={item.title}>
                              {k > 0 && (
                                <b>
                                  <span className={'severity level-' + item.level}>{levels[item.level]}</span>{' '}
                                  {item.title}
                                </b>
                              )}
                              {item.locations.map((place) => (
                                <button
                                  key={place.start}
                                  className="passage"
                                  title="在原文中选中这句话"
                                  onClick={() => locate(place)}
                                >
                                  <LocateFixed />
                                  {clip(place.text, 72)}
                                </button>
                              ))}
                              <p>{item.reason}</p>
                              <div className="review-tip">
                                <Lightbulb />
                                {item.action}
                              </div>
                            </div>
                          ))}
                          {!issue && (
                            <div className="review-tip">
                              <Lightbulb />
                              {step.hint}
                            </div>
                          )}
                          {i === 0 && (
                            <>
                              <details>
                                <summary>看看其他开头示例</summary>
                                <small>点选才替换首句。选用后文的原句时，会把它移到开头。</small>
                                {rewrites(report.parts.map((p) => p.text)).map(([label, line]) => (
                                  <button className="choice" key={label} onClick={() => swap(line)}>
                                    <small>{label}</small>
                                    {line}
                                  </button>
                                ))}
                              </details>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
          {report && (
            <AI
              title="Agent 分段深度诊断"
              task={
                '沿用本机的开头、中段、结尾划分。按这三个标题分别给建议卡，引用原句，结合目标检查语义、因果和读者理解。没有独立段落时说明，不强求补写。已保留的段落只提示风险。' +
                (db.reviewPlan ? planTask : '')
              }
              data={JSON.stringify(
                {
                  帖型: format,
                  目的: purpose[aim],
                  原文: review,
                  推文设计: db.reviewPlan ? planBrief(db.reviewPlan) : undefined,
                  分段: report.steps.map((step, i) => ({
                    段落: stages[i],
                    起点: step.first?.start,
                    本机提醒: step.issues.map((x) => x.title),
                    已保留: kept.includes(i),
                  })),
                },
                null,
                2,
              )}
            />
          )}
          <small className="review-foot">
            {report
              ? '本机检查仅供参考，事实和授权还需自行核实。'
              : '点「开始体检」查看结果，原文不会自动改动。'}
          </small>
        </section>
      </div>
    </>
  )
}
