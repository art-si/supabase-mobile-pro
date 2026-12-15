import type { InjectionKey } from 'vue'
import { requestJson } from './json-request'

export const chatNotice = '境外 AI 会收到最近三轮问答，请勿输入敏感信息'
export const chatLimit = 1200
export type ChatAnswer = { answer: string; model: string }
export type ChatTurn = { question: string; chat?: ChatAnswer }
export type ChatTask = {
  question: string
  history: { question: string; answer: string }[]
  cancelled: boolean
  abort?: () => void
}
export type ChatSender = (task: ChatTask) => Promise<ChatAnswer>
export const guideChatKey: InjectionKey<ChatSender> = Symbol('guide-chat')

export class ChatError extends Error {
  constructor(message: string, readonly status = 0) { super(message) }
}

export function chatInputIssue(value: string) {
  if (!value.trim() || value.length > chatLimit) return '请输入 1 到 1200 个字。'
  const text = value.normalize('NFKC').replace(/[\s()-]/g, '')
  if (/\d{7,}|[\w.+-]+@[\w.-]+\.|(?:密码|验证码|密钥)[:：=是]\S|Bearer[A-Za-z0-9._-]{10,}|sb_secret_|sk-[\w-]{12,}/i.test(text)) {
    return '请先去掉账号、凭证、联系方式和长串号码。'
  }
  return ''
}

export function chatFailure(error: unknown) {
  return error instanceof ChatError ? error.message : '暂时无法连接 AI，请稍后重试。'
}

// Never include local guides, app permissions, service cards, failures or pending replies.
export function createChatTask(question: string, turns: readonly ChatTurn[]): ChatTask {
  const history = turns.flatMap(item => item.chat
    ? [{ question: item.question, answer: item.chat.answer.slice(0, chatLimit) }] : []).slice(-3)
  return { question, history, cancelled: false }
}

export function cancelChat(task?: ChatTask) {
  if (!task) return
  task.cancelled = true
  task.abort?.()
}

export function sendChat(task: ChatTask, api: string, publicKey: string, access: string) {
  return new Promise<ChatAnswer>((resolve, reject) => {
    const issue = chatInputIssue(task.question)
    if (issue) return reject(new ChatError(issue, 400))
    if (task.cancelled) return reject(new ChatError('已停止回答。'))
    if (!api || !publicKey || !access) return reject(new ChatError('请先登录后再使用 AI。', 401))
    const request = requestJson({
      url: api + '/functions/v1/mobile-ai-chat', method: 'POST', timeout: 55000,
      header: { apikey: publicKey, Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
      data: { question: task.question, history: task.history, utcOffsetMinutes: -new Date().getTimezoneOffset() },
      success({ statusCode, data }) {
        const result = data as Partial<ChatAnswer> | null
        if (statusCode === 200 && typeof result?.answer === 'string' && result.answer.trim() &&
            typeof result.model === 'string' && result.model.trim()) {
          return resolve({ answer: result.answer.trim(), model: result.model.trim() })
        }
        const message = statusCode === 401 ? '登录已过期，请重新登录。'
          : statusCode === 403 ? '当前账号暂时不能使用 AI，请联系管理员。'
          : statusCode === 429 ? '提问较多，请稍后再试。'
          : statusCode === 400 || statusCode === 413 ? '请精简问题并移除敏感信息。'
          : statusCode === 504 ? 'AI 回答超时，请重试。' : 'AI 暂时没有返回有效回答，请稍后重试。'
        reject(new ChatError(message, statusCode))
      },
      fail() { reject(new ChatError('连接失败，请检查网络后重试。')) }
    })
    task.abort = () => {
      reject(new ChatError('已停止回答。'))
      request.abort()
    }
  })
}
