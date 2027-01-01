import { createServer } from 'node:http'
import { createReadStream, createWriteStream, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, randomUUID } from 'node:crypto'
import { pipeline } from 'node:stream/promises'
import { browser } from './browser.mjs'
import { queue } from './queue.mjs'
const website = 'https://terese1993-lang.github.io'
const local = new Set(['http://127.0.0.1:4176', 'http://127.0.0.1:4186'])
const formats = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['video/mp4', 'mp4'],
  ['video/quicktime', 'mov'],
])
const token = () => randomBytes(24).toString('hex')
const reject = (message) => {
  throw Error(message)
}
export function service(root, driver = browser(root)) {
  let manager,
    code = '',
    expires = 0
  const clients = new Map()
  const server = createServer(async (req, res) => {
    const origin = req.headers.origin
    const home = local.has(origin)
    const ok = home || origin === website
    const reply = (data, status = 200) => {
      res.writeHead(status, {
        'Cache-Control': 'no-store',
        'Content-Type': 'application/json;charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(JSON.stringify(data))
    }
    if (req.headers.host !== '127.0.0.1:' + req.socket.localPort || !ok)
      return reply({ error: '拒绝跨站请求' }, 403)
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'POST')
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Weaver, X-Name')
      res.setHeader('Access-Control-Allow-Private-Network', 'true')
      return reply({})
    }
    if (req.method !== 'POST' || !req.headers['x-weaver']) return reply({ error: '请求无效' }, 403)
    try {
      const length = Number(req.headers['content-length'])
      if (!Number.isSafeInteger(length) || length <= 0) reject('请检查输入内容')
      const credential = req.headers['x-weaver']
      if (!home && req.url !== '/pair' && !(clients.get(credential) > Date.now()))
        reject('请使用本机配对码重新连接')
      if (req.url === '/media') {
        const type = req.headers['content-type'],
          ext = formats.get(type)
        if (!ext || length > 512 * 1024 * 1024) reject('请选择 512 MB 以内的 JPG、PNG、WebP、MP4 或 MOV')
        const name = decodeURIComponent(req.headers['x-name'] || '').slice(0, 240)
        const key = randomUUID() + '.' + ext
        mkdirSync(join(root, 'media'), { recursive: true })
        const path = join(root, 'media', key)
        await pipeline(req, createWriteStream(path, { flags: 'wx' }))
        writeFileSync(path + '.json', JSON.stringify({ type, name }))
        return reply({ key })
      }
      if (
        (req.url !== '/api' && req.url !== '/pair') ||
        length > 2000000 ||
        req.headers['content-type'] !== 'application/json'
      )
        reject('请求格式错误')
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const data = JSON.parse(Buffer.concat(chunks).toString())
      if (req.url === '/pair') {
        if (home) {
          code = token()
          expires = Date.now() + 120000
          return reply({ code })
        }
        if (!code || Date.now() > expires || data.code !== code) reject('配对码无效或已过期')
        code = ''
        const key = token()
        clients.set(key, Date.now() + 8 * 3600000)
        return reply({ key })
      }
      if (home && data.op === 'revoke') {
        code = ''
        clients.clear()
        return reply({ revoked: true })
      }
      manager ??= queue(root, driver)
      if (data.op === 'asset') {
        const path = manager.asset(data.id, data.key)
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        })
        await pipeline(createReadStream(path), res)
        return
      }
      return reply(await manager.action(data))
    } catch (e) {
      if (res.headersSent) return res.destroy()
      reply({
        error: /^[\u4e00-\u9fff]/.test(e.message) ? e.message : '读取或写入失败，请检查本机目录与请求格式',
      })
    }
  })
  server.on('close', () => driver.close().catch(() => {}))
  return server
}
export function startBridge(web, directory) {
  const root = directory
    ? fileURLToPath(directory)
    : fileURLToPath(new URL('../.weaver-local/', import.meta.url))
  let active
  function start() {
    if (active) return
    const s = service(root)
    active = s
    s.on('error', (e) => {
      active = null
      if (e.code !== 'EADDRINUSE') console.warn('发布桥启动失败', e.code)
    })
    s.listen(4196, '127.0.0.1', () => console.log('本机发布桥 http://127.0.0.1:4196'))
    s.unref()
  }
  start()
  web.on('request', (req) => {
    if (req.url === '/' || req.url === '/lite/') start()
  })
  web.once('close', () => active?.close())
}
