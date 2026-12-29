import { z } from 'zod'
import { asDataURL, readPhoto } from './photos'
import type { Item } from './data'
export const grok = 'Grok (xAI)'
export const presets: Record<string, [string, string]> = {
  DeepSeek: ['https://api.deepseek.com/v1', 'deepseek-chat'],
  OpenAI: ['https://api.openai.com/v1', 'gpt-4o-mini'],
  OpenRouter: ['https://openrouter.ai/api/v1', 'openai/gpt-4o-mini'],
  [grok]: ['https://api.x.ai/v1', 'grok-4'],
  '本地 Ollama': ['http://localhost:11434/v1', 'llama3.2'],
  '自定义 · Dify / Coze 等': ['', ''],
}
const config = z.object({ base: z.string(), key: z.string(), model: z.string(), vision: z.boolean() })
export type Config = z.infer<typeof config>
export const settingsKey = 'dreamweaver.public.agent.v1'
const settings = z.object({
  manual: z.boolean(),
  name: z.string(),
  analysis: z.object({ manual: z.boolean(), config }).optional(),
  profiles: z.record(z.string(), config),
})
export type Settings = z.infer<typeof settings>
export function readSettings(): Settings {
  try {
    const s = settings.parse(JSON.parse(localStorage.getItem(settingsKey) ?? ''))
    if (Object.hasOwn(presets, s.name))
      return { ...s, analysis: s.analysis ?? { manual: s.manual, config: profile(s, grok) } }
  } catch {
    /* No saved configuration. */
  }
  return { manual: false, name: 'DeepSeek', profiles: {} }
}
export function profile(s: Settings, name = s.name): Config {
  const [base, model] = presets[name]
  return s.profiles[name] ?? { base, model, key: '', vision: false }
}
export function endpoint(c: Config) {
  let u: URL
  try {
    u = new URL(c.base.trim())
  } catch {
    throw Error('请填写完整的 Base URL')
  }
  if (
    (u.protocol !== 'https:' &&
      !(u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname))) ||
    u.username ||
    u.password ||
    u.search ||
    u.hash
  )
    throw Error('请使用 HTTPS 或本机回环地址，不要在地址里填写登录信息、参数或密钥。')
  if (!c.model.trim()) throw Error('请填写 Model Name')
  u.pathname = u.pathname.replace(/\/+$/, '')
  if (!u.pathname.endsWith('/chat/completions'))
    u.pathname = u.pathname.replace(/\/$/, '') + '/chat/completions'
  return u
}
export async function request(
  c: Config,
  system: string,
  data: string,
  images: string[] = [],
  cancel?: AbortSignal,
) {
  const url = endpoint(c)
  const media = []
  for (const key of images) {
    try {
      media.push({ type: 'image_url', image_url: { url: await asDataURL(await readPhoto(key, 'full')) } })
    } catch {
      throw Error('图片读取失败，未发送。请检查图片或关闭视觉输入。')
    }
  }
  try {
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([AbortSignal.timeout(60000), ...(cancel ? [cancel] : [])]),
      headers: {
        'Content-Type': 'application/json',
        ...(c.key.trim() ? { Authorization: 'Bearer ' + c.key.trim() } : {}),
      },
      body: JSON.stringify({
        model: c.model.trim(),
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: media.length ? [{ type: 'text', text: data }, ...media] : data },
        ],
      }),
    })
    if (!response.ok)
      throw Error(
        '接口返回 ' +
          response.status +
          '。' +
          ([401, 403].includes(response.status)
            ? '请检查密钥和权限。'
            : response.status >= 500
              ? '服务端异常，请稍后手动重试。'
              : response.status === 408
                ? '服务响应超时。'
                : response.status === 429
                  ? '请检查额度或稍后重试。'
                  : '请检查地址、模型名和视觉支持。'),
      )
    const payload = await response.json()
    const text = payload?.choices?.[0]?.message?.content
    if (typeof text !== 'string' || !text.trim()) throw Error('未收到有效的 Chat Completions 文本回执。')
    return {
      raw: text.trim(),
      model: typeof payload.model === 'string' ? payload.model : c.model,
      reported: typeof payload.model === 'string',
    }
  } catch (err) {
    if (cancel?.aborted) throw Error('已取消等待，服务端可能已收到请求。')
    if (err instanceof DOMException && err.name === 'TimeoutError')
      throw Error('请求超时，请先检查服务端记录，避免重复计费。')
    if (err instanceof TypeError || err instanceof DOMException)
      throw Error('无法连接，请检查网络、地址和跨域许可。浏览器无法区分具体原因。')
    if (err instanceof SyntaxError) throw Error('回执格式异常，请使用 OpenAI 兼容接口。')
    throw err
  }
}
export function shareable(i: Item) {
  return i.level === '可公开' && i.role === '素材'
}
export function context(items: Item[]) {
  return items.filter(shareable).map(({ q, text, kind, date, tags, images }, k) => ({
    序号: k + 1,
    date,
    kind,
    q,
    text,
    tags,
    图片数: images?.length ?? 0,
  }))
}
export type Card = { title: string; body: string; index?: number; folder?: string }
export function cards(raw: string, errors: string[] = []): Card[] {
  const clean = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  if (!clean) return []
  if (!/^[\[{]/.test(clean))
    return clean.split(/\n+/).map((line) => {
      const m = line.match(/^(.{1,24})[：:]\s*(.+)$/)
      return { title: m?.[1] || '建议', body: m?.[2] || line }
    })
  try {
    const json = JSON.parse(clean)
    const rows = json?.cards ?? json?.suggestions ?? json?.建议 ?? json
    const entries = Array.isArray(rows)
      ? rows
      : rows?.title || rows?.question || rows?.suggestion
        ? [rows]
        : Object.entries(rows).map(([title, body]) => ({ title, body }))
    return entries.flatMap((r: any, i: number) => {
      if (typeof r === 'string') return [{ title: '建议', body: r }]
      const title = r?.title ?? r?.标题 ?? r?.section ?? r?.segment ?? '建议'
      const body = [
        r?.body ?? r?.内容 ?? r?.issue ?? r?.reason,
        r?.suggestion ?? r?.建议,
        r?.question ?? r?.追问,
      ]
        .filter((x) => typeof x === 'string' && x.trim())
        .join('\n')
      if (!body || typeof title !== 'string') {
        errors.push('回执第 ' + (i + 1) + ' 项缺少有效正文或标题，未处理')
        return []
      }
      return [{ title, body, index: r?.index, folder: r?.folder }]
    })
  } catch {
    return []
  }
}

export function receiptId(raw: string): string | undefined {
  try {
    const json = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, ''),
    )
    return typeof json?.taskId === 'string' ? json.taskId : undefined
  } catch {
    return undefined
  }
}
