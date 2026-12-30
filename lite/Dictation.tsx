import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AudioLines, Mic, Square, Undo2, X } from 'lucide-react'
import { VoiceSession } from '../src/microphone'
import { organize } from '../src/dictation'

type Take = { before: string; at: number; raw: string; tidy: string; clean: boolean }
function insert(t: Take) {
  return t.before.slice(0, t.at) + (t.clean ? t.tidy : t.raw) + t.before.slice(t.at)
}

export function Dictation({
  label,
  value,
  set,
  rows,
  placeholder,
  voice,
}: {
  label: string
  value: string
  set: (v: string) => void
  rows: number
  placeholder: string
  voice: boolean
}) {
  const field = useRef<HTMLTextAreaElement>(null)
  const box = useRef<HTMLDialogElement>(null)
  const session = useRef<VoiceSession | null>(null)
  const live = useRef<HTMLDivElement>(null)
  const [take, remember] = useState<Take>()
  const [state, status] = useState('')
  const [speech, preview] = useState('')
  const [notice, report] = useState('')
  const [error, warn] = useState('')
  const [seconds, tick] = useState(0)

  function close() {
    session.current?.cancel()
    session.current = null
    box.current?.close()
  }
  function cancel() {
    close()
    report('已停止，未写入')
  }
  const caret = useRef<number | null>(null)
  function place(text: string, at: number) {
    caret.current = at
    set(text)
  }
  useLayoutEffect(() => {
    const node = field.current
    const at = caret.current
    if (!node || at === null) return
    caret.current = null
    node.dataset.visited = '1'
    node.setSelectionRange(at, at)
    if (at === value.length) node.scrollTop = node.scrollHeight
  })
  function apply(t: Take) {
    remember(t)
    place(insert(t), t.at + (t.clean ? t.tidy : t.raw).length)
  }
  function begin(clean: boolean) {
    const node = field.current
    if (!voice || !node || session.current || document.querySelector('dialog[open]')) return
    report('')
    warn('')
    if (
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.AudioContext ||
      !window.AudioWorkletNode ||
      !window.WebAssembly ||
      !window.Worker
    ) {
      warn('当前环境无法使用本机语音识别。请用新版 Chrome 或 Edge 打开 HTTPS 页面，也可以继续打字。')
      return
    }
    const at = node.dataset.visited ? node.selectionEnd : value.length
    preview('')
    tick(0)
    status('正在准备麦克风…')
    box.current!.showModal()
    const recording = new VoiceSession({
      status,
      preview,
      tick,
      failed(why) {
        close()
        warn(/voice|npm|静态文件/.test(why) ? '语音组件加载失败，请检查网络后重试。原文已保留。' : why)
      },
      complete(parts) {
        close()
        const raw = parts.join('')
        if (!raw) return report('已停止，没听清，请再试一次')
        apply({ before: value, at, raw, tidy: organize(parts) || raw, clean })
        report('已停止，已写入')
      },
    })
    session.current = recording
    void recording.start()
  }
  useEffect(() => {
    if (!voice) return
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.repeat ||
        e.isComposing ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.shiftKey ||
        (e.key !== 'F8' && e.key !== 'F9')
      )
        return
      if (!session.current && document.querySelector('dialog[open]')) return
      e.preventDefault()
      if (session.current) session.current.stop()
      else begin(e.key === 'F9')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => {
    function hide() {
      if (document.hidden && session.current) cancel()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', cancel)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', cancel)
      close()
    }
  }, [voice])
  useEffect(() => {
    if (live.current) live.current.scrollTop = live.current.scrollHeight
  }, [speech])
  return (
    <div className="dictation">
      {voice && (
        <>
          <div className="voice-tools">
            <button
              title="F8 原样转写，F9 整理转写"
              className="mic"
              aria-label="语音输入"
              aria-keyshortcuts="F8"
              onClick={() => begin(false)}
            >
              <Mic />
              语音输入 <kbd>F8</kbd>
            </button>
            <small role="status">{notice}</small>
            {take && insert(take) === value && (
              <>
                <button onClick={() => apply({ ...take, clean: !take.clean })}>
                  {take.clean ? '换回原话' : '整理这段'}
                </button>
                <button
                  onClick={() => {
                    place(take.before, take.at)
                    remember(undefined)
                    report('已撤回')
                  }}
                >
                  <Undo2 />
                  撤回
                </button>
              </>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <dialog
            ref={box}
            aria-label="语音输入"
            onCancel={(e) => {
              e.preventDefault()
              cancel()
            }}
          >
            <div className="row">
              <h2>
                <AudioLines />
                {state.startsWith('正在听') ? '录音中' : '语音输入'} · {label}
              </h2>
              <button className="icon" aria-label="取消录音" onClick={cancel}>
                <X />
              </button>
            </div>
            <div className="row">
              <b role="status">{state}</b>
              <small>
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
              </small>
            </div>
            <div ref={live} className="transcript">
              {speech || '识别到的文字会显示在这里。'}
            </div>
            <small>普通话在本机识别，不保存录音。停顿约 3 秒会自动写入，最长 5 分钟。切到后台会取消。</small>
            <div className="row">
              <button className="text" onClick={cancel}>
                取消
              </button>
              <button
                className="primary"
                disabled={!state.startsWith('正在听')}
                onClick={() => session.current?.stop()}
              >
                <Square />
                停止并写入
              </button>
            </div>
          </dialog>
        </>
      )}
      <textarea
        ref={field}
        aria-label={label}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onFocus={(e) => {
          e.currentTarget.dataset.visited = '1'
        }}
        onChange={(e) => {
          remember(undefined)
          report('')
          warn('')
          set(e.target.value)
        }}
      />
    </div>
  )
}
