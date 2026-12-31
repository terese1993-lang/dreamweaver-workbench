import { chromium } from 'playwright-core'
import { server } from '../preview.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const web = server()
await new Promise((done) => web.listen(0, '127.0.0.1', done))
const live = process.argv.includes('--live')
const url = live
  ? 'https://terese1993-lang.github.io/dreamweaver-workbench/'
  : 'http://127.0.0.1:' + web.address().port + '/'
const out = process.env.EVIDENCE
if (out) fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-background-networking', '--disable-sync'],
})
const errors = []
try {
  for (const width of [1440, 390, 320]) {
    const phone = width < 500
    const ctx = await browser.newContext({
      viewport: { width, height: phone ? 844 : 990 },
      hasTouch: phone,
      isMobile: phone,
    })
    const p = await ctx.newPage()
    p.setDefaultTimeout(live ? 24000 : 6500)
    const btn = (name) => p.getByRole('button', { name, exact: true }).first()
    const field = (name) => p.getByLabel(name, { exact: true }).first()
    const tap = async (l) => (phone ? l.tap() : l.click())
    const click = async (name) => tap(btn(name))
    const db = () => p.evaluate(() => JSON.parse(localStorage['dreamweaver.public.v1']))
    const back = () => click('返回工作台选择')
    let films = 0
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('request', (r) => {
      if (r.url().includes('.mp4')) films++
    })
    p.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + r.url())
    })
    async function shot(name) {
      await p.waitForTimeout(310)
      const w = await p.evaluate(() =>
        Math.max(
          document.documentElement.scrollWidth,
          ...Array.from(document.querySelectorAll('dialog[open]')).map(
            (d) => d.scrollWidth - d.clientWidth + innerWidth,
          ),
        ),
      )
      if (out) await p.screenshot({ path: out + '/' + width + '-' + name + '.png' })
      assert(w <= width + 1, name + ' ' + width + ' overflow ' + w)
    }
    try {
      for (const ver of ['full', 'lite']) {
        const lite = ver === 'lite'
        const before = films
        await p.goto(url + (lite ? 'lite/' : ''))
        await btn('影片介绍').waitFor()
        await shot(ver + '-start')
        assert.equal(films, before)
        await field('切换配色').selectOption('song')
        await click(lite ? '切换深色' : '切换到深色模式')
        await p.reload()
        await p.waitForFunction(
          () =>
            document.documentElement.dataset.palette === 'song' &&
            document.documentElement.dataset.theme === 'dark',
        )
        const now = Date.now()
        await click('影片介绍')
        const video = p.locator('video')
        await p.waitForFunction(() => document.querySelector('video')?.readyState >= 2)
        const meta = await video.evaluate((v) => [
          v.duration,
          v.videoWidth,
          v.videoHeight,
          v.controls,
          v.currentSrc,
        ])
        console.log(width, ver, 'first frame', Date.now() - now, 'ms', meta)
        assert(meta[4].endsWith('/films/' + ver + '.mp4') && meta[3] && meta[1] === 1280 && meta[2] === 720)
        assert(Math.abs(meta[0] - (lite ? 43.3 : 94.53)) < 0.12)
        await tap(p.locator('.film-chapters button').first())
        await p.waitForFunction(() => document.querySelector('video').currentTime > 0.2)
        await video.evaluate((v) => v.pause())
        const chapter = lite ? 7 : 30
        await tap(p.locator('.film-chapters button').nth(lite ? 1 : 2))
        await p.waitForFunction((t) => document.querySelector('video').currentTime >= t + 0.1, chapter)
        await video.evaluate((v) => {
          v.pause()
          v.currentTime += 2.1
        })
        await p.waitForFunction(() => !document.querySelector('video').seeking)
        assert(
          await video.evaluate(
            (v) => v.paused && v.seekable.length > 0 && v.getVideoPlaybackQuality().totalVideoFrames > 0,
          ),
        )
        await shot(ver + '-film')
        await click('关闭影片')
        assert.equal(await video.count(), 0)
        await click(lite ? '切换浅色' : '切换到浅色模式')
        if (lite) {
          await click('跳过，用默认设置')
          await click('跳过引导，直接写')
          await field('推文正文').fill('只在极简版')
          await shot('lite-write')
          continue
        }
        await click('全部选择')
        await click('进入工作台')
        await shot('hub')
        await click('剧本')
        await tap(p.locator('.extra-formats summary'))
        await click('加入游戏剧本模板')
        assert.match(await field('剧本草稿').inputValue(), /跳转节点/)
        await click('加入自媒体提纲模板')
        assert.match(await field('剧本草稿').inputValue(), /跳转节点[\s\S]*目标读者/)
        await back()
        await click('灵感库')
        await p.evaluate(() => {
          Object.defineProperty(navigator.clipboard, 'read', {
            configurable: true,
            value: async () => [
              new ClipboardItem({
                'text/plain': new Blob(['窗台 https://example.org/garden'], { type: 'text/plain' }),
              }),
            ],
          })
        })
        await click('导入剪贴板截图或链接')
        await p.locator('.note-source').first().waitFor()
        await p.evaluate(async () => {
          const canvas = document.createElement('canvas')
          const g = canvas.getContext('2d')
          g.fillStyle = '#255554'
          g.fillRect(0, 0, 300, 150)
          g.fillStyle = '#fff'
          g.font = '25px sans-serif'
          g.fillText('窗台上的小花', 26, 84)
          const blob = await new Promise((r) => canvas.toBlob(r))
          Object.defineProperty(navigator.clipboard, 'read', {
            configurable: true,
            value: async () => [new ClipboardItem({ 'image/png': blob })],
          })
        })
        await click('导入剪贴板截图或链接')
        await field('素材原话').fill('窗台的花开了')
        await click('保存灵感')
        await field('收藏链接').fill('小花图鉴 https://example.org/flowers')
        await click('收藏链接')
        await p.reload()
        await click('思维导图')
        await p.locator('.mind-node img').waitFor()
        await tap(p.locator('.mind-node button').filter({ hasText: '窗台的花开了' }))
        await tap(p.locator('.mind-center .snapshot'))
        await p.getByAltText('灵感大图').waitFor()
        await p.keyboard.press('Escape')
        await tap(p.locator('.mind-center input'))
        await tap(p.locator('.mind-node input').first())
        await p
          .locator('.mind-map')
          .evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
        await shot('mind')
        await click('带入推文')
        assert.equal((await db()).flow.refs.length, 2)
        await tap(p.locator('.guide-link'))
        await click('没想好？聊聊今天')
        await field('我的回答').fill('看见小花')
        await click('接着聊')
        await click('用回答作话题')
        await field('推文正文').fill('全功能版正文')
        await click('预览推文')
        await click('送到推文工作台继续编辑')
        assert.equal(await field('试写草稿').inputValue(), '全功能版正文')
        assert.equal((await db()).history[0].refs.length, 2)
        assert((await db()).history.some((h) => h.draft.includes('游戏剧本')))
        await shot('handoff')
        await back()
        await click('商单制作')
        await click('试用示例')
        await click('一键制作')
        await btn('导出预审稿').waitFor()
        await back()
        await click('小说')
        await field('我的回答').fill('窗台上的花开了。')
        await back()
        await click('节奏与复盘')
        await p.locator('article h1').first().waitFor()
        await back()
        await click('数据备份')
        await btn('导出 JSON').waitFor()
        await back()
        await click('算法规则库')
        await click('看大白话总结')
        await p.locator('#plain-rules').waitFor()
        if (width === 1440 && process.argv.includes('--rules')) {
          await p.locator('.rule-source input[type=checkbox]').check()
          await p.waitForFunction(() =>
            /已核对字段|未能|超时|现有版本|保留|缺失/.test(
              document.querySelector('.rule-source [role=status]').textContent,
            ),
          )
          console.log('rules:', await p.locator('.rule-source [role=status]').innerText())
          await shot('rules')
        }
      }
      await p.goto(url)
      await tap(p.locator('.guided-start'))
      await p.locator('nav').waitFor()
      await click('返回修改')
      assert.equal(await field('推文正文').inputValue(), '全功能版正文')
      await click('选对标')
      await shot('guided')
      if (!live && width === 390) {
        await p.route('**/films/*.mp4', (r) => r.abort())
        await click('影片介绍')
        await p.locator('.film-error').waitFor()
        await p.unroute('**/films/*.mp4')
        await click('重新加载')
        await p.waitForFunction(() => document.querySelector('video')?.readyState >= 2)
        await p.keyboard.press('Escape')
        await p.locator('video').waitFor({ state: 'detached' })
      }
      console.log(width, 'OK')
    } catch (e) {
      if (out) await p.screenshot({ path: out + '/error.png' })
      console.log((await p.locator('body').innerText()).slice(-510))
      throw e
    } finally {
      await ctx.close()
    }
  }
  assert.deepEqual(errors, [])
} finally {
  console.log(errors)
  await browser.close()
  web.close()
}
