import { useState } from 'react'
import {
  ArrowRight,
  BriefcaseBusiness,
  ClipboardCheck,
  Flame,
  Layers,
  Mic,
  ScanText,
  Check,
} from 'lucide-react'
import desk from '../public/desk.svg'
import { palettes, standard, type Options, type Palette } from './model'

export const names = { morandi: '莫兰迪', song: '宋代美学' }
const extras = [
  ['checks', ClipboardCheck, '进阶发前检查', '检查开头、分段和外链'],
  ['commerce', BriefcaseBusiness, '商单', '商单制作入口，支持文案分发'],
  ['full', Layers, '完整工作台', '打开小说、剧本、灵感库等工具'],
] as const
const basics = [
  ['voice', Mic, '语音输入', '普通话转文字，按 F8 开始或停止'],
  ['corpus', ScanText, '文风提炼', '用自己的旧文或对标账号的推文分析写法'],
  ['hot', Flame, '今日热点', '从每天更新的公开资讯里找话题'],
] as const

export function OptionsPage({
  integrated,
  palette,
  setPalette,
  initial,
  save,
  cancel,
}: {
  integrated?: boolean
  palette: Palette
  setPalette: (p: Palette) => void
  initial?: Options
  save: (o: Options) => void
  cancel: () => void
}) {
  const [options, change] = useState(initial ?? standard)
  function row([key, Icon, label, hint]: (typeof extras)[number] | (typeof basics)[number]) {
    return (
      <button
        key={key}
        role="checkbox"
        aria-label={label}
        aria-checked={options[key]}
        className="option"
        onClick={() => change({ ...options, [key]: !options[key] })}
      >
        <Icon />
        <span>
          <strong>{label}</strong>
          <small>{hint}</small>
        </span>
        <span className="mark">{options[key] && <Check />}</span>
      </button>
    )
  }
  return (
    <main className="setup">
      <div className="hero">
        <div>
          <h1>{initial ? '功能设置' : '还想用哪些功能？'}</h1>
          <p>
            {initial ? '取消勾选只会隐藏功能，已有内容会保留。' : '选个写法，找话题，写完就能预览和复制。'}
          </p>
        </div>
        <img src={desk} alt="" />
      </div>
      {!initial && (
        <div className="palettes" role="group" aria-label="选择配色">
          {palettes.map((id) => (
            <button key={id} className={id} aria-pressed={palette === id} onClick={() => setPalette(id)}>
              <span className="swatch" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              {names[id]}
              {palette === id && <Check />}
            </button>
          ))}
        </div>
      )}
      <div className="row sectionHead">
        <h2>按需添加</h2>
        <small>可多选，随时能改</small>
      </div>
      <div className="panel options">{extras.filter(([id]) => !integrated || id !== 'full').map(row)}</div>
      <details className="basics" open={!!initial}>
        <summary>
          基础功能{' '}
          <small>
            {basics
              .filter(([k]) => options[k])
              .map(([, , label]) => label)
              .join(' · ') || '仅手动写作'}
          </small>
        </summary>
        <div className="panel options">{basics.map(row)}</div>
      </details>
      {initial && (
        <button className="text" onClick={() => change(standard)}>
          恢复默认功能
        </button>
      )}
      <div className="row actions">
        <button className="text" onClick={initial ? cancel : () => save(standard)}>
          {initial ? '取消' : '跳过，用默认设置'}
        </button>
        <button className="primary next" onClick={() => save(options)}>
          {initial ? '保存设置' : '开始写作'} <ArrowRight />
        </button>
      </div>
    </main>
  )
}
