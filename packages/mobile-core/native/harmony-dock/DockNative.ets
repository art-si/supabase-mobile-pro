import nativeDock from 'libmobile_pro_dock.so'
import { taskpool } from '@kit.ArkTS'

@Concurrent
function rasterWash(args: number[]): ArrayBuffer {
  return nativeDock.wash(args)
}

export async function paintWash(args: number[]): Promise<ArrayBuffer> {
  try {
    const task = new taskpool.Task(rasterWash, args)
    return await taskpool.execute(task, taskpool.Priority.MEDIUM) as ArrayBuffer
  } catch (failure) {
    // Keep the same fallback contract as a HAR without the extension.
    return new ArrayBuffer(0)
  }
}

// Identical interface to DockLens.ets for the project's TaskPool worker.
export class DockLens {
  private ink: ArrayBuffer
  constructor(ink: ArrayBuffer, args: number[]) {
    this.ink = ink
  }

  paint(args: number[]): ArrayBuffer {
    return nativeDock.paint(this.ink, args)
  }
}
