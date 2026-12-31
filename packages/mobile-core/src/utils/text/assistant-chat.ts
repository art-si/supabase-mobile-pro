import type { InjectionKey } from 'vue'

export const chatNotice = '请勿输入密码、验证码或客户资料'
export const chatLimit = 1200
export type ChatAnswer = { answer: string }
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
    return '请删去密码、验证码、联系方式或长串数字后再发送。'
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
