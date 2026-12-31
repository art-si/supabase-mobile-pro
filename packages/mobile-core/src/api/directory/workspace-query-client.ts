import { LookupError, type Lookup } from './lookup-query'

/** Read-only views receive projected rows over the parent frame's private channel. */
export function createWorkspaceQueryClient(code: string, parentOrigin: string, ready?: () => void) {
  type Page = { rows: Record<string, unknown>[]; more: boolean }
  let port: MessagePort | undefined
  let settleConnection: ((connected: boolean) => void) | undefined
  const connection = new Promise<boolean>(resolve => { settleConnection = resolve })
  let sequence = 0
  let pending: { request: { type: 'query'; id: number; offset: number; term: string; feature?: string }; finish: (page?: Page) => void } | undefined

  function connect(event: MessageEvent) {
    if (event.source !== window.parent || (parentOrigin !== '*' && event.origin !== parentOrigin) ||
        port || !event.ports[0] || event.data?.type !== 'mobile-readonly-v1' || event.data.code !== code) return
    port = event.ports[0]
    port.onmessage = ({ data }) => {
      if (!pending || data?.id !== pending.request.id) return
      pending.finish(!data.error && Array.isArray(data.rows) ? { rows: data.rows, more: data.more === true } : undefined)
    }
    if (pending) port.postMessage(pending.request)
    settleConnection?.(true)
    ready?.()
  }
  if (window.parent !== window && parentOrigin) {
    window.addEventListener('message', connect)
    window.parent.postMessage({ type: 'mobile-query-ready-v1', code }, parentOrigin)
  }
  return {
    whenHosted: connection,
    read(offset: number, term: string, spec?: Lookup): Promise<Page> {
      pending?.finish()
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => pending?.finish(), 45_000)
        pending = {
          request: { type: 'query', id: ++sequence, offset, term, feature: spec?.list },
          finish(page) {
            clearTimeout(timer)
            pending = undefined
            if (page) resolve(page)
            else reject(new LookupError('未能读取数据，请检查账号权限或返回工作台重试。'))
          },
        }
        port?.postMessage(pending.request)
      })
    },
    leave() { port?.postMessage({ type: 'back' }) },
    dispose() {
      settleConnection?.(false)
      window.removeEventListener('message', connect)
      pending?.finish()
      port?.close()
    },
  }
}
