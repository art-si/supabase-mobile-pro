// #ifdef APP-ANDROID || APP-HARMONY
import { beginFileClipboard, publishFileClipboard, releaseFileClipboard } from '@/uni_modules/mobile-pro-links'
import { mobileFileFromPath, type MobileFile } from '../picker/mobile-file-picker'
import { UserFacingError } from '../../errors/user-facing-error'

const limit = 20 * 1024 * 1024
const errors: Record<string, string> = {
  empty: '剪贴板中没有可粘贴的图片或 PDF',
  denied: '系统未允许访问，请重新点击粘贴或改用选择附件',
  busy: '正在处理上一次操作，请稍后重试',
  size: '请使用单个不超过 20 MB、合计不超过 40 MB 的附件，图片请控制在 1600 万像素以内',
  name: '文件名无效，请改用选择附件',
  type: '仅支持 PNG、JPEG、GIF、WebP 图片或 PDF 文件',
  count: '一次最多粘贴 8 个文件',
  network: '图片读取失败，请刷新后重试',
  timeout: '操作已超时，请重新点击或改用选择附件',
  io: '附件读取失败，请重新选择',
}
function fail(reason: string): never {
  throw new UserFacingError(Object.hasOwn(errors, reason) ? errors[reason] : errors.io)
}
function matchesType(name: string, content: ArrayBuffer): boolean {
  const bytes = new Uint8Array(content)
  const prefix = (offset: number, marker: number[]) => marker.every((value, i) => bytes[offset + i] === value)
  switch (name.slice(name.lastIndexOf('.') + 1).toLowerCase()) {
    case 'png': return prefix(0, [137,80,78,71,13,10,26,10])
    case 'jpeg':
    case 'jpg': return prefix(0, [255,216,255])
    case 'webp': return prefix(0, [82,73,70,70]) && prefix(8, [87,69,66,80])
    case 'gif': return prefix(0, [71,73,70,56,55,97]) || prefix(0, [71,73,70,56,57,97])
    case 'pdf': return prefix(0, [37,80,68,70,45])
    default: return false
  }
}
async function loadFiles(raw: string, active: () => boolean): Promise<MobileFile[]> {
  if (raw.length > 65536 || !raw.startsWith('[')) fail(raw)
  const entries: unknown = JSON.parse(raw)
  if (!Array.isArray(entries) || !entries.length || entries.length > 8) fail('count')
  const files: MobileFile[] = []
  let total = 0
  for (const entry of entries as unknown[]) {
    if (!active()) return []
    if (!entry || typeof entry !== 'object' || !('name' in entry) || !('path' in entry)) fail('io')
    const { name, path } = entry
    if (typeof name !== 'string' || !name || name.trim() !== name || name.length > 200 ||
        /[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name)) fail('name')
    if (typeof path !== 'string' || !path.startsWith('/') || path.includes('..') ||
        !/\/(?:pro-clip\/clip-[a-zA-Z0-9-]+\.(?:part|png|jpeg|gif|webp)|pro-clip-[0-9-]+\.part)$/.test(path)) fail('io')
    const file = await mobileFileFromPath(path, name, limit)
    total += file.size
    if (total > 2 * limit) fail('size')
    const bytes = await file.arrayBuffer()
    if (!matchesType(name, bytes)) fail('type')
    files.push({ name, size: bytes.byteLength, arrayBuffer: () => Promise.resolve(bytes) })
  }
  return files
}

let sequence = 0
/** Create once per attachment page. No clipboard or network access until a tap. */
export function createFileClipboard() {
  let pending = ''
  let stop: (() => void) | undefined
  function cancel() {
    const id = pending
    pending = ''
    stop?.()
    stop = undefined
    if (id) releaseFileClipboard(id)
  }
  async function run(
    active: () => boolean,
    copy?: { url: string; verify: (bytes: ArrayBuffer) => boolean },
  ): Promise<MobileFile[] | undefined> {
    if (pending || !active()) return
    const id = Date.now() + '-' + (++sequence)
    pending = id
    const valid = () => pending === id && active()
    const stopped = new Promise<undefined>((resolve) => { stop = () => resolve(undefined) })
    let expired = false
    const timeout = setTimeout(() => {
      if (pending === id) { expired = true; cancel() }
    }, 90000)
    async function process(): Promise<MobileFile[] | undefined> {
      const result = await beginFileClipboard(id, !copy, copy?.url ?? '')
      if (!valid() || result === 'cancel') return
      const files = await loadFiles(result, valid)
      if (!valid()) return
      if (copy) {
        if (files.length !== 1 || !copy.verify(await files[0].arrayBuffer())) fail('type')
        if (!valid()) return
        const reply = await publishFileClipboard(id)
        if (!valid() || reply === 'cancel') return
        if (reply !== 'ok') fail(reply)
      }
      return files
    }
    try {
      const output = await Promise.race([process(), stopped])
      if (expired && active()) fail('timeout')
      return output
    } catch (cause) {
      if (expired && active()) fail('timeout')
      if (!valid()) return
      if (cause instanceof UserFacingError) throw cause
      fail('io')
    } finally {
      clearTimeout(timeout)
      if (pending === id) cancel()
    }
  }
  return {
    cancel,
    read: (active: () => boolean) => run(active),
    async copy(url: string, verify: (bytes: ArrayBuffer) => boolean, active: () => boolean) {
      return Boolean(await run(active, { url, verify }))
    },
  }
}
// #endif
