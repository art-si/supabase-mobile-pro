import { image } from '@kit.ImageKit'
import { taskpool } from '@kit.ArkTS'
import { DockLens, paintWash } from './DockLens.ets'

@Concurrent
function raster(ink: ArrayBuffer, args: number[], sample: number, queued: number): ArrayBuffer {
  const started = sample ? Date.now() : 0
  const pixels = new DockLens(ink, args).paint(args)
  if (sample) console.info('[mobile-core] Dock worker', sample, 'queueMs', started - queued, 'rasterMs', Date.now() - started)
  return pixels
}

@Concurrent
function premultiply(pixels: ArrayBuffer): ArrayBuffer {
  const bytes = new Uint8Array(pixels)
  for (let i = 0; i < bytes.length; i += 4) {
    const alpha = bytes[i + 3] / 255
    bytes[i] = Math.round(bytes[i] * alpha)
    bytes[i + 1] = Math.round(bytes[i + 1] * alpha)
    bytes[i + 2] = Math.round(bytes[i + 2] * alpha)
  }
  return pixels
}

export class HarmonyDock {
  static wash(args: number[]): Promise<ArrayBuffer> {
    return paintWash(args)
  }

  static async decode(png: ArrayBuffer, width: number, height: number): Promise<ArrayBuffer> {
    if (width < 1 || height < 1 || width * height > 512000) throw new Error('Invalid dock size')
    const source = image.createImageSource(png)
    try {
      const original = (await source.getImageInfo()).size
      // Reject a host returning a different region (e.g. a whole page).
      if (Math.abs(original.height - original.width * height / width) > Math.max(4, original.height * .03)) {
        throw new Error('Invalid dock bounds')
      }
      const layer = await source.createPixelMap({
        desiredSize: { width, height }, desiredPixelFormat: image.PixelMapFormat.RGBA_8888
      })
      try {
        const info = await layer.getImageInfo()
        if (info.size.width !== width || info.size.height !== height ||
          info.pixelFormat !== image.PixelMapFormat.RGBA_8888 ||
          (info.alphaType !== image.AlphaType.PREMUL && info.alphaType !== image.AlphaType.UNPREMUL) ||
          layer.getPixelBytesNumber() !== width * height * 4) {
          throw new Error('Invalid dock pixel format')
        }
        const pixels = new ArrayBuffer(width * height * 4)
        await layer.readPixelsToBuffer(pixels)
        if (info.alphaType === image.AlphaType.UNPREMUL) {
          return await taskpool.execute(premultiply, pixels) as ArrayBuffer
        }
        return pixels
      } catch (failure) {
        throw new Error('Dock pixel conversion failed (' + (failure as Error).message + ')')
      } finally {
        await layer.release()
      }
    } finally {
      await source.release()
    }
  }

  static async paint(ink: ArrayBuffer, args: number[], sample: number): Promise<ArrayBuffer> {
    if (args.length !== 19 || ink.byteLength !== args[0] * args[1] * 4 ||
      args[8] < 1 || args[9] < 1 || args[8] * args[9] > 512000) throw new Error('Invalid lens size')
    try {
      const queued = sample ? Date.now() : 0
      const task = new taskpool.Task(raster, ink, args, sample, queued)
      // The next spring frame needs the same texture. Transfer only the result.
      task.setTransferList([])
      const result = await taskpool.execute(task, sample < 0 ? taskpool.Priority.IDLE : taskpool.Priority.MEDIUM)
      if (sample) console.info('[mobile-core] Dock task', sample, 'elapsedMs', Date.now() - queued,
        'cpuMs', task.cpuDuration, 'totalMs', task.totalDuration)
      return result as ArrayBuffer
    } catch (failure) {
      throw new Error('Dock worker unavailable (' + (failure as Error).message + ')')
    }
  }
}
