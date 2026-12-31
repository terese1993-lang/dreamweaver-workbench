import { useState } from 'react'
import { context } from './agent'
import { AI, CopyButton, Select } from './common'
import { novelStart, type Flow, type Item } from './data'
import { appendShot, columns, exampleShot, nextShot, scriptModes, scriptTask, templates } from './screenplay'

export function directions(start: number) {
  if (start === novelStart || start === 4)
    return [
      ['从动作起笔', '他手上正忙着什么？', '接下来哪个动作让旁边的人注意到了他？'],
      ['从一句话起笔', '谁先开口？他想让对方干什么？', '对方听进去的是哪几个字？他怎么接的？'],
      ['从眼前的细节起笔', '他一进来，先留意到什么？', '这个细节让他想起了什么，或改了什么主意？'],
    ]
  if (start === 2)
    return [
      ['从例子起笔', '哪次经历让你有了这个看法？', '当时你看见了什么，才会这么判断？'],
      ['从疑问起笔', '别人最容易在哪一步跟你想得不一样？', '你会拿哪件事跟他解释？'],
      ['从反例起笔', '有没有一次，结果恰好相反？', '两次的条件有什么区别？'],
    ]
  return [
    ['从事情起笔', '要跟朋友讲这件事，你会先说哪一步？', '你这么做以后，事情往哪边走了？'],
    ['从原话起笔', '哪一句话你现在还记得？', '对方为什么在那时候说这句话？你当时怎么回的？'],
    ['从结果起笔', '最后的结果跟你原先想的一样吗？', '回头想想，哪一步对结果影响最大？'],
  ]
}

const extraFormats = {
  游戏剧本:
    '节点编号 · 地点与时间\n触发条件、已有道具与角色关系\n玩家此刻的目标\n画面、动作与对白\n选项 A → 即时反馈、状态变化、跳转节点\n选项 B → 即时反馈、状态变化、跳转节点\n汇合条件、失败路径与后续影响',
  自媒体提纲:
    '标题方向与目标读者\n开场画面或问题\n第一段 · 我的经历与证据\n第二段 · 变化与转折\n第三段 · 读者能试的做法和限制\n结尾与互动问题\n配图、镜头和待核实出处',
}
export function ScriptPicker({ f, patch }: { f: Flow; patch: (change: Partial<Flow>) => void }) {
  return (
    <div className="row fields">
      <Select
        label="剧本任务"
        list={scriptModes}
        value={f.scriptMode ?? scriptModes[0]}
        set={(scriptMode) => patch({ scriptMode })}
      />
      <small>剧本指南</small>
      <details className="extra-formats">
        <summary>游戏剧本与自媒体提纲</summary>
        <p>选一个模板追加到正文末尾，已有文字会保留。</p>
        {Object.entries(extraFormats).map(([name, body]) => (
          <button
            key={name}
            disabled={!!f.input.trim() && f.phase === 'ask'}
            onClick={() =>
              patch({ draft: [f.draft, name + '\n' + body].filter(Boolean).join('\n\n'), phase: 'draft' })
            }
          >
            加入{name}模板
          </button>
        ))}
        {f.input.trim() && f.phase === 'ask' && <p>先保存本题回答，再到正文加入模板。</p>}
      </details>
    </div>
  )
}

export function ScriptExample() {
  return (
    <details>
      <summary>看一镜示例 · 修车铺</summary>
      <small>分镜示例 · 第 1 集第 1 场</small>
      {columns.map((name, i) => (
        <div className="fragment" key={name}>
          <small>{name}</small>
          <div className="raw">{exampleShot[i]}</div>
        </div>
      ))}
    </details>
  )
}

function ShotForm({ f, patch }: { f: Flow; patch: (change: Partial<Flow>) => void }) {
  const cells = f.shot ?? columns.map((_, i) => (i === 0 ? nextShot(f.draft) : ''))
  const duplicate = f.draft
    .split('\n')
    .some((line) => line.startsWith('|') && line.split('|')[1].trim() === cells[0].trim())
  const hints = [
    '沿用原编号',
    '地点 · 内外 · 时间',
    '含画外或电话人物',
    '谁做了什么，结果怎样？',
    '景别、相对位置、关键细节',
    '机位、移动和停点',
    '说话人、原话、旁白或音效',
  ]
  return (
    <details>
      <summary>逐镜填写 · 七列分镜</summary>
      <p className="muted">一镜一行。请核对集场号，空栏用“—”表示。</p>
      <div className="row fields">
        {columns.map((label, i) => {
          const attrs = {
            value: cells[i],
            placeholder: hints[i],
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
              patch({ shot: cells.map((v, k) => (k === i ? e.target.value : v)) }),
          }
          return (
            <label key={label} style={i >= 3 ? { flexBasis: '100%' } : undefined}>
              {label}
              {i < 3 ? (
                <input {...attrs} />
              ) : (
                <textarea {...attrs} rows={2} style={{ minHeight: 0, margin: '6px 0 0', paddingBlock: 8 }} />
              )}
            </label>
          )
        })}
      </div>
      {duplicate && <p className="bad">草稿里已有这个镜号，请核对。</p>}
      <button
        disabled={
          duplicate || !cells[0].trim() || cells[0].includes('|') || !cells.slice(1).some((v) => v.trim())
        }
        onClick={() => patch({ draft: appendShot(f.draft, cells), shot: undefined })}
      >
        加入草稿，写下一镜
      </button>
    </details>
  )
}

export function ScriptTools({
  f,
  items,
  patch,
}: {
  f: Flow
  items: Item[]
  patch: (change: Partial<Flow>) => void
}) {
  const mode = f.scriptMode ?? scriptModes[0]
  const template = templates[mode]
  const [approved, setApproved] = useState('')
  const include = !!approved && approved === f.draft
  const selected = items.filter((i) => i.level === '可公开' && i.role === '素材')
  const task = scriptTask(mode)
  return (
    <>
      {(mode === '原稿拆镜' || mode === '分集＋分镜') && <ShotForm f={f} patch={patch} />}
      <details>
        <summary>查看{mode}模板</summary>
        <pre>{template}</pre>
        <button onClick={() => patch({ draft: f.draft + (f.draft ? '\n\n' : '') + template })}>
          追加到草稿末尾
        </button>
      </details>
      <details>
        <summary>剧本指南 · 写法与核对</summary>
        {task.split('\n').map((line) => (
          <p key={line}>{line}</p>
        ))}
        <CopyButton title="只复制剧本指引" text={task} />
      </details>
      <p className="muted space">
        提示词带入 {selected.length}{' '}
        条可公开素材。仅自留、需匿名和受众回答不带入。请检查底稿、范围和锁句是否齐全。
      </p>
      {f.draft.trim() && (
        <label className="inline">
          <input
            type="checkbox"
            checked={include}
            onChange={(e) => setApproved(e.target.checked ? f.draft : '')}
          />
          我已核对，允许把当前草稿全文加入提示词
        </label>
      )}
      <AI
        title="剧本拆镜与六维审稿"
        items={selected}
        task={
          scriptTask(mode === '原稿拆镜' || mode === '分集＋分镜' ? '原稿拆镜' : '只审稿') +
          '\n当前作者任务「' +
          mode +
          '」。只给拆镜或审读建议，核对集场、动作方向、道具、时间、知情先后及锁句的连续性。按六维给证据，局部片段不评全剧。'
        }
        data={
          selected.length || include
            ? JSON.stringify({ 素材: context(selected), 当前草稿: include ? f.draft : undefined }, null, 2)
            : ''
        }
        emptyHint="还没有可带入的内容。可以只复制上面的剧本指引，或核对草稿后勾选加入。"
      />
    </>
  )
}
