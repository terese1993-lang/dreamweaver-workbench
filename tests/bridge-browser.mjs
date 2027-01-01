// Isolated draft store. No real accounts, services or external publishing.
import { chromium } from 'playwright-core'
import { server } from '../preview.mjs'
import { service } from '../bridge/server.mjs'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

mkdirSync('.tmp', { recursive: true })
const root = mkdtempSync('.tmp/drafts-')
const out = process.env.EVIDENCE || root
mkdirSync(out, { recursive: true })
const attempts = [],
  errors = []
const web = server(),
  bridge = service(root, {
    async visit() {
      attempts.push('visit')
    },
    async close() {},
  })
const listen = (s, port) =>
  new Promise((resolve, reject) => {
    s.once('error', reject)
    s.listen(port, '127.0.0.1', resolve)
  })
const live = process.argv.includes('--live')
const chrome = await chromium.launch({ channel: 'chrome' })
try {
  if (!live) {
    await listen(bridge, 4196)
    await listen(web, 4186)
  }
  for (const lite of [false, true]) {
    const phone = lite
    const ctx = await chrome.newContext({
      viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 990 },
      hasTouch: phone,
      isMobile: phone,
    })
    const base = live ? 'https://terese1993-lang.github.io/dreamweaver-workbench/' : 'http://127.0.0.1:4186/'
    const page = await ctx.newPage()
    page.setDefaultTimeout(live ? 22000 : 7000)
    await page.clock.install()
    await page.addInitScript(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        value: async (t) => {
          window.clip = t
        },
      })
    })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 160))
    })
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + r.url())
    })
    await ctx.route('**/*', async (route) => {
      const r = route.request()
      if (r.url().startsWith(base) || /^(blob|data):/.test(r.url())) return route.continue()
      if (!live && r.url().startsWith('http://127.0.0.1:4196/')) {
        if (
          r.url().endsWith('/api') &&
          r.method() === 'POST' &&
          !['status', 'asset', 'read', 'saveDrafts', 'reschedule', 'done', 'reopen'].includes(
            r.postDataJSON().op,
          )
        )
          attempts.push(r.postDataJSON().op)
        return route.continue()
      }
      attempts.push(r.url())
      return route.abort()
    })
    const button = (name, scope = page) =>
      scope.getByRole('button', { name, exact: typeof name === 'string' }).first()
    const click = (n, s) => button(n, s).click()
    const shot = async (n) => {
      await page.mouse.move(0, 0)
      await page.screenshot({ path: out + '/' + (lite ? 'lite-' : 'full-') + n + '.png' })
      const w = await page.evaluate(() =>
        Math.max(
          document.documentElement.scrollWidth,
          ...Array.from(
            document.querySelectorAll('.dd-scroll,.dw-dist'),
            (e) => e.scrollWidth - e.clientWidth + innerWidth,
          ),
        ),
      )
      assert.ok(w <= (lite ? 390 : 1440) + 1, 'overflow ' + w)
    }
    try {
      await page.goto(base + (lite ? 'lite/' : ''))
      if (lite) {
        await click('跳过，用默认设置')
        await click('跳过引导，直接写')
        await page.getByLabel('推文正文', { exact: true }).fill('阳台番茄开花了\n今天发现了第一朵花。\n#种植')
        await click('预览推文')
        await click('预存草稿')
      } else {
        await click('全部选择')
        await click('进入工作台')
        await click('发前体检')
        await page
          .getByLabel('体检原文', { exact: true })
          .fill('周末的阳台\n番茄开了第一朵花。花盆背面还有两个花苞。\n#阳台 #种植')
        await click('发布中心')
      }
      if (!live) await page.getByText('本机桥已连接').waitFor()
      await page.evaluate(() => {
        window.notices = []
        window.Notification = class {
          static permission = 'default'
          static async requestPermission() {
            this.permission = 'granted'
            return 'granted'
          }
          constructor(title, options) {
            window.notices.push({ title, ...options })
          }
        }
      })
      const initial = await page.locator('.dd-body').inputValue()
      assert.ok(initial.includes('番茄'))
      await click('全选')
      await page.locator('.dd-xhs').click()
      await page
        .getByLabel('添加素材', { exact: true })
        .setInputFiles({
          name: '番茄.png',
          mimeType: 'image/png',
          buffer: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==',
            'base64',
          ),
        })
      const time = page.getByLabel('分发提醒时间')
      await time.fill('2020-01-01T10:00')
      await click('预存草稿 · 4')
      await page.getByText(/请选择将来的提醒时间/).waitFor()
      await click('30 分钟后')
      const value = await time.inputValue()
      assert.ok(value.length === 16)
      await shot('01-预存')
      await click('预存草稿 · 4')
      await page.getByText(/已预存 4 篇草稿/).waitFor()
      const cards = page.locator('.dd-job')
      const count = live || !lite ? 4 : 8
      assert.equal(await cards.count(), count)
      const xhs = cards.filter({ hasText: '小红书' }).filter({ hasText: '已设提醒' }).first()
      await click('查看全文', xhs)
      assert.match(await xhs.locator('.dd-copy').innerText(), /#种植/)
      await click('复制文案', xhs)
      await page.waitForFunction(() => window.clip?.includes('#种植'))
      for (const [name, ext] of [
        ['导出日历', 'ics'],
        ['番茄.png', 'png'],
      ]) {
        const [download] = await Promise.all([page.waitForEvent('download'), click(name, xhs)])
        const buf = readFileSync(await download.path())
        if (ext === 'ics') {
          assert.match(buf.toString(), /BEGIN:VALARM/)
          assert.doesNotMatch(buf.toString(), /番茄/)
        } else assert.equal(buf[1], 80)
      }
      await click('取消提醒', xhs)
      await page.getByText('提醒已取消，草稿仍保留').waitFor()
      const draft = cards.filter({ hasText: '小红书' }).filter({ hasText: '已预存' }).first()
      await draft.locator('input').fill(value)
      await click('保存时间', draft)
      await page.getByText('提醒已更新').waitFor()
      await click('开启桌面通知')
      await page.getByText('关闭桌面通知').waitFor()
      await click('关闭发布中心')
      await page.clock.fastForward(32 * 60000)
      await page.locator('.dw-alert').waitFor()
      await shot('02-到点')
      const notices = await page.evaluate(() => window.notices)
      assert.equal(notices.length, 1)
      assert.doesNotMatch(notices[0].body, /番茄/)
      console.log('模拟通知回调', notices[0].body)
      await page.reload()
      await page.locator('.dw-alert').waitFor()
      await page.locator('.dw-alert').click()
      await page.locator('.dd-job[data-due=true]').first().waitFor()
      assert.equal(await cards.count(), count)
      await shot('03-补提醒')
      const first = cards.first()
      await click('10 分钟后提醒', first)
      await page.getByText('提醒已更新').waitFor()
      assert.equal(await page.locator('.dd-job[data-due=true]').count(), 3)
      for (let i = 0; i < 4; i++) {
        await click('标记已分发')
        await page.waitForFunction(
          (n) =>
            Array.from(document.querySelectorAll('.dd-job b')).filter((e) => e.innerText === '已完成')
              .length === n,
          count - 3 + i,
        )
      }
      await click('关闭发布中心')
      assert.equal(await page.locator('.dw-alert').count(), 0)
      assert.equal(ctx.pages().length, 1)
      console.log(
        lite ? '极简版' : '全功能版',
        '预存、附件、日历、时间校验、取消、改期、到点、重载补提醒、延后和手动标记通过',
      )
    } catch (e) {
      console.log((await page.locator('body').innerText()).slice(-580))
      await page.screenshot({ path: out + '/error.png' })
      throw e
    } finally {
      await ctx.close()
    }
  }
  assert.deepEqual(attempts, [])
  assert.deepEqual(errors, [])
} finally {
  console.log('外站请求或平台调用', attempts, '错误', errors)
  if (!live) {
    bridge.close()
    web.close()
  }
  await chrome.close()
}
