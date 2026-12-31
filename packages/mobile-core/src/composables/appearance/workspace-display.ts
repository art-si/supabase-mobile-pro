// H5 and packaged WebViews. Frame messages never carry a session.
import { bindAndroidFrameBack, createAndroidBackHandler } from '../../utils/navigation/android-back'
import { inheritAppearanceMode, onAppearanceModeEdit, parseAppearanceMode, useAppearancePreference } from './appearance-preference'
import { acceptProductAppearance } from '../../utils/appearance/product-appearance'
import { normalizeDisplay, useDisplaySettings } from '../../stores/appearance/display-settings'
import { THEME_PRESETS, workspacePreset, type ThemePresetId } from '../../stores/appearance/theme'
import { packageOrigin } from '../../utils/workspace/workspace-delivery'
import { onBeforeUnmount, watch } from 'vue'

const channel = 'mobile-display-v1'
const edit = 'mobile-display-edit-v1'
const parameter = 'workspaceDisplay'
const backReady = 'mobile-frame-back-ready-v1'
const goBack = 'mobile-frame-back-v1'
const closeFrame = 'mobile-frame-close-v1'

export function useWorkspaceDisplay(frame: () => HTMLIFrameElement | undefined, preset: () => ThemePresetId, close?: () => void, share = () => true) {
  const display = useDisplaySettings()
  const { mode } = useAppearancePreference()
  const snapshot = () => ({ type: channel, preset: preset(), mode: mode.value, display: normalizeDisplay(display?.settings) })
  function send() {
    const child = frame()
    if (!child?.contentWindow || !child.src || !share()) return
    child.contentWindow.postMessage(snapshot(), new URL(child.src).origin)
  }
  let backTarget: Window | undefined
  if (close) {
    onBeforeUnmount(bindAndroidFrameBack(canGoBack => {
      const child = frame()
      if (!child?.contentWindow || !child.src || !child.getClientRects().length) return false
      if (backTarget === child.contentWindow) {
        child.contentWindow.postMessage(goBack, new URL(child.src).origin)
      } else if (canGoBack) {
        // Older online clients still participate in WebView's joint history.
        window.history.back()
      } else close()
      return true
    }))
  }
  function ready(event: MessageEvent) {
    const child = frame()
    if (!child?.src || !child.contentWindow || event.source !== child.contentWindow) return
    if (event.origin === 'null' || event.origin !== new URL(child.src).origin) return
    if (event.data === channel) { backTarget = undefined; send() }
    else if (event.data === backReady) backTarget = child.contentWindow
    else if (event.data === closeFrame && backTarget === child.contentWindow) close?.()
    else if (share() && display && event.data?.type === edit) acceptProductAppearance(display, event.data)
  }
  window.addEventListener('message', ready)
  onBeforeUnmount(() => window.removeEventListener('message', ready))
  watch(snapshot, send)
}

let listening = false
export function receiveWorkspaceDisplay(display: NonNullable<ReturnType<typeof useDisplaySettings>>) {
  if (listening) return
  listening = true
  const configured = String(import.meta.env.VITE_MOBILE_WORKSPACE_ORIGIN || '').trim()
  const host = import.meta.env.VITE_WORKSPACE_PAGES_APPS && new URLSearchParams(location.search).get('workspaceShell') === '1'
    ? packageOrigin : configured
  if (!host || host === 'null') return
  let connected = false
  function apply(data: unknown) {
    if (!data || typeof data !== 'object') return
    const input = data as Record<string, unknown>
    const preset = THEME_PRESETS.find(option => option.id === input.preset)
    const mode = parseAppearanceMode(input.mode)
    if (input.type !== channel || !preset || !mode || !input.display || typeof input.display !== 'object') return
    display.inherit(input.display, true)
    workspacePreset.value = preset.id
    inheritAppearanceMode(mode)
    connected = true
  }
  if (window.parent !== window) {
    const back = createAndroidBackHandler(async () => window.parent.postMessage(closeFrame, host), true)
    display.onEdit(changes => {
      if (connected) window.parent.postMessage({ type: edit, changes }, host)
    })
    onAppearanceModeEdit(mode => {
      if (connected) window.parent.postMessage({ type: edit, mode }, host)
    })
    // A packaged child can own its own login. Its back protocol works
    // independently of any display snapshot or appearance edits.
    const packaged = host === packageOrigin
    window.addEventListener('message', event => {
      if (event.source !== window.parent || event.origin !== host) return
      if (event.data === goBack && packaged) { void back(); return }
      apply(event.data)
    })
    window.parent.postMessage(channel, host)
    if (packaged) window.parent.postMessage(backReady, host)
    return
  }
  const url = new URL(location.href)
  // Strip a legacy handoff without applying another login's preferences.
  if (url.searchParams.has(parameter)) {
    url.searchParams.delete(parameter)
    history.replaceState(history.state, '', url.href)
  }
}
