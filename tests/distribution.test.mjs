import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { adapt, ids, renderCopy, mediaIssue } from '../src/dispatch.ts'
import { service } from '../bridge/server.mjs'
import { queue } from '../bridge/queue.mjs'
import { Pause } from '../bridge/browser.mjs'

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
test('队列拒绝任意路径、公开发布指令和缺素材任务，登录后仅手动恢复，重启不重发', async () => {
  const dir = tmp()
  let count = 0
  const mock = {
    async visit() {
      if (++count === 1) throw new Pause('login', '请登录')
    },
  }
  const q = queue(dir, mock)
  const item = { platform: 'x', body: '正文', title: '', tags: '', files: [] }
  for (const patch of [{ platform: 'dy' }, { platform: 'fake' }, { files: ['../../secret.png'] }]) {
    await assert.rejects(
      q.action({ op: 'enqueue', items: [item, { ...item, platform: 'zh', title: '标题', ...patch }] }),
    )
  }
  assert.equal(q.status().jobs.length, 0)
  const {
    jobs: [{ id }],
  } = await q.action({ op: 'enqueue', items: [item] })
  await new Promise(setImmediate)
  assert.equal(q.status().jobs[0].state, 'login')
  await assert.rejects(q.action({ op: 'publish', id }))
  await q.action({ op: 'retry', id })
  await new Promise(setImmediate)
  assert.equal(q.status().jobs[0].state, 'ready')
  await assert.rejects(q.action({ op: 'retry', id }))
  assert.equal(queue(dir, mock).status().jobs[0].state, 'error')
  await q.action({ op: 'done', id })
  assert.equal(queue(dir, mock).status().jobs[0].state, 'done')
  assert.equal(count, 2)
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
