import { clean } from './brief'
export const maxChars = 80000
export function checkText(raw: string) {
  const text = clean(raw).replace(/\r\n?/g, '\n')
  if (!text || /[\0\uFFFD]/.test(text))
    throw Error('未取得可读文字，请使用 UTF-8 文本或直接粘贴。扫描件请先转文字。')
  if (text.length > maxChars) throw Error('超过 8 万字，请只导入与本次制作相关的段落。')
  return text
}
export async function readBrief(file: File) {
  if (file.size > 12 * 1024 * 1024) throw Error('单份文件请控制在 12 MB 以内。')
  const ext = file.name.toLowerCase().split('.').pop()
  if (['txt', 'md', 'markdown'].includes(ext || '')) return checkText(await file.text())
  if (ext === 'docx') {
    const { unzipSync, strFromU8 } = await import('fflate')
    const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) => entry.name === 'word/document.xml' && entry.originalSize < 8 * 1024 * 1024,
    })
    if (!files['word/document.xml']) throw Error('无法读取 Word 正文，请另存为 DOCX 或粘贴文字。')
    const xml = new DOMParser().parseFromString(strFromU8(files['word/document.xml']), 'application/xml')
    const rows = Array.from(xml.getElementsByTagNameNS('*', 'p')).map((p) =>
      Array.from(p.getElementsByTagNameNS('*', 't'))
        .map((x) => x.textContent)
        .join(''),
    )
    return checkText(rows.join('\n'))
  }
  if (ext === 'pdf') {
    const [pdf, worker] = await Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ])
    pdf.GlobalWorkerOptions.workerSrc = worker.default
    const task = pdf.getDocument({
      data: await file.arrayBuffer(),
      useWorkerFetch: false,
      disableFontFace: true,
      useWasm: false,
    })
    try {
      const doc = await task.promise
      if (doc.numPages > 100) throw Error('PDF 超过 100 页，请截取所需页面。')
      let out = ''
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i)
        const rows = await page.getTextContent()
        for (const item of rows.items) if ('str' in item) out += item.str + (item.hasEOL ? '\n' : '')
        out += '\n'
        if (out.length > maxChars) break
      }
      return checkText(out)
    } finally {
      await task.destroy()
    }
  }
  throw Error('请选择 TXT、Markdown、DOCX 或文字版 PDF。')
}
