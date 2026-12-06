import { media } from '@kit.MediaKit'
import { image } from '@kit.ImageKit'
import { util } from '@kit.ArkTS'
import { BusinessError } from '@kit.BasicServicesKit'

const CANCELLED: number = -1
const TIMED_OUT: number = -2
const INVALID_SOURCE: number = -3
const INVALID_FRAME: number = -4
const OUTPUT_TOO_LARGE: number = -5
const BUSY: number = -6
const FAILED: number = -7

export class VideoFrameReply {
  poster: string
  errorCode: number

  constructor(poster: string, errorCode: number) {
    this.poster = poster
    this.errorCode = errorCode
  }
}

function errorCode(failure: BusinessError): number {
  const code = Number(failure.code)
  return Number.isFinite(code) && code !== 0 ? code : FAILED
}

class FrameJob {
  started: boolean = false
  cancelled: boolean = false
  settled: boolean = false
  timer: number = 0
  extractor: media.AVMetadataExtractor | undefined = undefined
  releaseWork: Promise<void> | undefined = undefined
  releaseError: number = 0
  deliver: ((reply: VideoFrameReply) => void) | undefined = undefined

  finish(reply: VideoFrameReply): void {
    if (this.settled) return
    this.settled = true
    clearTimeout(this.timer)
    this.deliver?.(reply)
  }

  releaseExtractor(): Promise<void> {
    const extractor = this.extractor
    if (!extractor) return Promise.resolve()
    if (!this.releaseWork) this.releaseWork = Promise.resolve().then(() => extractor.release())
    return this.releaseWork
  }
}

/** No video or JPEG files are written. Reservations include cancelled workers
 * until their SDK cleanup completes, keeping native work bounded after timeout. */
export class HarmonyVideoFrames {
  private static sequence: number = 0
  private static jobs: Map<number, FrameJob> = new Map()

  static reserve(): number {
    if (HarmonyVideoFrames.jobs.size >= 2) return 0
    const id = ++HarmonyVideoFrames.sequence
    const job = new FrameJob()
    HarmonyVideoFrames.jobs.set(id, job)
    job.timer = setTimeout(() => HarmonyVideoFrames.abort(id, TIMED_OUT), 12000)
    return id
  }

  static cancel(id: number): void {
    HarmonyVideoFrames.abort(id, CANCELLED)
  }

  private static abort(id: number, code: number): void {
    const job = HarmonyVideoFrames.jobs.get(id)
    if (!job) return
    job.cancelled = true
    job.finish(new VideoFrameReply('', code))
    if (!job.started) HarmonyVideoFrames.jobs.delete(id)
    // Releasing an active extractor interrupts its SDK request. A late create
    // is also released by decode's finally; it never starts a cancelled source.
    void job.releaseExtractor().catch((failure: BusinessError) => {
      job.releaseError = errorCode(failure)
    })
  }

  static capture(id: number, source: string): Promise<VideoFrameReply> {
    const job = HarmonyVideoFrames.jobs.get(id)
    if (!job) return Promise.resolve(new VideoFrameReply('', id === 0 ? BUSY : CANCELLED))
    if (job.started) return Promise.resolve(new VideoFrameReply('', BUSY))
    // Private media URLs are supplied by the application. Do not add a
    // cleartext exception or accept arbitrary local paths in this remote API.
    if (source.length > 8192 || !/^https:\/\/[^\s]+$/i.test(source)) {
      clearTimeout(job.timer)
      HarmonyVideoFrames.jobs.delete(id)
      return Promise.resolve(new VideoFrameReply('', INVALID_SOURCE))
    }
    return new Promise<VideoFrameReply>((resolve) => {
      job.started = true
      job.deliver = resolve
      void HarmonyVideoFrames.decode(job, source).then((reply: VideoFrameReply) => {
        job.finish(reply)
      }, (failure: BusinessError) => {
        job.finish(new VideoFrameReply('', errorCode(failure)))
      }).finally(() => {
        HarmonyVideoFrames.jobs.delete(id)
      })
    })
  }

  private static async decode(job: FrameJob, source: string): Promise<VideoFrameReply> {
    let frame: image.PixelMap | undefined = undefined
    let packer: image.ImagePacker | undefined = undefined
    let poster: string = ''
    let code: number = 0
    try {
      job.extractor = await media.createAVMetadataExtractor()
      if (job.cancelled) return new VideoFrameReply('', CANCELLED)
      job.extractor.setUrlSource(source)
      const metadata = await job.extractor.fetchMetadata()
      if (job.cancelled) return new VideoFrameReply('', CANCELLED)
      const width = Number(metadata.videoWidth)
      const height = Number(metadata.videoHeight)
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        return new VideoFrameReply('', INVALID_FRAME)
      }
      const scale = Math.min(1, 640 / Math.max(width, height))
      const params: media.PixelMapParams = {
        width: Math.max(1, Math.round(width * scale)),
        height: Math.max(1, Math.round(height * scale))
      }
      frame = await job.extractor.fetchFrameByTime(0, media.AVImageQueryOptions.AV_IMAGE_QUERY_PREVIOUS_SYNC, params)
      if (job.cancelled) return new VideoFrameReply('', CANCELLED)
      const info = await frame.getImageInfo()
      if (job.cancelled) return new VideoFrameReply('', CANCELLED)
      if (!Number.isFinite(info.size.width) || !Number.isFinite(info.size.height) || info.size.width <= 0 || info.size.height <= 0 || info.size.width > 640 || info.size.height > 640) {
        return new VideoFrameReply('', INVALID_FRAME)
      }
      packer = image.createImagePacker()
      const data = await packer.packToData(frame, { format: 'image/jpeg', quality: 78 })
      if (job.cancelled) return new VideoFrameReply('', CANCELLED)
      if (data.byteLength === 0 || data.byteLength > 1024 * 1024) return new VideoFrameReply('', OUTPUT_TOO_LARGE)
      const base64 = new util.Base64Helper().encodeToStringSync(new Uint8Array(data))
      poster = 'data:image/jpeg;base64,' + base64
    } catch (failure) {
      code = errorCode(failure as BusinessError)
    } finally {
      // Attempt every release even when another release fails. Keep only safe
      // error codes; signed source URLs and media bytes are never logged.
      try { if (packer) await packer.release() } catch (failure) { code = code || errorCode(failure as BusinessError) }
      try { if (frame) await frame.release() } catch (failure) { code = code || errorCode(failure as BusinessError) }
      try { await job.releaseExtractor() } catch (failure) { code = code || errorCode(failure as BusinessError) }
    }
    code = code || job.releaseError
    return new VideoFrameReply(code === 0 && !job.cancelled ? poster : '', code || (job.cancelled ? CANCELLED : 0))
  }
}
