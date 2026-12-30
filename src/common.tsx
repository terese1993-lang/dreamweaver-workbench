import { useState } from 'react'
import { Copy } from 'lucide-react'
import { type State, type Item, types, privacy } from './data'
export type Leave = { save: () => Promise<boolean>; discard: () => void; busy: boolean }
export type Props = {
  db: State
  updateItems: (change: Partial<State>) => boolean
  save: (d: Partial<State>, editing?: boolean) => boolean
  guard: React.MutableRefObject<Leave | null>
  go: (i: number) => void
  say: (s: string) => void
  start: (i: number, refs?: string[], topic?: string, design?: boolean | 'free') => void
}
export function Select<T extends string>({
  label,
  value,
  list,
  set,
}: {
  label: string
  value: T
  list: readonly T[]
  set: (s: T) => void
}) {
  return (
    <label>
      {label}
      <select aria-label={label} value={value} onChange={(e) => set(e.target.value as T)}>
        {list.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
    </label>
  )
}
type Meta = Pick<Item, 'level' | 'tags' | 'kind'>
export function Fields({
  v,
  set,
  privacyOnly,
}: {
  v: Meta
  set: (a: Partial<Meta>) => void
  privacyOnly?: boolean
}) {
  return (
    <div className="row fields">
      {!privacyOnly && (
        <>
          <Select label="素材类型" list={types} value={v.kind} set={(kind) => set({ kind })} />
          <label>
            标签
            <input value={v.tags} placeholder="用空格隔开" onChange={(e) => set({ tags: e.target.value })} />
          </label>
        </>
      )}
      <Select label="公开范围" list={privacy} value={v.level} set={(level) => set({ level })} />
    </div>
  )
}
export function CopyButton({
  text,
  title = '复制',
  primary = false,
}: {
  text: string
  title?: string
  primary?: boolean
}) {
  const [msg, set] = useState('')
  return (
    <button
      className={primary ? 'primary' : undefined}
      disabled={!text.trim()}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set('已复制')
        } catch {
          window.prompt('请手动复制', text)
        }
        setTimeout(() => set(''), 1800)
      }}
    >
      <Copy />
      {msg || title}
    </button>
  )
}
export { AI } from './agent-ui'
