const end = (s: string) => (/[。！？!?…]$/.test(s) ? s : s + '。')
function quoted(s: string) {
  return '「' + s.replace(/[。！？!?]+$/, '') + '」'
}
export function rewrites(parts: string[]) {
  // 备选只用原稿里的短句。引用后文时保留原稿其余部分供作者取舍。
  const first = parts[0]
  const scene = parts
    .slice(1)
    .find((s) => /昨天|当时|今天|回家|收到|看见|我|试了|结果|\d/.test(s) && s.length <= 80 && !/http/.test(s))
  const quote = parts.find((x) => /[“「]/.test(x))
  const chunks = first.split(/[，,：；]/)
  const detail = chunks.find((x) => x.length > 3 && x.length <= 28)
  const short = detail || first.slice(0, 24) + (first.length > 24 ? '…' : '')
  const options = [
    ['先从经历说起', scene ? end(scene) : '跟你们说件事啊，' + end(first)],
    ['从一个具体问题说起', '我怎么会说到' + quoted(short) + '呢？'],
    ['挑出原话', quote ? end(quote) : '我想单独聊聊' + quoted(short) + '。'],
    [
      '换个顺序',
      chunks.length === 2 && chunks[1].length > 2
        ? '说起' + quoted(chunks[0]) + '，我想到的就是这句，' + end(chunks[1])
        : '这事要说清楚，还得从' + quoted(short) + '说起。',
    ],
    ['照聊天的口气', '我跟你们讲，' + end(first)],
  ]
  return options
    .filter(([, line], k) => line !== first && options.findIndex(([, s]) => s === line) === k)
    .slice(0, 4)
}
