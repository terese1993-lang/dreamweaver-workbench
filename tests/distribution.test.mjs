import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { adapt, ids, renderCopy, mediaIssue } from '../src/dispatch.ts'
import { service } from '../bridge/server.mjs'
import { queue } from '../bridge/queue.mjs'
import { calendar, due, reminderTime } from '../src/reminders.ts'
import { writeFileSync, readFileSync } from 'node:fs'

function tmp() {
  mkdirSync('.tmp', { recursive: true })
  return mkdtempSync('.tmp/distribution-')
}
test('四版保留正文、剥离末尾标签、X 保留第一行', () => {
  const source = '阳台日记\n开了第一朵花。还有两个花苞。\n#阳台 #种花'
  for (const p of ids) {
    const copy = adapt(source, p)
    assert.equal(copy.tags, '#阳台 #种花')
    assert.equal(copy.title, p === 'x' ? '' : '阳台日记')
    assert.equal(renderCopy(p, copy).replace(/\s/g, ''), source.replace(/\s/g, ''))
  }
  assert.ok(mediaIssue('xhs', []))
  assert.ok(mediaIssue('zh', ['video/mp4']))
  assert.ok(mediaIssue('dy', ['video/mp4', 'image/png']))
  assert.equal(mediaIssue('dy', ['video/mp4']), '')
})
test('四平台均可预存纯文字，时间到了只提醒，重启、完成和取消均不会驱动浏览器', async () => {
  const dir = tmp()
  const calls = []
  const driver = {
    async visit(...args) {
      calls.push(args)
    },
  }
  const q = queue(dir, driver)
  const remindAt = Date.now() + 600000
  const items = ids.map((platform) => ({
    platform,
    body: '不外发的素材',
    tags: '#测试',
    title: '标题',
    files: [],
    remindAt,
  }))
  for (const op of ['publish', 'retry', 'enqueue', 'focus', 'fill', 'schedule'])
    await assert.rejects(q.action({ op, items }))
  for (const patch of [
    { files: ['../../bad.jpg'] },
    { remindAt: '2030' },
    { remindAt: 0 },
    { platform: 'unknown' },
  ]) {
    await assert.rejects(q.action({ op: 'saveDrafts', items: [items[0], { ...items[1], ...patch }] }))
  }
  assert.deepEqual(q.status().drafts, [])
  const { drafts } = await q.action({ op: 'saveDrafts', items })
  assert.equal(drafts.length, 4)
  const d = drafts[0],
    id = d.id
  assert.equal(due(d, remindAt - 1), false)
  assert.equal(due(d, remindAt), true)
  assert.equal(due(d, remindAt + 1), true)
  assert.throws(() => reminderTime(remindAt, remindAt))
  assert.match(calendar(d), /BEGIN:VALARM/)
  assert.doesNotMatch(calendar(d), /不外发|测试|标题/)
  await q.action({ op: 'reschedule', id, remindAt: null })
  assert.equal(q.status().drafts[0].remindAt, null)
  assert.equal((await q.action({ op: 'read', id })).draft.body, '不外发的素材')
  await q.action({ op: 'reschedule', id, remindAt })
  await q.action({ op: 'done', id })
  assert.equal(q.status().drafts[0].done, true)
  const next = queue(dir, driver)
  await next.action({ op: 'reopen', id })
  assert.equal(next.status().drafts[0].remindAt, null)
  await new Promise(setImmediate)
  assert.deepEqual(calls, [])
})
test('旧任务作为静态草稿读取，保留旧文件，不恢复自动化', async () => {
  const dir = tmp()
  const old = JSON.stringify(
    ['queued', 'running', 'ready', 'login', 'verify', 'error', 'done'].map((state, i) => ({
      state,
      id: String(i),
      platform: 'x',
      body: '原稿',
      tags: '',
      title: '',
      files: [],
    })),
  )
  writeFileSync(dir + '/queue.json', old)
  const q = queue(dir, {})
  assert.equal(q.status().drafts.filter((d) => d.done).length, 1)
  assert.ok(q.status().drafts.every((d) => d.legacy && !d.remindAt))
  await assert.rejects(q.action({ op: 'retry', id: '0' }))
  await q.action({ op: 'done', id: '0' })
  assert.equal(readFileSync(dir + '/queue.json', 'utf8'), old)
  assert.equal(queue(dir, {}).status().drafts.length, 7)
})
test('桥只接受可信来源，网页配对码单次有效，可撤销', async () => {
  const s = service(tmp())
  await new Promise((done) => s.listen(0, '127.0.0.1', done))
  const local = 'http://127.0.0.1:4176',
    web = 'https://terese1993-lang.github.io'
  async function send(origin, path = '/api', data = { op: 'status' }, key = 'desktop') {
    const r = await fetch('http://127.0.0.1:' + s.address().port + path, {
      method: 'POST',
      headers: { origin, 'X-Weaver': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    return r.json()
  }
  try {
    assert.ok((await send('https://example.com')).error)
    assert.ok((await send(web)).error)
    const { code } = await send(local, '/pair')
    const { key } = await send(web, '/pair', { code })
    assert.ok(key)
    assert.ok((await send(web, '/pair', { code })).error)
    assert.ok((await send(web, '/api', undefined, key)).accounts)
    await send(local, '/api', { op: 'revoke' })
    assert.ok((await send(web, '/api', undefined, key)).error)
  } finally {
    s.close()
  }
})
