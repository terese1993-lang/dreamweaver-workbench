import { useEffect, useState } from 'react'
import { Bell, CalendarClock, Copy, Download } from 'lucide-react'
import { channels, renderCopy } from './dispatch.ts'
import { calendar, due, localTime, reminderTime, type Draft } from './reminders.ts'
import { type Saved, type Edit } from './draft-store.ts'

export function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export function useAlerts(drafts: Saved[], show: () => void) {
  const [now, tick] = useState(Date.now)
  const [allowed, enable] = useState(() => {
    try {
      return localStorage.getItem('weaver.notify') === 'yes' && Notification.permission === 'granted'
    } catch {
      return false
    }
  })
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === 'weaver.notify')
        enable(e.newValue === 'yes' && 'Notification' in window && Notification.permission === 'granted')
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const waiting = drafts.filter((d) => due(d, now))
  const next = drafts.find((d) => !d.done && d.remindAt && d.remindAt > now)?.remindAt
  useEffect(() => {
    const check = () => tick(Date.now())
    const timer = setTimeout(check, next ? Math.max(100, Math.min(60000, next - Date.now())) : 60000)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [now, next])
  useEffect(() => {
    if (!allowed || !waiting.length) return
    try {
      if (Notification.permission !== 'granted') return
      const fresh = waiting.filter((d) => localStorage.getItem('weaver.alert.' + d.id) !== String(d.remindAt))
      if (!fresh.length) return
      const note = new Notification('织梦者 · 到时间了', {
        tag: 'weaver-reminder',
        body:
          [...new Set(fresh.map((d) => channels[d.platform].name))].join('、') +
          ' 有 ' +
          fresh.length +
          ' 篇草稿待手动分发',
      })
      note.onclick = () => {
        window.focus()
        show()
        note.close()
      }
      fresh.forEach((d) => localStorage.setItem('weaver.alert.' + d.id, String(d.remindAt)))
    } catch {
      /* In-page reminders work even when desktop notifications are unavailable. */
    }
  }, [allowed, waiting, show])
  async function toggle() {
    if (!allowed && (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted'))
      throw Error('浏览器未允许通知，仍会在工作台内提醒')
    localStorage.setItem('weaver.notify', allowed ? 'no' : 'yes')
    enable(!allowed)
  }
  return { waiting, allowed, toggle, now }
}

type Props = {
  item: Saved
  now: number
  busy: boolean
  act: (fn: () => Promise<void>) => void
  tell: (s: string) => void
  read: (item: Saved) => Promise<Draft>
  asset: (item: Saved, key: string) => Promise<Blob>
  update: (item: Saved, op: Edit, time?: number | null) => Promise<void>
  revise: (item: Saved) => Promise<void>
}
export function DraftCard({ item: d, now, busy, act, tell, read, asset, update, revise }: Props) {
  const [when, set] = useState(localTime(d.remindAt))
  const [content, see] = useState('')
  useEffect(() => set(localTime(d.remindAt)), [d.remindAt])
  const overdue = due(d, now)
  async function text() {
    const full = await read(d)
    return renderCopy(d.platform, full)
  }
  return (
    <div className="dd-job" data-due={overdue}>
      <div>
        <strong>{channels[d.platform].name}</strong>
        <small>
          {d.legacy ? '旧版记录' : d.device === 'bridge' ? '本机' : '浏览器'} ·{' '}
          {new Date(d.created).toLocaleString()}
        </small>
        <b>{d.done ? '已完成' : overdue ? '到点了 · 请手动分发' : d.remindAt ? '已设提醒' : '已预存'}</b>
      </div>
      <strong>{d.summary}</strong>
      {content && <p className="dd-copy">{content}</p>}
      {d.files.length > 0 && (
        <div>
          {d.files.map((file, i) => (
            <button
              key={i}
              disabled={busy}
              onClick={() => act(async () => download(await asset(d, file.key), file.name))}
            >
              <Download />
              {file.name}
            </button>
          ))}
        </div>
      )}
      {!d.done && (
        <div className="dd-when">
          <label>
            <Bell />
            分发提醒
            <input
              type="datetime-local"
              aria-label={'调整' + channels[d.platform].name + '提醒'}
              value={when}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button
            disabled={busy || !when || when === localTime(d.remindAt)}
            onClick={() => act(() => update(d, 'reschedule', reminderTime(new Date(when).getTime())))}
          >
            保存时间
          </button>
          {overdue && (
            <button
              disabled={busy}
              onClick={() => act(() => update(d, 'reschedule', Math.ceil(Date.now() / 60000 + 10) * 60000))}
            >
              10 分钟后提醒
            </button>
          )}
          {d.remindAt && (
            <>
              <button disabled={busy} onClick={() => act(() => update(d, 'reschedule', null))}>
                取消提醒
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  download(
                    new Blob([calendar(d)], { type: 'text/calendar;charset=utf-8' }),
                    '织梦者-' + channels[d.platform].name + '.ics',
                  )
                }
              >
                <CalendarClock />
                导出日历
              </button>
            </>
          )}
        </div>
      )}
      <div>
        <button disabled={busy} onClick={() => act(async () => see(content ? '' : await text()))}>
          {content ? '收起' : '查看全文'}
        </button>
        <button
          disabled={busy}
          onClick={() =>
            act(async () => {
              const value = await text()
              try {
                await navigator.clipboard.writeText(value)
                tell('已复制，请到平台手动分发')
              } catch {
                see(value)
                tell('请手动选择上方正文复制')
              }
            })
          }
        >
          <Copy />
          复制文案
        </button>
        <button disabled={busy} onClick={() => act(() => revise(d))}>
          另存修改版
        </button>
        <button disabled={busy} onClick={() => act(() => update(d, d.done ? 'reopen' : 'done'))}>
          {d.done ? '移回草稿箱' : '标记已分发'}
        </button>
      </div>
    </div>
  )
}
