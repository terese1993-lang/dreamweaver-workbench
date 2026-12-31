import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { execFile } from 'node:child_process'
import { pathToFileURL } from 'node:url'
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.css': 'text/css',
}
export function server() {
  return createServer(async (req, res) => {
    const path = req.url.split('?')[0].replace(/^(\/(?:lite\/)?)$/, '$1index.html')
    try {
      if (/^\/films\/(full|lite)\.mp4$/.test(path)) {
        const file = new URL('./dist' + path, import.meta.url)
        const { size } = await stat(file)
        const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
        const start = range ? Number(range[1]) : 0
        const end = Math.min(size - 1, range?.[2] ? Number(range[2]) : size - 1)
        if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
        res.writeHead(range ? 206 : 200, {
          'Content-Type': 'video/mp4',
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          ...(range ? { 'Content-Range': 'bytes ' + start + '-' + end + '/' + size } : {}),
        })
        if (req.method === 'HEAD') return res.end()
        const stream = createReadStream(file, { start, end })
        res.on('close', () => stream.destroy())
        return stream.on('error', () => res.destroy()).pipe(res)
      }
      if (
        !/^\/(lite\/(index\.html|styles\.json|hot\.json)|index\.html|guide\.json|THIRD_PARTY_NOTICES\.txt|desk\.svg|fox\.svg|(?:lite\/)?assets\/(?:recognize\.worker-)?[a-zA-Z0-9_.-]+\.(css|js|mjs|wasm|svg)|voice\/(model\.int8\.onnx|capture\.js|tokens\.txt|NOTICE\.txt|LICENSE|ONNX-LICENSE\.txt))$/.test(
          path,
        )
      )
        throw Error()
      const data = await readFile(new URL('./dist' + path, import.meta.url))
      res.writeHead(200, {
        'Content-Type': mime[extname(path)] || 'text/plain',
        'Cache-Control': /\.(wasm|onnx)$/.test(path) ? 'private, max-age=3600' : 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(data)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
}
function build(html) {
  return [...html.matchAll(/assets\/(index-[\w-]+\.(?:js|css))/g)]
    .map((m) => m[1])
    .sort()
    .join(' + ')
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.DREAMWEAVER_PORT || 4186)
  const target = await readFile(new URL('./dist/index.html', import.meta.url), 'utf8')
  const version = build(target)
  if (!version || !target.includes('<title>织梦者</title>')) throw Error('织梦者构建不完整')
  async function verify() {
    const r = await fetch(url, { signal: AbortSignal.timeout(3000), redirect: 'error' })
    const html = Buffer.from(await r.arrayBuffer()).toString('utf8')
    if (!r.ok || target !== html)
      throw Error(
        '版本不匹配。运行版 ' +
          (build(html) || '未知') +
          '，目标版 ' +
          version +
          '。请先关闭旧服务，再重新启动。',
      )
    for (const name of version.split(' + ')) {
      const online = await fetch(url + 'assets/' + name, {
        signal: AbortSignal.timeout(3000),
        redirect: 'error',
      })
      if (
        !online.ok ||
        !Buffer.from(await online.arrayBuffer()).equals(
          await readFile(new URL('./dist/assets/' + name, import.meta.url)),
        )
      )
        throw Error('资源与目标版本不符 ' + name)
    }
    console.log('织梦者 ' + version)
  }
  const web = server(),
    url = 'http://127.0.0.1:' + port + '/'
  web.on('error', async (e) => {
    if (e.code === 'EADDRINUSE') {
      try {
        await verify()
        if (process.argv.includes('--open')) execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url])
        console.log('Preview OK (already running)')
        return
      } catch (error) {
        console.error(error.message)
      }
    }
    console.error(e.code === 'EADDRINUSE' ? 'Port in use. Check the existing preview at ' + url : e.message)
    process.exitCode = 1
  })
  if (process.argv.includes('--idle')) {
    let last = Date.now()
    web.on('request', () => {
      last = Date.now()
    })
    setInterval(() => {
      if (Date.now() - last > 6 * 3600000) web.close()
    }, 60000).unref()
  }
  web.listen(port, '127.0.0.1', () => {
    console.log(url + '   Ctrl+C to stop.')
    if (process.argv.includes('--check')) {
      verify()
        .then(() => console.log('Preview OK'))
        .catch((e) => {
          console.error(e)
          process.exitCode = 1
        })
        .finally(() => web.close())
      return
    }
    if (process.argv.includes('--open')) execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url])
  })
}
