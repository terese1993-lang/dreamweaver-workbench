import { chromium } from 'playwright-core'
import { join } from 'node:path'
import x from './adapters/x.mjs'
import xhs from './adapters/xhs.mjs'
import dy from './adapters/dy.mjs'
import zh from './adapters/zh.mjs'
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
    throw new Pause('login', '请在独立浏览器登录后点「检测」')
  if (url.origin !== new URL(a.url).origin) stop('未进入创作页面')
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
    async visit(platform, id, mode) {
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
