import { useState } from 'react'
import { GuideUpdates } from './guide-update'
import {
  allFeatures,
  deskFeatures,
  pageFeatures,
  isEntry,
  useVisible,
  writerFeature,
  type Feature,
} from './features'
import {
  Check,
  ArrowRight,
  Settings2,
  Mic,
  Plug,
  ArrowUpRight,
  PenLine,
  NotebookTabs,
  BookOpen,
  Clapperboard,
  BriefcaseBusiness,
  ClipboardCheck,
  ChartNoAxesCombined,
  SlidersHorizontal,
  Database,
  History,
} from 'lucide-react'
import { clip, material, starts, type State, type Flow } from './data'

export const hubPage = 7,
  briefPage = 6
export function area(f: Flow) {
  return f.start >= 6 ? f.start : 0
}
export const desks = ['X 推文', '小说', '剧本', '商单制作']
const entries = [
  [PenLine, 0, '四步写推文、推文设计，也可以直接写正文。'],
  [BookOpen, 6, '跟着人物的视角，从一个场景写起。'],
  [Clapperboard, 7, '分集、分镜、游戏剧本和自媒体提纲。'],
  [BriefcaseBusiness, -1, '导入 Brief，制作口播、分镜和文案。'],
] as const
const tools = [
  [NotebookTabs, '灵感库'],
  [ClipboardCheck, '发前体检'],
  [ChartNoAxesCombined, '节奏与复盘'],
  [SlidersHorizontal, '算法规则库'],
  [Database, '数据备份'],
] as const
const extras = [
  [Mic, '语音输入', '在写作时用 F8 或 F9 转写'],
  [Plug, '写作 Agent', '接入自己的模型，辅助写作与检查'],
] as const
const toolHints = ['整理素材与图片', '检查发帖内容', '跟踪发布表现', '查阅推荐规则', '导出与恢复草稿']
export function Setup({
  initial,
  finish,
  cancel,
}: {
  initial: Feature[] | null
  finish: (v: Feature[], quickTweet?: boolean) => void
  cancel: () => void
}) {
  const [picked, choose] = useState<Feature[]>(initial ?? [])
  const count = picked.filter(isEntry).length
  const all = allFeatures.length === picked.length
  function choice(id: Feature, Icon: typeof Mic, label: string, hint: string, k?: number) {
    const selected = picked.includes(id)
    return (
      <button
        key={id}
        type="button"
        role="checkbox"
        aria-label={label}
        aria-checked={selected}
        className={k !== undefined ? 'pick-card desk desk-' + k : 'pick-item'}
        onClick={() => choose(selected ? picked.filter((x) => x !== id) : [...picked, id])}
      >
        <span className="desk-icon">
          <Icon />
        </span>
        <span className="pick-copy">
          <strong>{label}</strong>
          <span className="desk-note">{hint}</span>
        </span>
        <span className="pick-mark">{selected && <Check />}</span>
      </button>
    )
  }
  return (
    <div className="setup">
      <div className="hub-intro">
        <div>
          <small>{initial ? '调整显示内容' : '首次设置'}</small>
          <h1>{initial ? '管理工作台' : '选出常用功能'}</h1>
          <p>只显示你选的模块。以后点「管理功能」就能增减。</p>
          {!initial && !picked.length && (
            <button className="primary quick-tweet" onClick={() => finish(['tweet'], true)}>
              只写推文，直接开始 <ArrowRight />
            </button>
          )}
        </div>
        <img src="./desk.svg" alt="" />
      </div>
      <div className="pick-title">
        <h2>创作工作台</h2>
        <button className="link" onClick={() => choose(all ? [] : [...allFeatures])}>
          {all ? '清空选择' : '全部选择'}
        </button>
      </div>
      <div role="group" aria-label="创作工作台" className="desk-grid">
        {entries.map(([Icon, , desc], i) => choice(deskFeatures[i], Icon, desks[i], desc, i))}
      </div>
      <h2>常用工具</h2>
      <div role="group" aria-label="常用工具" className="pick-tools">
        {tools.map(([Icon, name], i) => choice(pageFeatures[i + 1], Icon, name, toolHints[i]))}
      </div>
      <h2>写作辅助</h2>
      <div role="group" aria-label="写作辅助" className="pick-extras">
        {extras.map(([Icon, name, hint], i) => choice(i ? 'agent' : 'voice', Icon, name, hint))}
      </div>
      {initial && <GuideUpdates />}
      <div className="pick-footer">
        <div aria-live="polite">
          <strong>{count ? '已选 ' + picked.length + ' 项' : '至少选一个工作台或工具'}</strong>
          <small>仅在此浏览器记住选择。隐藏功能会保留原稿。</small>
        </div>
        <span className="spacer" />
        {initial && (
          <button className="link" onClick={cancel}>
            取消
          </button>
        )}
        <button className="primary" disabled={!count} onClick={() => finish(picked)}>
          {initial ? '保存设置' : '进入工作台'}
          <ArrowRight />
        </button>
      </div>
    </div>
  )
}
export function Hub({
  guide,
  manage,
  db,
  go,
  enter,
}: {
  guide: () => void
  manage: () => void
  db: State
  go: (page: number) => void
  enter: (kind: number, flow?: Flow) => void
}) {
  const visible = useVisible()
  const flows = (db.flow.phase === 'home' ? db.history : [db.flow, ...db.history]).filter((f) =>
    visible(writerFeature(f.start)),
  )
  const count = deskFeatures.filter(visible).length
  const utilityCount = pageFeatures.slice(1, 6).filter(visible).length
  return (
    <div className="hub">
      <div className="hub-intro">
        <div>
          <small>创作工作台</small>
          <h1>
            今天想做什么<span>？</span>
          </h1>
          <p>从灵感库的思维导图找素材，或从一段聊天开始写。</p>
          <button className="manage-features" onClick={manage}>
            <Settings2 />
            管理功能
          </button>
        </div>
        <img src="./desk.svg" alt="" />
      </div>
      {visible('tweet') && (
        <button className="guided-start" onClick={guide}>
          <span className="guide-emblem">
            <PenLine />
          </span>
          <span>
            <strong>四步写推文</strong>
            <small>选写法、聊话题、写正文、预览复制</small>
          </span>
          <ArrowRight />
        </button>
      )}
      {!!count && (
        <div className="desk-grid" data-count={count}>
          {entries.map(([Icon, n, desc], k) => {
            if (!visible(deskFeatures[k])) return null
            const recent = flows.find((f) => area(f) === n)
            const active =
              n === -1
                ? !!(
                    db.commerce?.current.raw ||
                    db.commerce?.current.fields.name ||
                    db.commerce?.current.pack
                  )
                : !!recent
            return (
              <button
                className={'desk desk-' + k}
                key={n}
                aria-label={desks[k]}
                onClick={() => (n === -1 ? go(briefPage) : enter(n, recent))}
              >
                <span className="desk-icon">
                  <Icon />
                </span>
                <ArrowUpRight className="desk-arrow" />
                <strong>{desks[k]}</strong>
                <span className="desk-note">{desc}</span>
                <span className="desk-action">
                  {active ? '继续上次进度' : n === -1 ? '导入 Brief' : '开始写作'}
                </span>
              </button>
            )
          })}
        </div>
      )}
      {!!utilityCount && (
        <div
          className="tool-row"
          style={{ gridTemplateColumns: 'repeat(' + utilityCount + ',minmax(0,1fr))' }}
        >
          {tools.map(
            ([Icon, name], i) =>
              visible(pageFeatures[i + 1]) && (
                <button key={name} onClick={() => go(i + 1)}>
                  <Icon />
                  {name}
                </button>
              ),
          )}
        </div>
      )}
      {flows.length > 0 && (
        <details className="desk-history">
          <summary>
            <History />
            写作记录 · {flows.length}
          </summary>
          {entries.slice(0, 3).map(([, n], i) => {
            const list = flows.filter((f) => area(f) === n)
            return (
              list.length > 0 && (
                <div key={n}>
                  <h3>
                    {desks[i]}
                    <button className="link" onClick={() => enter(n)}>
                      新开一篇
                    </button>
                  </h3>
                  {list.map((f, j) => (
                    <button key={j} onClick={() => enter(n, f)}>
                      {f.scriptMode || starts[f.start][0]} ·{' '}
                      {clip(f.draft || f.input || material(f, db.items)[0]?.text || f.topic || '刚开始', 42)}
                    </button>
                  ))}
                </div>
              )
            )
          })}
        </details>
      )}
    </div>
  )
}
