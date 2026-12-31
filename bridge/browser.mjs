import { chromium } from 'playwright-core'
import { join } from 'node:path'
import x from './adapters/x.mjs'
import xhs from './adapters/xhs.mjs'
import dy from './adapters/dy.mjs'
import zh from './adapters/zh.mjs'
import { renderCopy } from '../src/dispatch.ts'
export const adapters = { x, xhs, dy, zh }

export class Pause extends Error {
  constructor(state, message) {
    super(message)
    this.state = state
  }
}
const stop = (message) => {
  throw new Pause('error', message)
}
const visible = (page, selector) => page.locator(selector).filter({ visible: true }).first()
const loginPattern =
  /扫码登录|密码登录|短信登录|验证码登录|帐号登录|账号登录|电子邮箱或用户名|Sign in to X|Phone, email, or username|Log in to X/i
const challenge =
  /安全验证|请完成验证|拖动滑块|请按住滑块|请依次点击|请输入.{0,5}验证码|身份验证|Verify you are human|Enter your verification code|Authenticate your account/i
export async function guard(page, a) {
  const url = new URL(page.url())
  const text = (await page.locator('body').innerText({ timeout: 2500 })).slice(0, 5000)
  if (
    challenge.test(text) ||
    (await visible(
      page,
      'iframe[src*="captcha"],iframe[src*="challenge"],#captcha_container,.geetest_panel,[class*="captcha-verify"]',
    ).isVisible())
  )
    throw new Pause('verify', '请在浏览器手动完成验证，然后重新检测')
  if (![a.url, a.login].some((u) => new URL(u).origin === url.origin)) stop('离开了预期站点，已停止')
  if (
    /\/((i\/flow\/)?login|signin|i\/jf\/onboarding|passport)(\/|$)/.test(url.pathname) ||
    loginPattern.test(text)
  )
    throw new Pause('login', '请在独立浏览器登录后点「检测」，已有任务请点「继续」')
  if (url.origin !== new URL(a.url).origin) stop('未进入创作页面')
}
const norm = (s) => s.replace(/[\s\u200b]+/gu, '')
async function value(el) {
  return el.evaluate((e) => ('value' in e ? e.value : e.innerText))
}
async function until(page, a, fn, reason, ms = 15000) {
  const end = Date.now() + ms
  do {
    await guard(page, a)
    const result = await fn()
    if (result) return result
    await page.waitForTimeout(450)
  } while (Date.now() < end)
  stop(reason)
}
async function editor(page, a) {
  const body = visible(page, a.body)
  const title = a.title && visible(page, a.title)
  await until(
    page,
    a,
    async () => (await body.isVisible()) && (!title || (await title.isVisible())),
    '未识别到编辑框，请检查页面或手动填写',
    a.mediaFirst ? 90000 : 14000,
  )
  if (norm(await value(body)) || (title && norm(await value(title))))
    stop('发现已有内容，已暂停以免覆盖，请手动核对')
  return { title, body }
}
async function attach(page, a, files) {
  const video = files[0].type.startsWith('video/')
  const fileInput = async () => {
    const inputs = await page.locator(a.upload).all()
    const matching = []
    for (const input of inputs) {
      const accept = await input.getAttribute('accept')
      if (!accept || accept === '*/*' || (video ? /video|mp4|mov/i : /image|jpeg|jpg|png|webp/i).test(accept))
        matching.push(input)
    }
    return matching.length === 1 ? matching[0] : null
  }
  if (a.mediaFirst) {
    const name = video ? a.videoTab : a.imageTab
    // Only select a media-mode tab. Never click a submit control.
    const tab = page
      .locator('[role=tab],.creator-tab,[class*="tab-item"],[class*="tabItem"]')
      .filter({ hasText: new RegExp('^\\s*' + name + '\\s*$'), visible: true })
      .first()
    if ((await tab.isVisible()) && (await tab.getAttribute('aria-selected')) !== 'true') {
      await guard(page, a)
      if (await tab.evaluate((e) => !e.closest('button:not([role=tab]),a,input,form')))
        await tab.click({ timeout: 3000 })
    }
  }
  const input = await until(page, a, fileInput, '无法唯一识别对应素材入口，请在当前页手动添加')
  if (files.length > 1 && (await input.getAttribute('multiple')) === null)
    stop('当前页面只允许单个文件，请手动添加')
  const previews = page.locator(a.preview)
  const before = await previews.count()
  await guard(page, a)
  await input.setInputFiles(
    files.map((f) => f.path),
    { timeout: 60000 },
  )
  if (!a.mediaFirst)
    await until(
      page,
      a,
      async () => (await previews.count()) >= before + files.length,
      '未检测到素材预览，请在平台检查上传结果',
      45000,
    )
}
export async function fill(page, a, job) {
  if (a.mediaFirst) {
    const existing = visible(page, a.body)
    const title = visible(page, a.title)
    if (
      ((await existing.isVisible()) && norm(await value(existing))) ||
      ((await title.isVisible()) && norm(await value(title)))
    )
      stop('检测到已有草稿，未添加素材')
    await attach(page, a, job.files)
  }
  const { title, body } = await editor(page, a)
  const text = renderCopy(job.platform, job, !title)
  if (title) {
    await guard(page, a)
    await title.fill(job.title, { timeout: 4500 })
  }
  await guard(page, a)
  if (norm(await value(body))) stop('编辑器恢复了旧稿，已停止')
  await guard(page, a)
  await body.fill(text, { timeout: 5000 })
  await page.waitForTimeout(600)
  await guard(page, a)
  if (!a.mediaFirst && job.files.length) await attach(page, a, job.files)
  await guard(page, a)
  if (norm(await value(body)) !== norm(text) || (title && norm(await value(title)) !== norm(job.title)))
    stop('平台回读和稿件不一致，请检查截断或排版')
  if (/上传失败|格式不支持|文件过大/.test(await page.locator('body').innerText()))
    stop('平台提示素材异常，请手动检查')
}
export function browser(root, context) {
  let current = context && Promise.resolve(context)
  const tabs = new Map()
  async function open() {
    if (!current)
      current = (async () => {
        const opts = {
          headless: false,
          acceptDownloads: false,
          locale: 'zh-CN',
          args: ['--disable-sync', '--disable-background-networking'],
        }
        const path = join(root, 'profile')
        let context
        try {
          context = await chromium.launchPersistentContext(path, { ...opts, channel: 'chrome' })
        } catch {
          context = await chromium.launchPersistentContext(path, { ...opts, channel: 'msedge' })
        }
        context.on('close', () => {
          current = null
          tabs.clear()
        })
        return context
      })().catch(() => {
        current = null
        stop('请检查 Chrome 或 Edge 是否可用，独立浏览器是否被占用')
      })
    return current
  }
  return {
    async focus(id) {
      const page = tabs.get(id)
      if (!page || page.isClosed()) stop('原标签页已关闭，需重新检查或手动处理')
      await page.bringToFront()
    },
    async visit(platform, id, mode, job) {
      const a = adapters[platform]
      const context = await open()
      const old = tabs.get(id)
      if (old && !old.isClosed()) {
        await old.bringToFront()
        // Recheck a challenge before resuming. A completed sign-in may redirect
        // to another platform subdomain, so always probe a fresh creator URL.
        await guard(old, a).catch((e) => {
          if (e.state === 'verify' || (mode === 'login' && e.state === 'login')) throw e
        })
      }
      const page = await context.newPage()
      tabs.set(id, page)
      page.setDefaultTimeout(4000)
      await page.bringToFront()
      try {
        const r = await page.goto(a.url, { waitUntil: 'domcontentloaded', timeout: 32000 })
        if (!r?.ok()) {
          await guard(page, a)
          stop('创作页返回异常，请检查网络或站点访问权限')
        }
        await until(
          page,
          a,
          async () =>
            (await visible(page, a.body).isVisible()) ||
            (a.mediaFirst && (await page.locator(a.upload).count()) > 0),
          '无法确认登录状态，请检查创作页',
        )
        if (job) await fill(page, a, job)
      } catch (e) {
        if (mode === 'login' && e.state === 'login' && page.url() === a.url && platform === 'x')
          await page.goto(a.login, { waitUntil: 'domcontentloaded', timeout: 20000 })
        throw e
      }
    },
    async close() {
      if (current) await (await current).close()
    },
  }
}
