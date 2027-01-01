export const channels = {
  x: { name: 'X', limit: 0, tip: '短帖 · 标题可留空，超长请自行精简' },
  xhs: { name: '小红书', limit: 20, tip: '笔记 · 选图片或一个视频，标题建议 20 字以内' },
  dy: { name: '抖音', limit: 30, tip: '作品描述 · 选一个视频或一组图片' },
  zh: { name: '知乎', limit: 100, tip: '专栏文章 · 分发时手动添加图片和话题' },
}
export type Platform = keyof typeof channels
export const ids = Object.keys(channels) as Platform[]
export type Copy = { title: string; body: string; tags: string }
export function hashtags(text: string) {
  return [...new Set(text.split(/[，,\s#]+/u).filter(Boolean))].map((t) => '#' + t).join(' ')
}
export function renderCopy(p: Platform, c: Copy, includeTitle = true) {
  return [includeTitle ? c.title.trim() : '', c.body.trim(), hashtags(c.tags)]
    .filter(Boolean)
    .join(p === 'dy' ? '\n' : '\n\n')
}
export function adapt(source: string, p: Platform): Copy {
  const text = source.trim()
  const tags = hashtags(text.match(/(?:^|\s)(?:#[\p{L}\p{N}_-]+\s*)+$/u)?.[0] || '')
  const plain = text.replace(/(?:^|\s)(?:#[\p{L}\p{N}_-]+\s*)+$/u, '').trim() || text
  const parts = plain.split(/\n+/)
  const limit = channels[p].limit
  const first = parts[0].replace(/^#+\s*/, '').trim()
  const heading = limit > 0 && parts.length > 1 && [...first].length <= limit && !/[。！]$/.test(first)
  const title = heading ? first : [...(first.split(/[，。！？；!?]/)[0] || first)].slice(0, limit).join('')
  const rest = heading ? parts.slice(1).join('\n') : plain
  const body =
    p === 'xhs'
      ? rest.split(/\n+|(?<=[。！？])(?=\S)/u).join('\n\n')
      : p === 'dy'
        ? rest.replace(/\n+/g, '\n')
        : p === 'zh'
          ? rest.replace(/\n+/g, '\n\n')
          : rest
  return {
    title,
    body,
    tags: tags
      .split(' ')
      .filter((t) => !body.split(/\s+/).includes(t))
      .join(' '),
  }
}
export function mediaIssue(p: Platform, types: string[]) {
  const videos = types.filter((t) => t.startsWith('video/')).length
  if (videos && (types.length !== 1 || p === 'zh'))
    return p === 'zh' ? '知乎文章请选图片，视频请到站内添加' : '请单选一个视频，或只选图片'
  if ((p === 'xhs' || p === 'dy') && !types.length) return '可先存文字，分发前请补图片或视频'
  if (types.length > (p === 'x' ? 4 : 9)) return '建议控制图片数量（X 4 张，其他平台 9 张）'
  return ''
}
