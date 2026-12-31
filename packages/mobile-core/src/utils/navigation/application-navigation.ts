import { openNativeWebsite } from './external-links'
import {mobileDestination,type DirectoryApplication} from '../../api/directory/application-directory'
// #ifdef H5
import { packageOrigin } from '../workspace/workspace-delivery'
import { fromWorkspace, hasConnectedWorkspace, returnToWorkspaceFrame, switchWorkspaceFrame, workspaceReturnLocation } from '../workspace/workspace-sso'
// #endif

/** Only the configured origin is trusted for SSO. An optional return path is not an authority. */
export function workspaceConnection() {
  const unavailable = { origin: '', returnUrl: '' }
  // #ifdef H5
  const raw = String(import.meta.env.VITE_MOBILE_WORKSPACE_ORIGIN || '').trim()
  if (!raw || /[\\?#\s]/.test(raw)) return unavailable
  const home = workspaceReturnLocation(raw)
  if (!home) return unavailable

  // An invalid deployment subpath must not disable the trusted channel.
  const target = String(import.meta.env.VITE_MOBILE_WORKSPACE_URL || '').trim()
  const returnUrl = target && !/[\\?#\s]/.test(target) ? workspaceReturnLocation(raw, target) : ''
  return { origin: new URL(home).origin, returnUrl: returnUrl || home }
  // #endif
  // #ifndef H5
  return unavailable
  // #endif
}

// #ifdef H5
export function workspaceFrameOrigin() {
  if (fromWorkspace(packageOrigin)) return packageOrigin
  const { origin } = workspaceConnection()
  return fromWorkspace(origin) ? origin : ''
}

/** Child apps own route parameters and messages. Only a verified parent may receive them. */
export function openWorkspacePage(path: string, message?: Record<string, string>) {
  if (window.parent !== window) {
    const origin = workspaceFrameOrigin()
    if (origin && message) window.parent.postMessage(message, origin)
    return
  }
  const { returnUrl } = workspaceConnection()
  if (!returnUrl) {
    uni.showToast({ title: '请先配置移动工作台地址', icon: 'none' })
    return
  }
  const target = new URL(returnUrl)
  target.hash = path
  window.location.assign(target.href)
}
// #endif

/** Only a completed handoff authorizes a return control. A launch query alone is not proof. */
export function workspaceBackAction() {
  // #ifdef H5
  const { origin, returnUrl } = workspaceConnection()
  if (hasConnectedWorkspace(origin)) {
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
