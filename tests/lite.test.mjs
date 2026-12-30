import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  archiveDraft,
  recover,
  standard,
  saved,
  analyze,
  defaults,
  manual,
  inspect,
  overlap,
  styles,
  key,
} from '../lite/model.ts'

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

test('lite preserves older drafts and keeps optional tools off until selected', () => {
  const previous = {
    step: 2,
    prompt: 1,
    draft: '还没写完',
    news: '',
    idea: '一件小事',
    free: true,
    custom: [analyze('我的文风', ['今天去骑车。'])],
    dark: true,
  }
  assert.deepEqual(saved.parse(previous), previous)
  assert.deepEqual(standard, {
    voice: true,
    hot: true,
    corpus: true,
    checks: false,
    commerce: false,
    full: false,
  })
  const configured = { ...previous, palette: 'song', options: { ...standard, commerce: true, hot: false } }
  assert.deepEqual(saved.parse(configured), configured)
  const invalid = saved.parse({ ...previous, palette: 'unknown', options: { invalid: true } })
  assert.equal(invalid.draft, previous.draft)
  assert.equal(invalid.options, undefined)
  assert.equal(invalid.palette, undefined)
})

test('legacy duplicates stay individually addressable even when one other card is invalid', () => {
  const card = analyze('我的文风', ['昨晚回家的路上遇到了大雨。'])
  const first = recover({
    chosen: card,
    custom: [card, {}, card],
    step: 2,
    draft: '正文',
    subject: manual('自己的事', false),
  })
  assert.equal(first.custom.length, 2)
  assert.notEqual(first.custom[0].id, first.custom[1].id)
  assert.equal(first.chosen?.id, first.custom[0].id)
  const roundtrip = recover(JSON.parse(JSON.stringify({ ...first, chosen: first.custom[1] })))
  assert.equal(roundtrip.chosen?.id, first.custom[1].id)
  const removed = recover({ ...roundtrip, custom: [] })
  assert.deepEqual(removed.chosen, defaults[0])
  assert.equal(removed.draft, '正文')
  assert.equal(removed.subject.title, '自己的事')
})

test('invalid optional fields do not erase chat, history, or the working draft', () => {
  const chat = { question: 1, answer: '下雨了', detail: '鞋湿了', follow: true }
  const s = recover({
    chat,
    history: [{ body: '旧稿', time: 1 }, null],
    subject: {},
    draft: '草稿',
    step: 2,
    prompt: 9,
  })
  assert.deepEqual(s.chat, chat)
  assert.equal(s.prompt, 0)
  assert(s.free)
  assert.equal(s.draft, '草稿')
  assert.equal(s.history.length, 1)
  assert.equal(recover({ step: 3, draft: '   ' }).step, 2)
})

test('archive preserves exact line breaks, deduplicates and ignores empty bodies', () => {
  const s = recover({ draft: '  一行\n换行\n' })
  const history = archiveDraft(s)
  assert.equal(history[0].body, s.draft)
  assert.equal(archiveDraft({ ...s, history }).length, 1)
  assert.deepEqual(archiveDraft({ ...s, history }, '  '), history)
})
