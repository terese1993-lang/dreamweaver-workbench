import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { server } from '../preview.mjs'

const web = server()
await new Promise((resolve) => web.listen(0, '127.0.0.1', resolve))
const url = 'http://127.0.0.1:' + web.address().port + '/'
const errors = []
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-gpu', '--disable-background-networking', '--disable-sync', '--disable-crash-reporter'],
  })
  const page = await browser.newPage({ viewport: { width: 1440, height: 948 }, reducedMotion: 'reduce' })
  page.setDefaultTimeout(6000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const request = route.request().url()
    if (request.startsWith(url) || /^(blob|data):/.test(request)) return route.continue()
    errors.push(request)
    return route.abort()
  })
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const shot = async (name) => {
    if (!process.argv.includes('--screenshots')) return
    await page.mouse.move(0, 0)
    await page.evaluate(() => document.activeElement?.blur())
    await page.waitForTimeout(400)
    await page.screenshot({ path: 'docs/images/' + name + '.png', animations: 'disabled' })
  }
  await page.goto(url)
  await click('全部选择')
  await click('进入工作台')
  await click('X 推文')
  const quick = page.getByLabel('随手记', { exact: true })
  assert.equal(await quick.inputValue(), '')
  await shot('writing-light')
  const note = '修车师傅把内胎按进水盆。我刚指给他看，另一头又冒出一串气泡。'
  await quick.fill(note)
  await click('收入灵感库')
  await page.getByText('今天已收 1 条').waitFor()
  await page.reload()
  await page.getByRole('button', { name: /普通人的灵感库/ }).click()
  await page.getByText(note, { exact: true }).first().waitFor()
  await click('发前体检')
  const body = '我终于学会补车胎了！\n先把内胎打足气，放到水里找漏气的地方。小气泡一冒头，我赶紧捏住那一截，拿出来才发现忘了准备笔。\n照着这三步做，所有人都能一次补好。'
  const editor = page.getByLabel('体检原文', { exact: true })
  await editor.fill(body)
  await click('开始体检')
  await page.getByText('已检查全文').waitFor()
  assert.equal(await page.locator('.review-flow li').count(), 3)
  await click('切换到深色模式')
  await page.waitForTimeout(1600)
  await shot('review-dark')
  await click('优化建议')
  assert.equal(await editor.inputValue(), body)
  await click('算法规则库')
  await click('看大白话总结')
  await page.locator('#plain-rules').waitFor()
  await click('接入我的 Agent')
  await page.getByText(/当前使用手动接力/).waitFor()
  await click('关闭设置')
  assert.deepEqual(errors, [])
  console.log('Chrome ' + browser.version() + ' 通过本地保存、灵感库、三段体检、主题、规则摘要和 Agent 设置检查。')
} finally {
  await browser?.close()
  web.close()
}
