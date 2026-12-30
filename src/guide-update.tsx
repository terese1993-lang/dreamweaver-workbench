import { guide, type Guide } from './guide-schema'
import bundled from '../guide.json'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { RefreshCw } from 'lucide-react'

// The public repository carries data only. Pin the read to the checked commit.
const repo = 'terese1993-lang/dreamweaver-workbench'
const cacheKey = 'dreamweaver.guide.v1'
const autoKey = cacheKey + '.auto'
const defaults = guide.parse(bundled)
function cachedGuide(): Guide | undefined {
  try {
    return guide.parse(JSON.parse(localStorage.getItem(cacheKey) || 'null'))
  } catch {
    return undefined
  }
}
export function readGuide(): Guide {
  const remote = cachedGuide()
  return remote && remote.revision > defaults.revision ? remote : defaults
}
function autoEnabled() {
  try {
    return localStorage.getItem(autoKey) === '1'
  } catch {
    return false
  }
}
async function get(url: string, signal: AbortSignal) {
  return fetch(url, {
    signal,
    cache: 'no-store',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
  })
}
async function json(r: Response) {
  if (!r.ok || !r.body) throw Error()
  const reader = r.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text = '',
    bytes = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    bytes += value.length
    if (bytes > 8192) {
      await reader.cancel()
      throw Error()
    }
    text += decoder.decode(value, { stream: true })
  }
  return JSON.parse(text + decoder.decode())
}
let running: Promise<string> | undefined
let generation = 0
async function sync(id: number) {
  const signal = AbortSignal.timeout(7500)
  try {
    const ref = await json(await get('https://api.github.com/repos/' + repo + '/git/ref/heads/main', signal))
    const sha = z
      .string()
      .regex(/^[a-f0-9]{40}$/)
      .parse(ref?.object?.sha)
    const file = await get('https://raw.githubusercontent.com/' + repo + '/' + sha + '/guide.json', signal)
    const label = 'main · ' + sha.slice(0, 7)
    if (file.status === 404) return label + ' 暂无引导文件，沿用当前题目。'
    const next = guide.safeParse(await json(file))
    if (!next.success) return label + ' 配置格式不符，沿用当前题目。'
    if (id !== generation) return '已切回随站题目。'
    const current = readGuide()
    if (current && next.data.revision <= current.revision) return label + ' 没有更高版本，沿用当前题目。'
    localStorage.setItem(cacheKey, JSON.stringify(next.data))
    window.dispatchEvent(new Event(cacheKey))
    return label + ' 已更新，下次新建推文时使用。'
  } catch {
    return '暂时无法更新，请检查网络、文件或浏览器存储。当前题目仍可用。'
  }
}
function checkNow() {
  return (running ??= sync(generation).finally(() => {
    running = undefined
  }))
}
export function watchGuide() {
  let last = 0
  function check() {
    if (document.hidden || !autoEnabled() || Date.now() - last < 300000) return
    last = Date.now()
    void checkNow()
  }
  check()
  document.addEventListener('visibilitychange', check)
  const timer = window.setInterval(check, 300000)
  return () => {
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
  }
}
export function GuideUpdates() {
  const [auto, setAuto] = useState(autoEnabled)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [version, setVersion] = useState(() => readGuide()?.revision)
  useEffect(() => {
    function refresh() {
      setVersion(readGuide()?.revision)
      setAuto(autoEnabled())
    }
    window.addEventListener('storage', refresh)
    window.addEventListener(cacheKey, refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener(cacheKey, refresh)
    }
  }, [])
  async function check() {
    setBusy(true)
    setMessage('正在检查 GitHub…')
    setMessage(await checkNow())
    setVersion(readGuide()?.revision)
    setBusy(false)
  }
  return (
    <details className="guide-update" onToggle={() => setVersion(readGuide()?.revision)}>
      <summary>推文引导更新 · {version ? '第 ' + version + ' 版' : '内置题目'}</summary>
      <p>从 GitHub 获取六个起点的首题。只影响新稿，草稿和素材留在本机。这里的改动立即生效。</p>
      <div className="row">
        <button disabled={busy} onClick={check}>
          <RefreshCw />
          检查并更新
        </button>
        <label className="inline">
          <input
            type="checkbox"
            checked={auto}
            disabled={busy}
            onChange={(e) => {
              const on = e.target.checked
              try {
                localStorage.setItem(autoKey, on ? '1' : '0')
                setAuto(on)
                if (on) void check()
                else setMessage('已关闭自动更新。')
              } catch {
                setMessage('浏览器无法保存设置。')
              }
            }}
          />
          使用时自动检查（每 5 分钟）
        </label>
        {version && version > defaults.revision && (
          <button
            className="link"
            disabled={busy}
            onClick={() => {
              try {
                generation++
                localStorage.setItem(autoKey, '0')
                setAuto(false)
                localStorage.removeItem(cacheKey)
                setVersion(defaults.revision)
                setMessage('已恢复随站题目，并关闭自动检查。')
              } catch {
                setMessage('设置未能保存。')
              }
            }}
          >
            恢复内置题目
          </button>
        )}
      </div>
      <small role="status">{message}</small>
    </details>
  )
}
