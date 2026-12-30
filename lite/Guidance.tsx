import { useState, useRef, useEffect } from 'react'
import { ArrowRight, Lightbulb, RefreshCw, X } from 'lucide-react'
import type { Conversation, Topic, State } from './model'
import { Dictation } from './Dictation'

const starters = [
  ['今天有没有发生什么有趣的小事？', '当时谁也在场？你还记得谁说了什么，或者做了什么吗？'],
  ['今天心情怎么样？', '从什么时候开始有这种感觉的？当时你在做什么？'],
  ['今天有没有什么让你多看了一眼？路边的一朵小花也算。', '你先注意到的是颜色、形状，还是它出现的地方？'],
  ['你那儿今天天气怎么样？', '这天气让你临时改了什么打算吗？'],
  ['今天碰到谁，或者遇到什么特别的事了吗？', '现在回想起来，你最记得哪个动作，或是哪一句话？'],
]

function followUp({ answer, question }: Conversation) {
  if (/^(没(有|啥|什么)?|想不(起|到).*|不知道.*|一般|还好)[啊吧。！…]*$/.test(answer.trim()))
    return '看看手边，离你最近的东西是什么？上一次用它是做什么？'
  if (/花|草|树叶/.test(answer)) return '它长在哪儿？你是怎么注意到它的？'
  if (/雨|雪|刮风|天晴/.test(answer)) return '你当时在屋里还是外面？天气变化时，你做的第一件事是什么？'
  if (/累|烦|难过|不开心/.test(answer))
    return '今天最费劲的是哪一刻？不想细说的话，聊聊后来怎么歇了一会儿也行。'
  if (/笑|高兴|开心/.test(answer)) return '要是讲给朋友听，你最想让他看到当时的哪一幕？'
  return starters[question][1]
}
export function Chat({
  s,
  patch,
  pick,
  voice,
}: {
  s: State
  patch: (d: Partial<State>) => void
  pick: (t: Topic) => void
  voice: boolean
}) {
  const c = s.chat ?? { question: 0, answer: '', detail: '', follow: false }
  function change(d: Partial<Conversation>) {
    const chat = { ...c, ...d }
    const title = [chat.answer.trim(), chat.detail.trim()].filter(Boolean).join('\n')
    patch({
      chat,
      ...(s.subject?.source === '随手聊聊'
        ? { subject: chat.answer.trim() ? { ...s.subject, title } : undefined }
        : {}),
    })
  }
  function next() {
    if (text && !confirm('换个问题会清空这两句回答。继续吗？')) return
    change({ question: (c.question + 1) % starters.length, follow: false, answer: '', detail: '' })
  }
  const text = [c.answer.trim(), c.detail.trim()].filter(Boolean).join('\n')
  return (
    <div className="talk">
      <div className="row">
        <small>先聊两句，想好就能写</small>
        <button className="text" onClick={next}>
          <RefreshCw />
          换个问题
        </button>
      </div>
      <div aria-live="polite">
        <p>{starters[c.question][0]}</p>
        {c.follow && (
          <>
            <div className="reply">
              <span>{c.answer}</span>
              <button className="text" onClick={() => change({ follow: false })}>
                修改回答
              </button>
            </div>
            <p>{followUp(c)}</p>
          </>
        )}
      </div>
      <Dictation
        key={String(c.follow)}
        label={c.follow ? '补充细节' : '我的回答'}
        rows={2}
        placeholder={c.follow ? '想到什么就补一句，也可以直接去写' : '哪怕只有几个字也行'}
        voice={voice}
        value={c.follow ? c.detail : c.answer}
        set={(v) => change(c.follow ? { detail: v } : { answer: v })}
      />
      {!c.follow && c.detail && (
        <small>
          已保留上一条补充，点「接着聊」可以修改。<span className="oldDetail">{c.detail}</span>
        </small>
      )}
      <div className="row wrap">
        <button
          className="text"
          disabled={!text}
          onClick={() => {
            if (confirm('清空这次聊天和关联话题？正文会保留。'))
              patch({
                chat: undefined,
                ...(s.subject?.source === '随手聊聊' ? { subject: undefined, angle: undefined } : {}),
              })
          }}
        >
          清空聊天
        </button>
        {!c.follow && (
          <button className="text" disabled={!c.answer.trim()} onClick={() => change({ follow: true })}>
            接着聊 <ArrowRight />
          </button>
        )}
        <button
          className="primary"
          disabled={!c.answer.trim()}
          onClick={() =>
            pick({ source: '随手聊聊', title: text, angle: '刚才说到的事里，哪个画面你最想留下？' })
          }
        >
          用回答作话题
        </button>
      </div>
      <small>只用你的回答作参考，正文留给你写。</small>
    </div>
  )
}

export function everydayQuestion(text: string, step: number) {
  const scene = /花|叶子|树|小草/.test(text)
  const mood = /心情|烦|难过|开心|高兴|累/.test(text)
  return [
    mood ? '今天什么时候开始有这种感觉的？' : '那时你在哪儿？第一眼看到了什么？',
    scene
      ? '站近一点看，它的颜色、形状或周围有什么特别的地方？'
      : mood
        ? '当时的哪个动作或哪句话，你现在还记得？'
        : '要让朋友也能想象出这一幕，你会补上哪个声音、动作或颜色？',
    scene ? '你想问问大家，最近在哪儿也见过这样的花草吗？' : '你想听听大家今天遇到了什么小事吗？',
  ][step]
}
export function Angles({
  topic,
  index,
  select,
}: {
  topic: Topic
  index?: number
  select: (i?: number) => void
}) {
  const personal = ['自己的事', '随手聊聊'].includes(topic.source)
  const options = [
    [personal ? '亲身经历' : '和我有关', topic.angle],
    [
      topic.source === '随手聊聊' ? '当时心情' : '意料之外',
      topic.source === '随手聊聊'
        ? '你当时是什么心情？后来还惦记着这件事吗？'
        : personal
          ? '你以为会怎样？后来哪一点跟你想的不一样？'
          : '哪一点和你原先的判断相反？原文里有什么依据？',
    ],
    [
      '一句实话',
      personal
        ? '如果现在给朋友发条消息，你最想告诉他什么？'
        : '谁会最先感到这个变化？对他来说，具体多了或少了什么？',
    ],
  ]
  return (
    <div className="angles">
      <small>
        <Lightbulb />
        想从哪儿说起？任选一个
      </small>
      <div className="tabs">
        {options.map(([name], i) => (
          <button key={i} aria-pressed={(index ?? 0) === i} onClick={() => select(i)}>
            {name}
          </button>
        ))}
      </div>
      <p aria-live="polite">{options[index ?? 0][1]}</p>
    </div>
  )
}

export function History({
  s,
  patch,
  close,
}: {
  s: State
  patch: (d: Partial<State>) => void
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  const list = s.history ?? []
  const [editing, edit] = useState<number>()
  const [value, change] = useState('')
  const [removed, undo] = useState<typeof list>()
  function remove(i?: number) {
    if (!confirm(i === undefined ? '清空所有存稿？当前正文会保留。' : '删除这份存稿？')) return
    undo(list)
    patch({ history: list.filter((_, j) => i !== undefined && j !== i) })
  }
  function dismiss() {
    if (editing === undefined || list[editing].body === value || confirm('放弃未保存的存稿修改？')) close()
  }
  return (
    <dialog
      ref={ref}
      aria-label="存稿历史"
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <div className="row">
        <h2>存稿历史</h2>
        <button className="icon" aria-label="关闭" onClick={dismiss}>
          <X />
        </button>
      </div>
      <p className="muted">这里只保存正文。取回时，当前正文会自动存入历史。</p>
      {editing !== undefined ? (
        <>
          <textarea rows={8} aria-label="编辑存稿" value={value} onChange={(e) => change(e.target.value)} />
          {list.some((v, i) => i !== editing && v.body === value) && <p role="alert">已有相同正文。</p>}
          <div className="row">
            <button className="text" onClick={() => edit(undefined)}>
              取消
            </button>
            <button
              className="primary"
              disabled={!value.trim() || list.some((v, i) => i !== editing && v.body === value)}
              onClick={() => {
                patch({
                  history: list.map((v, i) => (i === editing ? { body: value, time: Date.now() } : v)),
                })
                edit(undefined)
                undo(undefined)
              }}
            >
              保存修改
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="row">
            {list.length ? (
              <button className="text danger" onClick={() => remove()}>
                清空历史
              </button>
            ) : (
              <small>还没有存稿。写完一条后可点「存稿并新写」。</small>
            )}
            {removed && (
              <button
                className="text"
                onClick={() => {
                  patch({ history: removed })
                  undo(undefined)
                }}
              >
                撤销删除
              </button>
            )}
          </div>
          {list.map(({ body, time }, i) => (
            <article className="saved" key={i}>
              <small>{new Date(time).toLocaleString('zh-CN')}</small>
              <p>{body}</p>
              <div className="row">
                <button
                  className="text"
                  onClick={() => {
                    change(body)
                    edit(i)
                  }}
                >
                  编辑
                </button>
                <button className="text danger" onClick={() => remove(i)}>
                  删除
                </button>
                <button
                  className="text"
                  onClick={() => {
                    const rest = list.filter((v) => v.body !== body && v.body !== s.draft)
                    if (s.draft.trim() && s.draft !== body) rest.unshift({ body: s.draft, time: Date.now() })
                    patch({ history: rest, draft: body, free: true, step: 2 })
                    close()
                  }}
                >
                  取回继续写
                </button>
              </div>
            </article>
          ))}
        </>
      )}
    </dialog>
  )
}
