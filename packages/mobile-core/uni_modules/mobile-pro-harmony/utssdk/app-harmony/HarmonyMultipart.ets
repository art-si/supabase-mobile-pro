import { fileIo } from '@kit.CoreFileKit'
import { rcp } from '@kit.RemoteCommunicationKit'
import { BusinessError } from '@kit.BasicServicesKit'
import { JsonReply } from './HarmonyJson.ets'

class UploadJob {
  cancelled: boolean = false
  session?: rcp.Session
}

export class HarmonyMultipart {
  private static sequence: number = 0
  private static jobs: Map<number, UploadJob> = new Map()

  static nextId(): number {
    return ++HarmonyMultipart.sequence
  }

  static cancel(id: number): void {
    const job = HarmonyMultipart.jobs.get(id)
    if (!job) return
    job.cancelled = true
    job.session?.cancel()
  }

  static async send(id: number, cache: string, path: string, url: string, field: string,
    headersJson: string, fieldsJson: string, timeoutMs: number,
    progress: (total: number, sent: number) => void): Promise<JsonReply> {
    const job = new UploadJob()
    HarmonyMultipart.jobs.set(id, job)
    const extension = path.match(/\.[a-z0-9]{1,8}(?=[?#]|$)/i)?.[0] ?? '.bin'
    const copy = cache + '/mobile-upload-' + Date.now() + '-' + id + extension
    let copied = false
    try {
      // RCP opens multipart pathname fields itself. Copy picker URIs through
      // their granted descriptor to a regular, app-private pathname first.
      const file = await fileIo.open(path, fileIo.OpenMode.READ_ONLY)
      try {
        if (job.cancelled) throw new Error('upload:fail cancelled')
        copied = true
        await fileIo.copyFile(file.fd, copy)
      } finally {
        await fileIo.close(file)
      }
      if (job.cancelled) throw new Error('upload:fail cancelled')

      const parts = JSON.parse(fieldsJson) as rcp.MultipartFormFields
      parts[field] = { contentOrPath: copy, remoteFileName: 'upload' + extension }
      const request = new rcp.Request(url, 'POST', JSON.parse(headersJson) as rcp.RequestHeaders,
        new rcp.MultipartForm(parts))
      request.configuration = {
        transfer: { autoRedirect: false, timeout: { connectMs: timeoutMs, transferMs: timeoutMs } },
        tracing: {
          httpEventsHandler: {
            onUploadProgress: (total: number, sent: number): void => {
              if (!job.cancelled) progress(total, sent)
            }
          }
        }
      }
      const session = rcp.createSession()
      job.session = session
      const response = await session.fetch(request)
      return new JsonReply(response.statusCode, JSON.stringify(response.headers), response.toString() ?? '')
    } catch (failure) {
      const timeout = (failure as BusinessError).code === 1007900028
      throw new Error(job.cancelled ? 'upload:fail cancelled' : timeout ? 'upload:fail timeout' : 'upload:fail network')
    } finally {
      HarmonyMultipart.jobs.delete(id)
      try { job.session?.close() } finally {
        if (copied) await fileIo.unlink(copy).catch(() => {})
      }
    }
  }
}
