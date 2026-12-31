import { ComponentContent, UIContext } from '@kit.ArkUI'
import { BusinessError } from '@kit.BasicServicesKit'
import { fileIo, fileUri } from '@kit.CoreFileKit'
import { image } from '@kit.ImageKit'
import { rcp } from '@kit.RemoteCommunicationKit'
import pasteboard from '@ohos.pasteboard'

const LIMIT: number = 20 * 1024 * 1024
class ClipEntry {
  name: string
  path: string
  constructor(name: string, path: string) { this.name = name; this.path = path }
}
class PasteActions {
  choose: (result: PasteButtonOnClickResult) => void
  cancel: () => void
  constructor(choose: (result: PasteButtonOnClickResult) => void, cancel: () => void) {
    this.choose = choose
    this.cancel = cancel
  }
}

// Must remain a visible, unmodified system security control. The application
// receives a grant only for this gesture and only for the current content.
@Builder
function PastePrompt(actions: PasteActions) {
  Column({ space: 16 }) {
    Text('粘贴附件').fontSize(19).fontWeight(FontWeight.Medium)
    Text('点击“粘贴”读取图片或 PDF，确认后才会上传。').fontSize(15)
    PasteButton().onClick((_event: ClickEvent, result: PasteButtonOnClickResult) => {
      actions.choose(result)
    })
    Button('取消', { type: ButtonType.Capsule }).buttonStyle(ButtonStyleMode.TEXTUAL).height(44)
      .onClick(() => actions.cancel())
  }.width('100%').padding(24)
}

class Job {
  id: string
  cache: string
  entries: ClipEntry[] = []
  pixel?: image.PixelMap
  session?: rcp.Session
  cancelPrompt?: () => void
  abort?: (reason: string) => void
  cancelled: boolean = false
  pending: boolean = true
  total: number = 0
  constructor(id: string, cache: string) { this.id = id; this.cache = cache }
  check(): void {
    if (this.cancelled) throw new Error('cancel')
  }
  async waitFor(work: Promise<string>): Promise<string> {
    const stopped = new Promise<string>((resolve) => {
      this.abort = (status: string): void => { resolve(status) }
    })
    const timer = setTimeout(() => {
      this.abort?.('timeout')
      FileClipboard.release(this.id)
    }, 80000)
    try {
      return await Promise.race([work, stopped])
    } finally {
      clearTimeout(timer)
      this.abort = undefined
    }
  }
  async save(name: string, bytes: ArrayBuffer): Promise<void> {
    this.check()
    if (bytes.byteLength === 0) throw new Error('empty')
    this.total += bytes.byteLength
    if (bytes.byteLength > LIMIT || this.total > 2 * LIMIT) throw new Error('size')
    const path = this.cache + '/pro-clip-' + this.id + '-' + this.entries.length + '.part'
    const file = await fileIo.open(path, fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.CREATE |
      fileIo.OpenMode.TRUNC | fileIo.OpenMode.NOFOLLOW)
    this.entries.push(new ClipEntry(name, path))
    try {
      this.check()
      if (await fileIo.write(file.fd, bytes) !== bytes.byteLength) throw new Error('io')
    } finally {
      await fileIo.close(file)
    }
  }
  async dispose(): Promise<void> {
    const pixel = this.pixel
    this.pixel = undefined
    const entries = this.entries
    this.entries = []
    for (const entry of entries) {
      await fileIo.unlink(entry.path).catch(() => {})
    }
    if (pixel) await pixel.release().catch(() => {})
  }
}

function requestPaste(ui: UIContext, job: Job): Promise<pasteboard.PasteData> {
  return new Promise<pasteboard.PasteData>((resolve, reject) => {
    const prompt = ui.getPromptAction()
    let finished = false
    let content: ComponentContent<PasteActions> | undefined = undefined
    const dispose = (): void => {
      const previous = content
      content = undefined
      previous?.dispose()
    }
    const close = (): void => {
      if (content) prompt.closeCustomDialog(content).catch(() => { dispose() })
    }
    const cancel = (): void => {
      if (finished) return
      finished = true
      reject(new Error('cancel'))
      close()
    }
    job.cancelPrompt = (): void => {
      if (finished) reject(new Error('cancel'))
      else cancel()
    }
    const actions = new PasteActions((result: PasteButtonOnClickResult): void => {
      if (finished) return
      finished = true
      try {
        job.check()
        if (result !== PasteButtonOnClickResult.SUCCESS) {
          reject(new Error('denied'))
          return
        }
        // Do not await animation, network, a timer or another prompt before getData().
        pasteboard.getSystemPasteboard().getData().then(resolve, reject)
      } catch (error) {
        reject(error)
      } finally {
        close()
      }
    }, cancel)
    content = new ComponentContent(ui, wrapBuilder(PastePrompt), actions)
    prompt.openCustomDialog(content, {
      autoCancel: true,
      onWillDisappear: (): void => {
        if (!finished) { finished = true; reject(new Error('cancel')) }
      },
      onDidDisappear: (): void => {
        if (!finished) { finished = true; reject(new Error('cancel')) }
        dispose()
      }
    }).catch((error: BusinessError) => {
      finished = true
      reject(error)
      dispose()
    })
  })
}

async function importRecord(job: Job, record: pasteboard.PasteDataRecord): Promise<void> {
  if (record.mimeType === pasteboard.MIMETYPE_PIXELMAP) {
    const pixel = record.pixelMap
    if (!pixel) throw new Error('type')
    try {
      const size = (await pixel.getImageInfo()).size
      if (size.width < 1 || size.height < 1 || size.width * size.height > 16000000) throw new Error('size')
      job.check()
      const remaining = Math.min(LIMIT, 2 * LIMIT - job.total)
      if (remaining <= 0) throw new Error('size')
      const packer = image.createImagePacker()
      try {
        const bytes = await packer.packToData(pixel, { format: 'image/png', quality: 100, bufferSize: remaining + 1 })
        await job.save('粘贴-' + job.id + '-' + (job.entries.length + 1) + '.png', bytes)
      } finally {
        await packer.release()
      }
    } finally {
      await pixel.release()
    }
    return
  }
  if (record.mimeType !== pasteboard.MIMETYPE_TEXT_URI) return
  const uri = record.uri
  // Accept only a system document/media URI, never another app's sandbox path.
  if (!uri || uri.length > 4096 || /[?#\\\u0000-\u001f\u007f]|%(?:00|25|2e|2f|5c)|\/\.{1,2}(?:\/|$)/i.test(uri)) {
    throw new Error('type')
  }
  const photo = /^file:\/\/media\/Photo\/[0-9]+\/[^/]+\/[^/]+$/.test(uri)
  const document = /^file:\/\/docs\/storage\/Users\/(?:currentUser|[0-9]+)\/Docs\/(?:[^/]+\/)*[^/]+$/.test(uri)
  if (!photo && !document) throw new Error('denied')
  // FileUri is used only to read the display name. Always open the original
  // authorized URI. Treating FileUri.path as a sandbox filename would bypass URI semantics.
  const name = new fileUri.FileUri(uri).name
  if (!name || name.length > 200 || name.trim() !== name ||
    /[\\/\u0000-\u001f]/.test(name) || !/^.+\.(png|jpe?g|webp|gif|pdf)$/i.test(name)) throw new Error('name')
  job.check()
  const file = await fileIo.open(uri, fileIo.OpenMode.READ_ONLY | fileIo.OpenMode.NONBLOCK)
  try {
    const stat = await fileIo.stat(file.fd)
    if (!stat.isFile()) throw new Error('type')
    const size = stat.size
    if (!Number.isSafeInteger(size) || size <= 0 || size > LIMIT || size + job.total > LIMIT * 2) throw new Error('size')
    job.check()
    const bytes = new ArrayBuffer(size)
    if (await fileIo.read(file.fd, bytes) !== size || (await fileIo.stat(file.fd)).size !== size) throw new Error('io')
    await job.save(name, bytes)
  } finally {
    await fileIo.close(file)
  }
}

async function prepareImage(job: Job, url: string): Promise<void> {
  if (!/^https:\/\/[a-zA-Z0-9.-]+(:[0-9]{1,5})?\/storage\/v1\/object\/public\/attachments\/[a-fA-F0-9-]{36}\/[0-9]{4}\/[0-9]{2}\/[0-9]{2}\/[a-fA-F0-9]{64}(\.[a-zA-Z0-9]{1,12})?$/.test(url)) throw new Error('type')
  const session = rcp.createSession()
  job.session = session
  const buffer = new Uint8Array(LIMIT)
  let length = 0
  let tooLarge = false
  try {
    const request = new rcp.Request(url)
    request.configuration = { transfer: { autoRedirect: false, timeout: { connectMs: 10000, transferMs: 15000 } } }
    request.destination = (chunk: ArrayBuffer): void => {
      if (job.cancelled || length + chunk.byteLength > LIMIT) {
        tooLarge = true
        session.cancel()
        return
      }
      buffer.set(new Uint8Array(chunk), length)
      length += chunk.byteLength
    }
    const response = await session.fetch(request)
    job.check()
    if (tooLarge) throw new Error('size')
    if (response.statusCode !== 200 || !length) throw new Error('network')
  } catch (error) {
    job.check()
    throw new Error(tooLarge ? 'size' : 'network')
  } finally {
    session.close()
    job.session = undefined
  }
  const bytes = buffer.buffer.slice(0, length)
  const source = image.createImageSource(bytes)
  try {
    const info = await source.getImageInfo()
    if (!/^image\/(png|jpeg|gif|webp)$/.test(info.mimeType)) throw new Error('type')
    if (info.size.width * info.size.height > 16000000) throw new Error('size')
    await job.save('image.' + info.mimeType.slice(6), bytes)
    job.check()
    job.pixel = await source.createPixelMap()
  } finally {
    await source.release()
  }
}

function reason(error: BusinessError): string {
  if ([201, 13900001, 13900012].includes(error.code)) return 'denied'
  if (['cancel', 'size', 'name', 'type', 'empty', 'network'].includes(error.message)) return error.message
  return 'io'
}

export class FileClipboard {
  private static job?: Job
  private static swept: boolean = false
  private static async sweep(cache: string): Promise<void> {
    if (FileClipboard.swept) return
    // A process kill can skip release(). Only the names reserved for this adapter are eligible.
    const names = await fileIo.listFile(cache)
    for (const name of names) {
      if (/^pro-clip-[0-9]{13}-[0-9]+-[0-7]\.part$/.test(name)) {
        await fileIo.unlink(cache + '/' + name).catch(() => {})
      }
    }
    FileClipboard.swept = true
  }
  static async begin(ui: UIContext, cache: string, id: string, paste: boolean, url: string): Promise<string> {
    if (FileClipboard.job) return 'busy'
    if (!/^[0-9]{13}-[0-9]{1,12}$/.test(id)) return 'cancel'
    const job = new Job(id, cache)
    FileClipboard.job = job
    return job.waitFor(FileClipboard.run(job, ui, paste, url))
  }
  private static async run(job: Job, ui: UIContext, paste: boolean, url: string): Promise<string> {
    try {
      await FileClipboard.sweep(job.cache)
      job.check()
      if (paste) {
        const data = await requestPaste(ui, job)
        job.cancelPrompt = undefined
        job.check()
        const count = data.getRecordCount()
        if (count > 8) return 'count'
        for (let i = 0; i < count; i++) {
          job.check()
          await importRecord(job, data.getRecord(i))
        }
      } else {
        await prepareImage(job, url)
      }
      job.check()
      return job.entries.length > 0 ? JSON.stringify(job.entries) : 'empty'
    } catch (error) {
      return reason(error as BusinessError)
    } finally {
      job.cancelPrompt = undefined
      job.pending = false
      if (job.cancelled) await job.dispose()
    }
  }
  static async publish(id: string): Promise<string> {
    const job = FileClipboard.job
    if (!job || job.id !== id || job.pending || job.cancelled || !job.pixel) return 'cancel'
    job.pending = true
    return job.waitFor(FileClipboard.write(job, job.pixel))
  }
  private static async write(job: Job, pixel: image.PixelMap): Promise<string> {
    try {
      const data = pasteboard.createData(pasteboard.MIMETYPE_PIXELMAP, pixel)
      await pasteboard.getSystemPasteboard().setData(data)
      return 'ok'
    } catch (error) {
      return reason(error as BusinessError)
    } finally {
      job.pending = false
      if (job.cancelled) await job.dispose()
    }
  }
  static release(id: string): void {
    const job = FileClipboard.job
    if (!job || job.id !== id) return
    FileClipboard.job = undefined
    job.cancelled = true
    job.abort?.('cancel')
    try { job.cancelPrompt?.() } catch (_) { /* dialog already detached */ }
    try { job.session?.cancel() } catch (_) { /* transport already closed */ }
    if (!job.pending || !job.pixel) void job.dispose()
  }
}
