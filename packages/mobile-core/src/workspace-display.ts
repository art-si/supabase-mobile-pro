// H5 and packaged WebViews. This channel carries presentation only, never a session.
import { inheritAppearanceMode, parseAppearanceMode, useAppearancePreference } from './appearance-preference'
import { normalizeDisplay, useDisplaySettings } from './display-settings'
import { THEME_PRESETS, workspacePreset, type ThemePresetId } from './theme'
import { packageOrigin } from './workspace-delivery'
import { onBeforeUnmount, watch } from 'vue'

const channel = 'mobile-display-v1'
const parameter = 'workspaceDisplay'

export function useWorkspaceDisplay(frame: () => HTMLIFrameElement | undefined, preset: () => ThemePresetId) {
  const display = useDisplaySettings()
  const { mode } = useAppearancePreference()
  const snapshot = () => ({ type: channel, preset: preset(), mode: mode.value, display: normalizeDisplay(display?.settings) })
  function send() {
    const child = frame()
    if (!child?.contentWindow || !child.src) return
    child.contentWindow.postMessage(snapshot(), new URL(child.src).origin)
  }
  function ready(event: MessageEvent) {
    const child = frame()
    if (event.data !== channel || !child?.src || event.source !== child.contentWindow) return
    if (event.origin === new URL(child.src).origin) send()
  }
  window.addEventListener('message', ready)
  onBeforeUnmount(() => window.removeEventListener('message', ready))
  watch(snapshot, send)

  // Independently signed-in clients can also open in this tab, without a frame.
  return (destination: string) => {
    const url = new URL(destination, location.href)
    url.searchParams.set(parameter, JSON.stringify(snapshot()))
    return url.href
  }
}

let listening = false
export function receiveWorkspaceDisplay(display: NonNullable<ReturnType<typeof useDisplaySettings>>) {
  if (listening) return
  listening = true
  const configured = String(import.meta.env.VITE_MOBILE_WORKSPACE_ORIGIN || '').trim()
  const host = import.meta.env.VITE_WORKSPACE_PAGES_APPS && new URLSearchParams(location.search).get('workspaceShell') === '1'
    ? packageOrigin : configured
  if (!host || host === 'null') return
  function apply(data: unknown) {
    if (!data || typeof data !== 'object') return
    const input = data as Record<string, unknown>
    const preset = THEME_PRESETS.find(option => option.id === input.preset)
    const mode = parseAppearanceMode(input.mode)
    if (input.type !== channel || !preset || !mode || !input.display || typeof input.display !== 'object') return
    display.inherit(input.display)
    workspacePreset.value = preset.id
    inheritAppearanceMode(mode)
  }
  if (window.parent !== window) {
    window.addEventListener('message', event => {
      if (event.source === window.parent && event.origin === host) apply(event.data)
    })
    window.parent.postMessage(channel, host)
    return
  }
  const url = new URL(location.href)
  const raw = url.searchParams.get(parameter)
  if (!raw) return
  url.searchParams.delete(parameter)
  history.replaceState(history.state, '', url.href)
  if (raw.length > 1024 || !document.referrer || new URL(document.referrer).origin !== host) return
  try { apply(JSON.parse(raw)) } catch { /* Ignore malformed presentation data. */ }
}
