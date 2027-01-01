import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { ids } from '../src/dispatch.ts'
import { reminderTime, summarize } from '../src/reminders.ts'
import { Pause } from './browser.mjs'
const fail = (message) => {
  throw Error(message)
}
const valid = (p) => ids.includes(p) || fail('未知平台')
const string = (s, limit) => (typeof s === 'string' && s.length <= limit ? s : fail('稿件格式或长度异常'))
const fileKey = (k) => typeof k === 'string' && /^[a-f0-9-]{36}\.(png|jpg|webp|mp4|mov)$/.test(k)
export function queue(root, driver) {
  mkdirSync(root, { recursive: true })
  const file = join(root, 'drafts.json')
  const old = join(root, 'queue.json')
  const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
  // Old work items are passive snapshots. Never resume their automation.
  let drafts = existsSync(file)
    ? read(file)
    : existsSync(old)
      ? read(old).map(({ id, platform, title, body, tags, files, state, created }) => ({
          id,
          platform,
          title,
          body,
          tags,
          created,
          files: files.filter((f) => fileKey(f.key)).map(({ key, name, type }) => ({ key, name, type })),
          done: state === 'done',
          remindAt: null,
          legacy: true,
        }))
      : []
  function commit(next) {
    writeFileSync(file + '.tmp', JSON.stringify(next))
    renameSync(file + '.tmp', file)
    drafts = next
  }
  const accounts = Object.fromEntries(ids.map((id) => [id, { state: 'unknown', message: '尚未检测' }]))
  const status = () => ({ mode: 'drafts', accounts, drafts: drafts.map(summarize) })
  const find = (id) => drafts.find((d) => d.id === id) || fail('找不到草稿')
  async function check(platform, mode) {
    const account = accounts[platform]
    if (account.state === 'checking') return
    Object.assign(account, { state: 'checking', message: '正在检测' })
    try {
      await driver.visit(platform, platform, mode)
      Object.assign(account, { state: 'online', message: '已识别创作页' })
    } catch (e) {
      Object.assign(
        account,
        e instanceof Pause
          ? { state: e.state, message: e.message }
          : { state: 'error', message: '无法确认登录状态，请检查网络和窗口' },
      )
    }
    account.time = new Date().toISOString()
  }
  return {
    status,
    asset(id, key) {
      const f = find(id).files.find((f) => f.key === key)
      if (!f || !fileKey(key)) fail('找不到附件')
      const path = join(root, 'media', key)
      if (!existsSync(path)) fail('本机附件不存在')
      return path
    },
    async action({ op, platform, id, items, remindAt }) {
      switch (op) {
        case 'status':
          return status()
        case 'login':
        case 'check':
          valid(platform)
          void check(platform, op)
          break
        case 'read':
          return { draft: find(id) }
        case 'saveDrafts': {
          if (!Array.isArray(items) || !items.length || items.length > ids.length) fail('请选择平台')
          const seen = new Set()
          const next = items.map((item) => {
            const p = item.platform
            valid(p)
            if (seen.has(p)) fail('平台重复')
            seen.add(p)
            const title = string(item.title, 500),
              body = string(item.body, 100000),
              tags = string(item.tags, 1500)
            if (!body.trim() && !title.trim()) fail('请填写标题或正文')
            if (!Array.isArray(item.files) || item.files.length > 9) fail('每版最多预存九个附件')
            const files = item.files.map((key) => {
              if (!fileKey(key)) fail('素材编号无效')
              const meta = join(root, 'media', key + '.json')
              if (!existsSync(meta) || !existsSync(join(root, 'media', key))) fail('请重新选择素材')
              const { name, type } = read(meta)
              return { key, name, type }
            })
            return {
              id: randomUUID(),
              platform: p,
              title,
              body,
              tags,
              files,
              done: false,
              remindAt: reminderTime(item.remindAt),
              created: new Date().toISOString(),
            }
          })
          commit([...next, ...drafts])
          break
        }
        case 'reschedule':
        case 'done':
        case 'reopen': {
          const draft = find(id)
          if (draft.done && op === 'reschedule') fail('请先移回草稿箱')
          const updated = {
            ...draft,
            done: op === 'done',
            remindAt: op === 'reschedule' ? reminderTime(remindAt) : null,
          }
          commit(drafts.map((d) => (d === draft ? updated : d)))
          break
        }
        default:
          fail('仅支持草稿预存和提醒，请刷新工作台')
      }
      return status()
    },
  }
}
