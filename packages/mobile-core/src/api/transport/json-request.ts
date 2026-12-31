export interface JsonRequestOptions {
  url: string
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH'
  header: Record<string, string>
  data?: UniApp.RequestOptions['data']
  responseType?: 'arraybuffer'
  timeout: number
  success: (response: { statusCode: number; data: unknown; header: unknown }) => void
  fail: (error: { errMsg: string }) => void
}

type JsonTransport = (options: JsonRequestOptions) => { abort(): void }
let transport: JsonTransport = options => uni.request({ ...options, method: options.method as UniApp.RequestOptions['method'] })

export function setJsonTransport(next: JsonTransport) { transport = next }
export function requestJson(options: JsonRequestOptions) { return transport(options) }
