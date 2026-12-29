// Only process the newly recognized speech. Preserve the unmodified recognizer output separately.
export function organize(segments: string[]) {
  const clauses = segments
    .map((s) =>
      s
        .trim()
        .replace(/^(?:嗯+|呃+|额嗯|啊嗯)(?:[，、 ]+)?(?=.{2})/u, '')
        .replace(/(然后|就是|那个|其实|所以|但是|因为|我想|我觉得)(?:[，、 ]*\1)+/g, '$1')
        .replace(/([^。！？，、\n])(?=然后|但是|所以|后来|不过|结果我|可是|没想到)/g, '$1，')
        .replace(/([^。！？])(?=第一点|第二点|第三点|第四点|最后一点)/g, '$1。')

        .trim(),
    )
    .filter(Boolean)
  const sentences = clauses.flatMap((s) => s.split(/(?<=[。！？])|\n+/u)).filter(Boolean)
  let out = '',
    size = 0
  for (const s of sentences) {
    const part = s.replace(/[，、]+$/, '')
    if (!part) continue
    if (out && (size >= 70 || /^(第一点|第二点|第三点|第四点|最后一点)/.test(part))) {
      out += '\n\n'
      size = 0
    }
    out +=
      part +
      (/[。！？!?]$/.test(part) ? '' : /吗$|呢$|怎么办$|为什么$|什么$|怎么做$/.test(part) ? '？' : '。')
    size += part.length
  }
  return out || segments.join('')
}
