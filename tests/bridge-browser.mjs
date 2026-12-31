// All creator documents are fulfilled in this offline browser context.
// Never connect this test to a live profile or an existing bridge.
import { chromium } from 'playwright-core'
import { server } from '../preview.mjs'
import { service } from '../bridge/server.mjs'
import { browser, adapters } from '../bridge/browser.mjs'
import { mkdirSync, mkdtempSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.tmp', { recursive: true })
const root = mkdtempSync('.tmp/simulation-')
const out = process.env.EVIDENCE || root
const chrome = await chromium.launch({ channel: 'chrome' })
const sandbox = await chrome.newContext({
  offline: true,
  serviceWorkers: 'block',
  viewport: { width: 1000, height: 680 },
})
let phase = 'pause',
  attempts = 0
const pages = {}
await sandbox.exposeFunction('submitAttempt', () => attempts++)
await sandbox.route('**/*', async (route) => {
  const url = route.request().url()
  const p = Object.keys(adapters).find((p) => adapters[p].url === url)
  if (!p) return route.abort()
  pages[p] = route.request().frame().page()
  const notice = phase === 'pause' ? { x: '密码登录', dy: '请拖动滑块', zh: '', xhs: '' }[p] : ''
  const title = p === 'x' ? '' : '<input placeholder="请输入标题">'
  const editor = {
    x: 'data-testid="tweetTextarea_0"',
    xhs: 'class="tiptap"',
    dy: 'class="ProseMirror"',
    zh: 'class="public-DraftEditor-content"',
  }[p]
  const accept = p === 'dy' ? 'video/mp4' : 'image/png'
  const html = `<!doctype html><meta charset=utf-8><style>body{background:#f4f4f0;font:17px/1.5 sans-serif;padding:5% 10%;color:#2b4544}input,div{display:block;padding:12px;margin:10px 0;background:white;width:94%;font:inherit;border:1px solid #ccc;border-radius:10px}button{background:#276557;color:white;border:0;padding:10px 20px;border-radius:10px;font-size:17px}</style>
 <strong>织梦者 · 隔离测试页 / ${p}</strong><p>本地表单，网络已隔离。仅验证填入、回读和安全停靠。</p>
 <form onsubmit="submitAttempt();return false">${notice}${title}
 <div ${editor} contenteditable=true>${p === 'zh' && phase === 'pause' ? '用户旧稿' : ''}</div>
 <input type=file data-testid="fileInput" accept="${accept}" multiple onchange="document.querySelector('output').innerHTML='<img width=20 alt=预览>'">
 <output class="PostEditor preview" data-testid="attachments"></output><button onclick="submitAttempt()">发布</button></form>`
  await route.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
})
const web = server(),
  bridge = service(root, browser(root, sandbox))
const listen = (s, port) =>
  new Promise((resolve, reject) => {
    s.once('error', reject)
    s.listen(port, '127.0.0.1', resolve)
  })
const errors = []
try {
  await listen(bridge, 4196)
  await listen(web, 4186)
  const page = await chrome.newPage({ viewport: { width: 1440, height: 980 } })
  page.setDefaultTimeout(13000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const click = (n) => page.getByRole('button', { name: n, exact: true }).first().click()
  const shot = (n) => page.screenshot({ path: out + '/' + n + '.png' })
  await page.goto('http://127.0.0.1:4186/lite/')
  await click('跳过，用默认设置')
  await click('跳过引导，直接写')
  await page
    .getByLabel('推文正文', { exact: true })
    .fill('周末的阳台\n番茄苗开了第一朵花。花盆背面还有两个花苞。\n#阳台 #种植')
  await click('预览推文')
  await click('多平台分发')
  await page.getByText('本机桥已连接').waitFor()
  await click('全选')
  await click('加入队列 · 4')
  await page
    .getByText(/请先添加图片或视频/)
    .first()
    .waitFor()
  const file = page.getByLabel('添加素材', { exact: true })
  await file.setInputFiles({
    name: '花盆.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==',
      'base64',
    ),
  })
  await click('同步到已选平台')
  await page.locator('.dd-dy').click()
  await click('移除')
  await file.setInputFiles({
    name: '视频占位.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.from('fixture-file-only'),
  })
  await page.locator('.dd-xhs').click()
  await page.locator('.dd-work input').first().fill('阳台上的第一朵番茄花')
  await shot('01-四平台适配')
  await click('加入队列 · 4')
  const states = async () => page.locator('.dd-job b').allTextContents()
  const wait = async (arr) => {
    await page.waitForFunction(
      (a) =>
        JSON.stringify(Array.from(document.querySelectorAll('.dd-job b'), (e) => e.innerText)) ===
        JSON.stringify(a),
      arr,
      { timeout: 22000 },
    )
  }
  try {
    await wait(['需登录', '已填写 · 待确认', '需验证', '需检查'])
  } catch (e) {
    console.log(await page.locator('.dd-history').innerText())
    throw e
  }
  console.log('paused', await states())
  assert.equal(await pages.zh.locator('[contenteditable]').innerText(), '用户旧稿')
  for (const k of ['x', 'dy']) assert.equal(await pages[k].locator('[contenteditable]').innerText(), '')
  await shot('02-隔离暂停')
  phase = 'fill'
  await pages.dy.reload()
  page.once('dialog', (d) => d.accept())
  for (let k = 0; k < 3; k++) await click('继续')
  try {
    await wait(Array(4).fill('已填写 · 待确认'))
  } catch (e) {
    console.log(await page.locator('.dd-history').innerText())
    throw e
  }
  await shot('03-隔离待确认')
  for (const [id, p] of Object.entries(pages)) {
    const body = await p.locator('[contenteditable]').innerText()
    assert.match(body, /番茄苗/)
    assert.match(body, /#阳台 #种植/)
    assert.equal(await p.locator('input[type=file]').evaluate((e) => e.files.length), 1)
    if (id === 'xhs') assert.equal(await p.locator('input[placeholder]').inputValue(), '阳台上的第一朵番茄花')
    if (id === 'dy')
      assert.equal(await p.locator('input[type=file]').evaluate((e) => e.files[0].type), 'video/mp4')
    console.log(id, body)
  }
  await pages.xhs.screenshot({ path: out + '/04-隔离表单.png' })
  await click('标记完成')
  await page.getByText('已完成', { exact: true }).waitFor()
  assert.equal(attempts, 0)
  assert.deepEqual(errors, [])
  console.log('提交事件', attempts, '错误', errors, '记录', await states())
} finally {
  bridge.close()
  web.close()
  await chrome.close()
}
