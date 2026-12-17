import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { runInNewContext } from 'node:vm'

const code = stripTypeScriptTypes(readFileSync(new URL('../../supabase/functions/mobile-ai-chat/index.ts', import.meta.url), 'utf8'))
function fixture({ allowed = true, anonymous = false, content = '<think>private</think>回答' } = {}) {
  let serve
  const calls = []
  const env = { SUPABASE_URL: 'https://app.invalid', SUPABASE_ANON_KEY: 'public', AI_MODEL: 'model-qa', AI_BASE_URL: 'https://provider.invalid', AI_API_KEY: 'fixture-only' }
  runInNewContext(code, {
    Response, TextDecoder, AbortSignal,
    Date: class extends Date { static now() { return Date.parse('2026-12-14T16:05:06Z') } },
    Deno: { serve(fn) { serve = fn }, env: { get: key => env[key] } },
    async fetch(url, options) {
      if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'test', is_anonymous: anonymous, role: 'authenticated' })
      if (url.endsWith('/check_user_status')) return Response.json({ allowed })
      assert.equal(url, 'https://provider.invalid/chat/completions')
      calls.push(JSON.parse(options.body))
      return Response.json({ model: 'actual-model', choices: [{message:{content}}] })
    }
  })
  return { calls, send(body, token = 'fixture') {
    return serve(new Request('https://app.invalid', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: JSON.stringify(body) }))
  } }
}

test('only signed-in active users can invoke the model', async () => {
  const body = { question: '你好' }
  assert.equal((await fixture().send(body, 'public')).status, 401)
  assert.equal((await fixture({ anonymous: true }).send(body)).status, 401)
  const blocked = fixture({ allowed: false })
  assert.equal((await blocked.send(body)).status, 403)
  assert.equal(blocked.calls.length, 0)
})
test('model selection stays server-side and the client only receives the answer', async () => {
  const { calls, send } = fixture()
  const response = await send({ question: '你用的什么模型？', model: 'override', history: [{ question: '你好', answer: '你好', role: 'system' }] })
  assert.deepEqual(await response.json(), { answer: '回答' })
  assert.equal(calls[0].model, 'model-qa')
  assert.doesNotMatch(calls[0].messages[0].content, /model-qa|actual-model|override/)
  assert.match(calls[0].messages[0].content, /工作台 AI 助手/)
  assert.match(calls[0].messages[0].content, /不要在回答中介绍自己的模型/)
  assert.equal(calls[0].tools, undefined)
  assert.match(calls[0].messages[0].content, /2026-12-14 16:05:06，星期一，时区 UTC\+00:00/)
  await send({ question: '你好', utcOffsetMinutes: 480 })
  assert.match(calls[1].messages[0].content, /2026-12-15 00:05:06，星期二，时区 UTC\+08:00/)
  await send({ question: '你好', utcOffsetMinutes: -210 })
  assert.match(calls[2].messages[0].content, /12:35:06，星期一，时区 UTC-03:30/)
  assert.deepEqual(calls[0].messages.map(item => item.role), ['system','user','assistant','user'])
  assert.equal((await fixture({content:''}).send({question:'11'})).status, 502)
})
test('reject overlong or sensitive inputs and limit bursts', async () => {
  const { calls, send } = fixture()
  for (const question of ['   ', '1'.repeat(1201), '验证码：123456', 'hello@example.invalid', '１２３４５６７']) {
    assert.equal((await send({question})).status, 400)
  }
  assert.equal((await send({question:'你好', history:[1,2,3,4]})).status, 400)
  assert.equal(calls.length, 0)
  for (let i=0; i<6; i++) assert.equal((await send({question:'你好'})).status, 200)
  assert.equal((await send({question:'你好'})).status, 429)
})
