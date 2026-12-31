import assert from 'node:assert/strict'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { coreSource } from '../mobile-core-source.mjs'

const source = coreSource('components/MobileUsageGuide.vue')
const script = stripTypeScriptTypes(source.split('</script>')[0].split("const input = ref('')")[1]
  .replace(/^/, "const input = ref('')\n"))
function mount() {
  const requests = []
  const api = runInNewContext(script + '\n;({ submit, ask, editDraft, stop, reset, input, editorVersion, busy, issue, turns })', {
    ref: value => ({ value }), computed: fn => ({ get value() { return fn() } }),
    guideChatKey: Symbol(), chatLimit: 1200, props: { guide: { topics: [] } },
    visible: { value: true }, section: { value: '' }, trainGuide: () => () => [],
    uni: { hideKeyboard() {} }, onBeforeUnmount() {}, watch() {}, nextTick: fn => fn(),
    inject: () => task => new Promise(resolve => requests.push({ task, resolve })),
    cancelChat: task => { task.cancelled = true },
    chatInputIssue: value => value.includes('验证码') ? '请修改' : '',
    createChatTask: question => ({ question }), chatFailure: () => '失败',
    answerGuideQuestion: (_, __, question) => ({ question, topic: '', step: 0 })
  })
  return { ...api, requests }
}

test('sending retires the old editor before approval, ignores late blur and keeps subsequent typing', async () => {
  assert.match(source, /MobileAssistantComposer :key="editorVersion"/)
  assert.match(source, /@update:model-value="editDraft"/)
  const ai = mount()
  ai.editDraft('当前时间')
  ai.submit()
  assert.equal(ai.requests.length, 1)
  assert.equal(ai.requests[0].task.question, '当前时间')
  assert.equal(ai.turns.value[0].question, '当前时间')
  assert.equal(ai.editorVersion.value, 1)
  assert.equal(ai.input.value, '')
  ai.editDraft('当前时间')
  assert.equal(ai.input.value, '')
  ai.requests[0].resolve({ answer: '请看系统时钟' })
  await Promise.resolve()
  assert.equal(ai.busy.value, false)
  assert.equal(ai.input.value, '')
  ai.editDraft('下一条\n草稿')
  ai.ask('旧问题')
  ai.requests[1].resolve({ answer: '重试结果' })
  await Promise.resolve()
  assert.equal(ai.input.value, '下一条\n草稿')
})

test('validation retains the draft and a stopped response cannot change a new question', async () => {
  const ai = mount()
  ai.editDraft('验证码 123456')
  ai.submit()
  assert.ok(ai.issue.value)
  assert.equal(ai.editorVersion.value, 0)
  assert.equal(ai.input.value, '验证码 123456')
  assert.equal(ai.requests.length, 0)
  ai.editDraft('原问题')
  ai.submit()
  ai.stop()
  assert.equal(ai.input.value, '原问题')
  ai.editDraft('新问题')
  ai.requests[0].resolve({ answer: '旧答案' })
  await Promise.resolve()
  assert.equal(ai.input.value, '新问题')
  assert.equal(ai.turns.value.length, 0)
  ai.reset()
  assert.equal(ai.input.value, '')
})
