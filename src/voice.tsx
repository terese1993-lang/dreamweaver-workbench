import { useVisible } from './features'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Mic, AudioLines, Square, Undo2, X, WandSparkles } from 'lucide-react'
import { VoiceSession } from './microphone'
import { organize } from './dictation'
type Props = {
  value: string
  onText: (s: string) => void
  'aria-label': string
  placeholder?: string
  className?: string
  ref?: RefObject<HTMLTextAreaElement | null>
}
type Take = { before: string; at: number; raw: string; tidy: string; clean: boolean }
function inserted(t: Take) {
  return t.before.slice(0, t.at) + (t.clean ? t.tidy : t.raw) + t.before.slice(t.at)
}
export function VoiceText(props: Props) {
  const visible = useVisible()
  if (visible('voice')) return <WithVoice {...props} />
  const { onText, ...field } = props
  return (
    <div className="voice-field">
      <textarea {...field} onChange={(e) => onText(e.target.value)} />
    </div>
  )
}
function WithVoice({ value, onText, ref, ...props }: Props) {
  const fallback = useRef<HTMLTextAreaElement>(null),
    input = ref ?? fallback
  const box = useRef<HTMLDialogElement>(null),
    session = useRef<VoiceSession | null>(null)
  const [take, remember] = useState<Take | null>(null),
    [clean, mode] = useState(false),
    [status, set] = useState(''),
    [error, warn] = useState(''),
    [live, preview] = useState(''),
    [elapsed, tick] = useState(0),
    [level, meter] = useState(0)
  const label = props['aria-label']
  function place(text: string, pos: number) {
    onText(text)
    requestAnimationFrame(() => {
      const area = input.current
      if (!area) return
      area.focus({ preventScroll: true })
      area.setSelectionRange(pos, pos)
      if (pos === text.length) area.scrollTop = area.scrollHeight
    })
  }
  function cancel() {
    session.current?.cancel()
    session.current = null
    box.current?.close()
  }
  function begin(tidy: boolean) {
    const area = input.current
    if (!area || session.current || document.querySelector('dialog[open]')) return
    const at = area.dataset.visited ? area.selectionEnd : value.length
    warn('')
    mode(tidy)
    preview('')
    tick(0)
    meter(0)
    box.current!.showModal()
    const voice = new VoiceSession({
      status: set,
      preview,
      tick: (s, v) => {
        tick(s)
        meter(v)
      },
      failed: (why) => {
        cancel()
        warn(why)
      },
      complete: (segments) => {
        cancel()
        const raw = segments.join('')
        if (!raw) {
          warn('没听清这次说的话，输入框保持原样。')
          return
        }
        const t = { before: value, at, raw, tidy: organize(segments), clean: tidy }
        remember(t)
        place(inserted(t), at + (tidy ? t.tidy : raw).length)
      },
    })
    session.current = voice
    void voice.start()
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.repeat || e.altKey || e.metaKey || e.shiftKey || e.ctrlKey)
        return
      if (e.key !== 'F8' && e.key !== 'F9') return
      if (session.current) {
        e.preventDefault()
        session.current.stop()
        return
      }
      if (document.querySelector('dialog[open],aside.on')) return
      const target = document.activeElement
      if (target?.matches('input,select,[contenteditable=true]')) return
      const field = target?.closest('.voice-field')?.querySelector('textarea')
      if (!field && target?.matches('textarea')) return
      const fields = document.querySelectorAll('.voice-field textarea')
      if (field !== input.current && (field || fields.length !== 1 || fields[0] !== input.current)) return
      e.preventDefault()
      begin(e.key === 'F9')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    const hide = () => {
      if (document.hidden) session.current?.stop()
    }
    const end = () => {
      session.current?.cancel()
      session.current = null
      box.current?.close()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', end)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', end)
      end()
    }
  }, [])
  const transcript = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = transcript.current
    if (node) node.scrollTop = node.scrollHeight
  }, [live])
  useEffect(() => {
    if (!value) remember(null)
  }, [value])
  const canChange = take && inserted(take) === value
  return (
    <div className="voice-field">
      <textarea
        {...props}
        value={value}
        ref={input}
        onFocus={(e) => {
          e.currentTarget.dataset.visited = '1'
        }}
        onChange={(e) => onText(e.target.value)}
      />
      <div className="dictate">
        <button type="button" title="保留识别原文，停顿约三秒自动结束" onClick={() => begin(false)}>
          <Mic />
          原样转写 <kbd>F8</kbd>
        </button>
        <button type="button" title="去掉明显重复，补标点和分段" onClick={() => begin(true)}>
          <WandSparkles />
          整理转写 <kbd>F9</kbd>
        </button>
      </div>
      {error && (
        <p className="voice-error" role="alert">
          {error}
        </p>
      )}
      {take && (
        <div className="voice-last">
          {canChange ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const next = { ...take, clean: !take.clean }
                  remember(next)
                  place(inserted(next), next.at + (next.clean ? next.tidy : next.raw).length)
                }}
              >
                {take.clean ? '换回原话' : '整理这段'}
              </button>
              <button
                type="button"
                onClick={() => {
                  place(take.before, take.at)
                  remember(null)
                }}
              >
                <Undo2 />
                撤回本次
              </button>
            </>
          ) : (
            <details>
              <summary>查看上次识别原话</summary>
              <div className="raw">{take.raw}</div>
            </details>
          )}
        </div>
      )}
      <dialog
        ref={box}
        className="voice-modal"
        aria-label="语音输入"
        onCancel={(e) => {
          e.preventDefault()
          cancel()
        }}
      >
        <div className="row">
          <b>
            {label} · {clean ? '整理转写' : '原样转写'}
          </b>
          <span className="spacer" />
          <button aria-label="取消录音" onClick={cancel}>
            <X />
          </button>
        </div>
        <div className="wave">
          <AudioLines />
          {Array.from({ length: 19 }, (_, i) => (
            <i key={i} style={{ height: 5 + level * (15 + 28 * Math.abs(Math.cos(i * 3.6))) }} />
          ))}
        </div>
        <div className="row">
          <b role="status">{status}</b>
          <span className="spacer" />
          <small>
            {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
          </small>
        </div>
        <div ref={transcript} className="transcript">
          {live || '识别到的文字会出现在这里。'}
        </div>
        <small>普通话 · 本机识别，不保存录音。说完停顿约 3 秒自动写入，单次最长 5 分钟。</small>
        <div className="row space">
          <button
            className="primary"
            disabled={!status.startsWith('正在听')}
            onClick={() => session.current?.stop()}
          >
            <Square />
            结束并写入 {clean ? 'F9' : 'F8'}
          </button>
          <button onClick={cancel}>取消 Esc</button>
        </div>
      </dialog>
    </div>
  )
}
