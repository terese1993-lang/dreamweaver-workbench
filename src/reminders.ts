import { channels, type Copy, type Platform } from './dispatch.ts'
export type Asset = { name: string; type: string; key: string }
export type Draft = Copy & {
  id: string
  platform: Platform
  created: string
  files: Asset[]
  remindAt: number | null
  done: boolean
  legacy?: boolean
}
export type Summary = Omit<Draft, 'body' | 'tags'> & { summary: string }
export function summarize({ body, tags, ...rest }: Draft): Summary {
  return { ...rest, summary: rest.title || [...body].slice(0, 48).join('') }
}
export function reminderTime(input: unknown, now = Date.now()): number | null {
  if (input === null) return null
  if (typeof input !== 'number' || !Number.isSafeInteger(input) || input <= now || input > 253402300799999)
    throw Error('请选择将来的提醒时间，或清空时间只存草稿')
  return input
}
export function due(d: Summary, now = Date.now()) {
  return !d.done && d.remindAt !== null && d.remindAt <= now
}
export function ordered(list: Summary[]) {
  return [...list].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.remindAt ?? Infinity) - (b.remindAt ?? Infinity) ||
      b.created.localeCompare(a.created),
  )
}
export function localTime(time: number | null) {
  if (time === null) return ''
  const date = new Date(time)
  return new Date(time - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const utc = (time: number) =>
  new Date(time)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '')
export function calendar(d: Summary) {
  if (!d.remindAt || d.done) throw Error('请先设置提醒')
  const label = '织梦者 · 手动分发至' + channels[d.platform].name
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dreamweaver//Draft reminder//ZH',
    'BEGIN:VEVENT',
    'UID:' + d.id + '@dreamweaver.local',
    'DTSTAMP:' + utc(Date.now()),
    'DTSTART:' + utc(d.remindAt),
    'DURATION:PT10M',
    'SUMMARY:' + label,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:PT0S',
    'DESCRIPTION:' + label,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
