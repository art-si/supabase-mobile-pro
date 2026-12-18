/** The directory exposes only launch data. Audience IDs never belong in the client handoff. */
export interface WorkspaceLaunch {
  mode: 'builtin' | 'online' | 'standalone'
  status: 'active' | 'maintenance' | 'disabled'
  login: 'shared' | 'separate'
  link: string
  fallback: 'online' | 'store'
  storeUrl: string
}

export const packageOrigin = 'https://workspace.artsi.invalid'
export function packageTarget(): string {
  // #ifdef H5
  const os = import.meta.env.VITE_WORKSPACE_PACKAGE_TARGET
  if (os === 'android' || os === 'ios' || os === 'harmony') return os
  // #endif
  return ''
}

// A hosted client inherits the verified shell's audience, while its assets
// remain online. A standalone page must never infer a platform from its URL.
let shellPlatform = ''
export function bindDirectoryPlatform(origin: string, platform: unknown) {
  shellPlatform = origin === packageOrigin &&
    (platform === 'android' || platform === 'ios' || platform === 'harmony') ? platform : ''
}
export function directoryPlatform() {
  return packageTarget() || shellPlatform || 'h5'
}

export function validStoreLink(value:string) {
  return value.length <= 1024 && /^https:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[a-zA-Z0-9/_~.?=&%+-]*)?$/.test(value)
}

export function validLaunchLink(value:string) {
  if (!value || value.length > 512) return false
  if (/^https:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[A-Za-z0-9/_~.-]*)?$/.test(value)) return true
  return /^[a-z][a-z0-9-]{1,48}:\/\/open(?:\/[a-zA-Z0-9/_-]+)?$/.test(value) &&
    !/^(?:http|https|data|file|intent|content|blob|javascript|market|about|chrome|sms|tel|mailto|vbscript|capacitor|ftp|ws|wss):/.test(value)
}

function isRecord(raw:unknown): raw is Record<string,unknown> {
  return !!raw && typeof raw === 'object' && !Array.isArray(raw)
}
export function readLaunch(raw:unknown): WorkspaceLaunch | null {
  if (!isRecord(raw)) return null
  const {mode,status,login,link,fallback,storeUrl} = raw
  if ((mode !== 'builtin' && mode !== 'online' && mode !== 'standalone') ||
      (status !== 'active' && status !== 'maintenance' && status !== 'disabled') ||
      (login !== 'shared' && login !== 'separate') || (fallback !== 'online' && fallback !== 'store') ||
      typeof storeUrl !== 'string' || typeof link !== 'string' ||
      (mode === 'standalone' && (login !== 'separate' || !validLaunchLink(link) ||
        (fallback === 'store' && !validStoreLink(storeUrl))))) return null
  return { mode, status, login, link, fallback, storeUrl }
}

export function launchMap(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const profiles:Record<string,WorkspaceLaunch | null> = {}
  for (const [id, raw] of Object.entries(value)) {
    if (/^[a-z][a-z0-9-]{0,63}$/.test(id) && id !== 'constructor' && id !== 'prototype') profiles[id]=readLaunch(raw)
  }
  return profiles
}
