import { rcp } from '@kit.RemoteCommunicationKit'
import { BusinessError } from '@kit.BasicServicesKit'

export class JsonReply {
  statusCode: number
  headers: string
  body: string

  constructor(statusCode: number, headers: string, body: string) {
    this.statusCode = statusCode
    this.headers = headers
    this.body = body
  }
}

export class HarmonyJson {
  private static sequence: number = 0
  private static active: Map<number, rcp.Session> = new Map()

  static nextId(): number {
    return ++HarmonyJson.sequence
  }

  static cancel(id: number): void {
    const session = HarmonyJson.active.get(id)
    if (session) session.cancel()
  }

  static async send(id: number, url: string, method: string, headersJson: string, body: string | null, timeoutMs: number): Promise<JsonReply> {
    const headers = JSON.parse(headersJson) as rcp.RequestHeaders
    const request = new rcp.Request(url)
    request.method = method as rcp.HttpMethod
    request.headers = headers
    if (body !== null) request.content = body
    request.configuration = { transfer: { autoRedirect: Object.keys(headers).length === 0, timeout: { connectMs: timeoutMs, transferMs: timeoutMs } } }
    // Bearer-authenticated API calls do not need the browser cookie store. A session
    // per request isolates cancellation, cookies and response state between accounts.
    const session = rcp.createSession()
    HarmonyJson.active.set(id, session)
    try {
      const response = await session.fetch(request)
      return new JsonReply(response.statusCode, JSON.stringify(response.headers), response.toString() ?? '')
    } catch (failure) {
      const code = (failure as BusinessError).code
      throw new Error(code === 1007900028 ? 'request:fail timeout' : 'request:fail network')
    } finally {
      HarmonyJson.active.delete(id)
      session.close()
    }
  }
}
