import { abortJsonRequest, getSystemFontScale, reserveJsonRequest, sendJsonRequest } from '@/uni_modules/mobile-pro-harmony'
import { harmonyTypeRoles } from './harmony-type-roles'
import { setJsonTransport } from './json-request'
import { setNativeTextStyles } from './system-insets'

function decodeBody(body: string): unknown {
  if (!body) return ''
  try { return JSON.parse(body) } catch { return body }
}

function decodeHeaders(headers: string): Record<string, string> {
  const values: Record<string, string | string[]> = JSON.parse(headers)
  return Object.fromEntries(Object.entries(values).map(([key, value]) =>
    [key, Array.isArray(value) ? value.join(', ') : value]))
}

export function installHarmonyServices() {
  setNativeTextStyles(() => {
    const scale = getSystemFontScale()
    if (!Number.isFinite(scale) || scale <= 0) return {}
    return Object.fromEntries(Object.entries(harmonyTypeRoles).map(([role, size]) =>
      ['--mobile-type-' + role, String(Math.round(size * scale * 100) / 100) + 'px']))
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
