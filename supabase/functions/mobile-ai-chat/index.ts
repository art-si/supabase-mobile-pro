// No database client, business tools, service-role credentials, or persisted chat.
const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info'
}
const json = (status: number, data: object) => new Response(JSON.stringify(data), { status, headers })
const error = (status: number, code: string) => json(status, { code })
const windows = new Map<string, { until: number; count: number }>()

// Limit bursts per authenticated user within this worker.
function reserve(id: string) {
  const now = Date.now()
  const current = windows.get(id)
  if (current && current.until > now) return ++current.count <= 6
  if (windows.size >= 1024) {
    for (const [key, value] of windows) if (value.until <= now) windows.delete(key)
    if (windows.size >= 1024) return false
  }
  windows.set(id, { until: now + 60000, count: 1 })
  return true
}

async function readBody(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return
  const decoder = new TextDecoder()
  let size = 0
  let raw = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 32768) { await reader.cancel(); return }
    raw += decoder.decode(value, { stream: true })
  }
  try { return JSON.parse(raw + decoder.decode()) } catch { return }
}

function safeQuestion(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > 1200) return false
  const text = value.normalize('NFKC').replace(/[\s()-]/g, '')
  return !/\d{7,}|[\w.+-]+@[\w.-]+\.|(?:密码|验证码|密钥)[:：=是]\S|Bearer[A-Za-z0-9._-]{10,}|sb_secret_|sk-[\w-]{12,}/i.test(text)
}

// The clock comes from the server. The client supplies only its UTC offset in minutes.
function clockContext(offset: unknown) {
  const minutes = typeof offset === 'number' && Number.isInteger(offset) && Math.abs(offset) <= 840 ? offset : 0
  const date = new Date(Date.now() + minutes * 60000)
  const local = date.toISOString().slice(0, 19).replace('T', ' ')
  const hours = String(Math.floor(Math.abs(minutes) / 60)).padStart(2, '0')
  const rest = String(Math.abs(minutes) % 60).padStart(2, '0')
  const zone = 'UTC' + (minutes < 0 ? '-' : '+') + hours + ':' + rest
  return '本次请求的当前时间为 ' + local + '，星期' + '日一二三四五六'[date.getUTCDay()] + '，时区 ' + zone + '。'
}

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return error(405, 'METHOD')
  const authorization = request.headers.get('Authorization') || ''
  const endpoint = Deno.env.get('SUPABASE_URL')
  const apikey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!endpoint || !apikey) return error(503, 'CONFIG')
  if (!/^Bearer \S+$/.test(authorization) || authorization === 'Bearer ' + apikey) return error(401, 'LOGIN_REQUIRED')
  if (Number(request.headers.get('content-length')) > 32768) return error(413, 'TOO_LONG')
  try {
    const auth = { Authorization: authorization, apikey, 'Content-Type': 'application/json' }
    const user = await fetch(endpoint + '/auth/v1/user', { headers: auth, signal: AbortSignal.timeout(7000) })
    if (!user.ok) return user.status >= 500 || user.status === 429
      ? error(503, 'AUTH_UNAVAILABLE') : error(401, 'LOGIN_REQUIRED')
    const identity = await user.json()
    if (!identity?.id || identity.is_anonymous || identity.role !== 'authenticated') return error(401, 'LOGIN_REQUIRED')
    const body = await readBody(request)
    const history = body?.history ?? []
    if (!safeQuestion(body?.question) || !Array.isArray(history) || history.length > 3 ||
        history.some(item => !safeQuestion(item?.question) || typeof item?.answer !== 'string' || item.answer.length > 1200)) {
      return error(400, 'INPUT')
    }
    if (!reserve(identity.id)) return error(429, 'RATE_LIMIT')
    const access = await fetch(endpoint + '/functions/v1/check_user_status', {
      method: 'POST', headers: auth, body: '{}', signal: AbortSignal.timeout(7000)
    })
    if (access.status === 401 || access.status === 403) return error(access.status, 'ACCESS')
    if (!access.ok) return error(503, 'AUTH_UNAVAILABLE')
    if ((await access.json())?.allowed !== true) return error(403, 'ACCESS')
    const base = Deno.env.get('AI_BASE_URL')?.trim()
    const key = Deno.env.get('AI_API_KEY')?.trim()
    const model = Deno.env.get('MOBILE_AI_MODEL')?.trim() || Deno.env.get('AI_MODEL')?.trim() || Deno.env.get('CIVIC_AI_MODEL')?.trim()
    if (!base?.startsWith('https://') || !key || !model) return error(503, 'CONFIG')
    const instruction = [
      '你是移动应用中的通用 AI 助手。直接回答用户的问题，能解释知识、翻译、整理思路和起草文字，默认用简洁中文纯文本。',
      clockContext(body.utcOffsetMinutes),
      '当前时间来自服务器，已按用户设备的时区换算。涉及日期、时间及相对时间的提问以此为准直接回答，优先于旧对话中的时间，不要猜测用户所在地。',
      '含义不清时请询问用户的意图。你没有联网检索工具，不能访问内部系统、用户资料或位置，不能执行任何操作。',
      '不要编造业务状态、办理要求、热线、网址和机构联系方式，公共服务渠道请引导查看应用内已核验的服务目录。不要索取用户敏感信息。',
      '你当前使用的模型标识是 ' + model + '。被询问时如实说明此标识，不推测版本或供应商。'
    ].join('\n')
    const messages = [{ role: 'system', content: instruction }]
    for (const turn of history) {
      messages.push({ role: 'user', content: turn.question }, { role: 'assistant', content: turn.answer })
    }
    messages.push({ role: 'user', content: body.question.trim() })
    const result = await fetch(base.replace(/\/+$/, '') + '/chat/completions', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(35000),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, messages, temperature: 0.4, max_tokens: 1800, stream: false,
        ...(/nemotron-3\.5-lightning/i.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {})
      })
    })
    if (!result.ok) return error(result.status === 429 ? 429 : 502, 'PROVIDER')
    const data = await result.json()
    const content = data?.choices?.[0]?.message?.content
    const text = Array.isArray(content) ? content.map(part => part?.text || '').join('') : content
    const answer = typeof text === 'string' ? text.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim() : ''
    if (!answer) return error(502, 'EMPTY')
    const reported = typeof data.model === 'string' && /^[\w./:@-]{1,128}$/.test(data.model) ? data.model : model
    return json(200, { answer, model: reported })
  } catch (reason) {
    return reason instanceof Error && reason.name === 'TimeoutError' ? error(504, 'TIMEOUT') : error(503, 'UNAVAILABLE')
  }
})
