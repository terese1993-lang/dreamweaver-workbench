import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze, defaults, manual, inspect, overlap, styles, key } from '../lite/model.ts'

test('lite templates provide three prompts, with a separate browser key', () => {
  assert.equal(defaults.length, 4)
  assert.equal(styles.safeParse([{ ...defaults[0], questions: [] }, ...defaults]).success, false)
  assert.equal(key, 'dreamweaver.lite.v1')
})

test('profiles describe supplied writing without storing the original', () => {
  const texts = [
    '你有没有最近一直惦记的事？\n后来我问了小周。你呢？',
    '你带雨伞了吗？\n后来我拿了把伞。',
    '你猜什么时候开门？\n你有空吗？',
  ]
  const card = analyze('@sample', texts)
  assert.equal(card.hook, '提问开场')
  assert.equal(card.ending, '留个问题')
  assert.match(card.phrases, /后来 ×2/)
  assert(!JSON.stringify(card).includes('小周'))
  assert.match(analyze('我的文风', ['我今天回来了。']).evidence, /只有一份/)
  assert(overlap(texts[0], texts))
  assert(!overlap('我在车站等了一小时，结果朋友早到了。', texts))
})

test('only https links are clickable and checks use the draft', () => {
  assert.equal(manual('javascript:alert(0)', true).url, undefined)
  assert.equal(manual('https://example.com/news', true).url, 'https://example.com/news')
  assert.equal(inspect('字'.repeat(140)).weight, 280)
  assert.equal(inspect('去 https://example.com/news').weight, 26)
})
