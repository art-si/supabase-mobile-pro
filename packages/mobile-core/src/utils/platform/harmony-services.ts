import {
  abortJsonRequest, getHarmonyWashBounds, getSystemFontScale, reserveJsonRequest, sendJsonRequest, watchSystemFontScale,
  abortMultipartUpload, reserveMultipartUpload, sendMultipartUpload, decodeDockInk, paintHarmonyDock, paintHarmonyWash,
} from '@/uni_modules/mobile-pro-harmony'
import { setHarmonyDockRenderer } from '../glass/dock/native-harmony-dock'
import { setHarmonyWashReader, setHarmonyWashPainter } from '../glass/dock/native-workspace-wash'
import { setMultipartUpload } from '../media/upload/upload-progress'
import { harmonyNarrowTextWidth, harmonyTypeRoles } from './harmony-type-roles'
import { setJsonTransport } from '../../api/transport/json-request'
import { refreshSystemInsets, setNativeTextStyles } from '../../composables/layout/system-insets'

function decodeBody(body: string): unknown {
  if (!body) return ''
  try { return JSON.parse(body) } catch { return body }
}

function decodeHeaders(headers: string): Record<string, string> {
  const values: Record<string, string | string[]> = JSON.parse(headers)
  return Object.fromEntries(Object.entries(values).map(([key, value]) =>
    [key, Array.isArray(value) ? value.join(', ') : value]))
}

let typeInstalled = false
let visualsInstalled = false

export function installHarmonyTextScale() {
  if (typeInstalled) return
  typeInstalled = true
  setNativeTextStyles(windowWidth => {
    const scale = getSystemFontScale()
    if (!Number.isFinite(scale) || scale <= 0) return {}
    const narrow = windowWidth != null && windowWidth <= harmonyNarrowTextWidth
    const styles = Object.fromEntries(Object.entries(harmonyTypeRoles).map(([role, size]) =>
      ['--mobile-type-' + role, String(Math.round(size[narrow ? 1 : 0] * scale * 100) / 100) + 'px']))
    styles['--mobile-text-scale'] = String(scale)
    return styles
  })
  watchSystemFontScale(refreshSystemInsets)
}

// Visual-only consumers keep their own transport and file upload adapters.
export function installHarmonyVisuals() {
  if (visualsInstalled) return
  visualsInstalled = true
  setHarmonyWashReader(getHarmonyWashBounds)
  setHarmonyWashPainter(paintHarmonyWash)
  setHarmonyDockRenderer({ decode: decodeDockInk, paint: paintHarmonyDock })
  installHarmonyTextScale()
}

export function installHarmonyServices() {
  installHarmonyVisuals()
  setMultipartUpload(options => {
    const id = reserveMultipartUpload()
    const listeners = new Set<(event: UniApp.OnProgressUpdateResult) => void>()
    let active = true
    sendMultipartUpload(id, options.filePath, options.url, options.name,
      JSON.stringify(options.header ?? {}), JSON.stringify(options.formData ?? {}), options.timeout ?? 60000,
      (totalBytesExpectedToSend, totalBytesSent) => {
        if (!active || totalBytesExpectedToSend <= 0) return
        const progress = 100 * totalBytesSent / totalBytesExpectedToSend
        for (const listener of listeners) listener({ progress, totalBytesExpectedToSend, totalBytesSent })
      }).then(reply => {
      if (active) options.success({ statusCode: reply.statusCode, data: reply.body, header: decodeHeaders(reply.headers) })
    }, failure => {
      if (active) options.fail({ errMsg: String(failure?.message || failure) })
    }).finally(() => { active = false; listeners.clear() })
    return {
      abort() {
        if (!active) return
        active = false
        listeners.clear()
        abortMultipartUpload(id)
      },
      onProgressUpdate(listener) { listeners.add(listener) },
      offProgressUpdate(listener) { if (listener) listeners.delete(listener); else listeners.clear() },
    }
  })
  setJsonTransport(options => {
    const id = reserveJsonRequest()
    const body = options.data == null ? null : typeof options.data === 'string' ? options.data : JSON.stringify(options.data)
    let active = true
    sendJsonRequest(id, options.url, options.method, JSON.stringify(options.header), body, options.timeout)
      .then(response => {
        if (active) options.success({ statusCode: response.statusCode, header: decodeHeaders(response.headers), data: decodeBody(response.body) })
      }, failure => {
        if (active) options.fail({ errMsg: String(failure?.message || failure) })
      }).finally(() => { active = false })
    return { abort() {
      if (!active) return
      active = false
      abortJsonRequest(id)
    } }
  })
}
