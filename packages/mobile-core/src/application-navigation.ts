import { openNativeWebsite } from './external-links'
import {mobileDestination,type DirectoryApplication} from './application-directory'
// #ifdef H5
import { fromWorkspace, isPreviewWorkspaceOrigin, returnToWorkspaceFrame, switchWorkspaceFrame } from './workspace-sso'
// #endif

/** Only the configured origin is trusted for SSO. An optional return path is not an authority. */
export function workspaceConnection() {
  const unavailable = { origin: '', returnUrl: '' }
  // #ifdef H5
  try {
    const raw = String(import.meta.env.VITE_MOBILE_WORKSPACE_ORIGIN || '').trim()
    if (!raw || /[\\?#\s]/.test(raw)) return unavailable
    const workspace = new URL(raw)
    const loopback = isPreviewWorkspaceOrigin(workspace) || (import.meta.env.DEV && workspace.protocol === 'http:' &&
      (workspace.hostname === 'localhost' || workspace.hostname === '127.0.0.1'))
    if ((workspace.protocol !== 'https:' && !loopback) || workspace.username || workspace.password ||
        workspace.href !== workspace.origin + '/') return unavailable
    const origin = workspace.origin
    const fallback = { origin, returnUrl: workspace.href }
    // Permit an operator-defined deployment subpath, never an address supplied by the opener or URL.
    const target = String(import.meta.env.VITE_MOBILE_WORKSPACE_URL || '').trim()
    if (!target || /[\\?#\s]/.test(target)) return fallback
    try {
      const url = new URL(target)
      if (url.origin === origin && !url.username && !url.password) return { origin, returnUrl: url.href }
    } catch { /* A malformed return URL must not disable the trusted channel. */ }
    return fallback
  } catch { return unavailable }
  // #endif
  // #ifndef H5
  return unavailable
  // #endif
}

/** Only a completed handoff authorizes a return control. A launch query alone is not proof. */
export function workspaceBackAction() {
  // #ifdef H5
  const { origin, returnUrl } = workspaceConnection()
  if (fromWorkspace(origin)) {
    return () => {
      if (!returnToWorkspaceFrame(origin)) window.location.assign(returnUrl)
    }
  }
  // #endif
  return undefined
}

export async function openBusinessApp(entry:DirectoryApplication) {
  const url = mobileDestination(entry)
  if (!url) throw new Error('该平台移动版暂未开放')
  // #ifdef H5
  if (window.parent !== window) {
    const { origin } = workspaceConnection()
    if (!fromWorkspace(origin) || !switchWorkspaceFrame(origin, entry.code)) throw new Error('请返回工作台后重新选择应用')
    return
  }
  // Use the owning workbench for packaged modules, never their legacy query document.
  const { returnUrl } = workspaceConnection()
  if (returnUrl && import.meta.env.VITE_WORKSPACE_PAGES_APPS && !entry.trustedOrigin &&
      url === new URL(entry.code + '/', returnUrl).href) {
    const clients = String(import.meta.env.VITE_WORKSPACE_PAGES_APPS).split(',')
    const destination = clients.includes(entry.code)
      ? 'apps/' + entry.code + '/' : '#/pages/home/index?app=' + encodeURIComponent(entry.code)
    window.location.assign(new URL(destination, returnUrl).href)
    return
  }
  window.location.assign(url)
  // #endif
  // #ifdef APP && VUE3-VAPOR
  await openNativeWebsite(url)
  // #endif
  // #ifdef MP-WEIXIN
  await uni.navigateToMiniProgram({appId:entry.appId,path:entry.url})
  // #endif
}
