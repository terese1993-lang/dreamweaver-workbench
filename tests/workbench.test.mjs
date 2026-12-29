import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, validate, baseline } from '../src/data.ts'
import { appendShot, nextShot, exampleShot, templates } from '../src/screenplay.ts'
import { summarizeRules, ruleLabel } from '../src/rule-summary.ts'
import { passages } from '../src/diagnosis.ts'

test('新库不含记录，导入保留空文件夹列表', () => {
  const db = fresh()
  assert.deepEqual([db.items, db.history, db.posts], [[], [], []])
  const saved = { ...db, folderLayout: 2, folders: [] }
  assert.deepEqual(validate(JSON.stringify(saved)), saved)
})
test('拒绝引用不存在的素材的草稿', () => {
  const db = fresh()
  db.flow.refs.push(crypto.randomUUID())
  assert.throws(() => validate(JSON.stringify(db)))
})
test('分镜连续编号，保留七列与对白换行', () => {
  const draft = appendShot(templates.原稿拆镜, exampleShot)
  assert.equal(draft.split('\n').length, 3)
  assert.equal(nextShot(draft), 'EP01-S01-005')
  assert.match(draft, /<br>/)
  assert.equal(draft.split('\n')[2].split('|').length, 9)
})
test('重复句子的定位和带查询参数的网址', () => {
  const body = '再来一次。\n看看 https://example.org/?x=1 。再来一次。'
  const parts = passages(body)
  assert.equal(parts.length, 3)
  assert.equal(parts[2].start, body.lastIndexOf('再来一次。'))
})
test('内置规则都有中文说明，摘要最多三条', () => {
  for (const key of Object.keys(baseline)) assert.ok(ruleLabel(key))
  assert.equal(summarizeRules(baseline).length, 3)
  assert.deepEqual(summarizeRules({}), [])
})
