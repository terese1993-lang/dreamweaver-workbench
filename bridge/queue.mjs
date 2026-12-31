import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { ids, mediaIssue } from '../src/dispatch.ts'
import { Pause } from './browser.mjs'
const now = () => new Date().toISOString()
const fail = (s) => {
  throw new Error(s)
}
const valid = (p) => ids.includes(p) || fail('未知平台')
const string = (s, limit) =>
  typeof s === 'string' && s.length <= limit ? s.trim() : fail('稿件格式或长度异常')
export function queue(root, driver) {
  mkdirSync(root, { recursive: true })
  const file = join(root, 'queue.json')
  const jobs = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []
  const accounts = Object.fromEntries(ids.map((id) => [id, { state: 'unknown', message: '尚未检测' }]))
  const pending = []
  const save = () => {
    writeFileSync(file + '.tmp', JSON.stringify(jobs))
    renameSync(file + '.tmp', file)
  }
  let working = false,
    fault = ''
  for (const j of jobs)
    if (['queued', 'running', 'ready'].includes(j.state)) {
      j.state = 'error'
      j.message = '服务曾重启，请先核对站内草稿。不会自动重填'
    }
  function status() {
    return {
      accounts,
      jobs: jobs.map(({ id, platform, title, body, created, state, message, files }) => ({
        id,
        platform,
        summary: title || [...body].slice(0, 32).join(''),
        created,
        state,
        message,
        files: files.map((f) => f.name),
      })),
      fault,
    }
  }
  async function pump() {
    if (working || fault) return
    working = true
    try {
      while (pending.length) {
        const { platform, job, mode } = pending.shift()
        const account = accounts[platform]
        if (job) {
          job.state = 'running'
          job.message = '检查登录和创作页'
          save()
        }
        Object.assign(account, { state: 'checking', message: '正在检测' })
        try {
          await driver.visit(platform, job?.id || platform, mode, job)
          Object.assign(account, { state: 'online', message: '已识别创作页' })
          if (job)
            Object.assign(job, {
              state: 'ready',
              message: '已回读文案，请在平台核对账号、素材和排版，手动决定是否发布',
            })
        } catch (e) {
          const state = e instanceof Pause ? e.state : 'error'
          const message = e instanceof Pause ? e.message : '页面加载或操作中断，请检查网络、窗口或站点布局'
          Object.assign(account, { state, message })
          if (job) Object.assign(job, { state, message })
        }
        account.time = now()
        if (job) save()
      }
    } catch {
      fault = '本机队列写入失败，请检查磁盘并重启'
    } finally {
      working = false
    }
  }
  const run = () => setImmediate(pump)
  return {
    status,
    async action(data) {
      if (fault) fail(fault)
      const { op, platform, id } = data
      if (op === 'status') return status()
      if (op === 'check' || op === 'login') {
        valid(platform)
        if (accounts[platform].state !== 'checking') {
          accounts[platform] = { state: 'checking', message: '等待检测' }
          pending.push({ platform, mode: op })
          run()
        }
      } else if (op === 'enqueue') {
        if (!Array.isArray(data.items) || !data.items.length || data.items.length > ids.length)
          fail('请选择平台')
        const seen = new Set()
        const next = data.items.map((item) => {
          const p = item.platform
          valid(p)
          if (seen.has(p)) fail('平台重复')
          seen.add(p)
          const title = string(item.title, 200),
            body = string(item.body, 100000),
            tags = string(item.tags, 1500)
          if (!body || (!title && p !== 'x')) fail('请补齐标题和正文')
          if (!Array.isArray(item.files) || item.files.length > 9) fail('附件列表异常')
          const files = item.files.map((key) => {
            if (typeof key !== 'string' || !/^([a-f0-9-]{36})\.(png|jpg|webp|mp4|mov)$/.test(key))
              fail('素材编号无效')
            const meta = join(root, 'media', key + '.json')
            if (!existsSync(meta) || !existsSync(join(root, 'media', key))) fail('请重新选择素材')
            const { name, type } = JSON.parse(readFileSync(meta, 'utf8'))
            return { key, name, type, path: join(root, 'media', key) }
          })
          const issue = mediaIssue(
            p,
            files.map((f) => f.type),
          )
          if (issue) fail(issue)
          return {
            id: randomUUID(),
            platform: p,
            title,
            body,
            tags,
            files,
            state: 'queued',
            message: '等待处理',
            created: now(),
          }
        })
        jobs.unshift(...next)
        try {
          save()
        } catch {
          jobs.splice(0, next.length)
          fail('无法写入队列')
        }
        for (const job of next) pending.push({ platform: job.platform, job })
        run()
      } else {
        const job = jobs.find((j) => j.id === id)
        if (!job) fail('找不到任务')
        if (op === 'focus') {
          try {
            await driver.focus(id)
          } catch {
            fail('找不到原标签页，请检查独立浏览器')
          }
        } else if (op === 'retry' && ['error', 'login', 'verify'].includes(job.state)) {
          job.state = 'queued'
          job.message = '等待重新处理'
          save()
          pending.push({ job, platform: job.platform })
          run()
        } else if (op === 'done' && ['ready', 'error', 'verify', 'login'].includes(job.state)) {
          job.state = 'done'
          job.message = '用户标记完成，未核实公开发布状态'
          save()
        } else fail('当前状态不支持该操作')
      }
      return status()
    },
  }
}
