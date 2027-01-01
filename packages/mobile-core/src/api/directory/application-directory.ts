import { isRecord } from '../../utils/data/api-values'
import { directoryPlatform, launchMap, type WorkspaceLaunch } from '../../utils/workspace/workspace-delivery'
import { isLocalWorkspacePreview } from '../../utils/workspace/workspace-preview'

/** Runtime application directory shared by the workbench and the platform switcher. */
export interface DirectoryApplication {
  code: string
  shortName: string
  name: string
  description: string
  group: string
  icon: string
  iconUrl: string
  themeColor: string
  visible: boolean
  available: boolean
  url: string
  appId: string
  trustedOrigin: string
  workspace?: Record<string, WorkspaceLaunch | null>
  sort: number
}

export function directoryRequest(): Record<string, string> {
  let client = directoryPlatform()
  // #ifdef APP-HARMONY
  client = 'harmony'
  // #endif
  // #ifdef APP-ANDROID
  client = 'android'
  // #endif
  // #ifdef APP-IOS
  client = 'ios'
  // #endif
  // #ifdef MP-WEIXIN
  client = 'weixin'
  // #endif
  const mode = import.meta.env.MODE
  return {
    p_client: client,
    // Uni's on-demand H5 build sets DEV=false even with --mode development.
    p_environment: import.meta.env.DEV || isLocalWorkspacePreview()
      ? 'development'
      : mode === 'staging' || mode === 'pages'
        ? mode
        : 'production'
  }
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}
export function applicationCode(value: string) {
  return /^[a-z][a-z0-9-]{0,63}$/.test(value) && value !== 'constructor' && value !== 'prototype'
}
function validUrl(url: string, local: boolean) {
  if (/[\\\s@]/.test(url)) return false
  if (/^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?(?:\/.*)?$/i.test(url)) return true
  return local && /^http:\/\/(?:localhost|127\.0\.0\.1)(?::[0-9]{1,5})?(?:\/.*)?$/.test(url)
}

export function parseApplicationDirectory(payload: unknown): DirectoryApplication[] {
  if (!Array.isArray(payload)) throw new Error('平台返回的应用列表不完整，请重试')
  const seen = new Set<string>()
  const local = import.meta.env.DEV || isLocalWorkspacePreview()
  const list: DirectoryApplication[] = []
  for (const value of payload) {
    if (!isRecord(value)) throw new Error('平台目录返回格式异常')
    const row: Record<string, unknown> = value
    const code = text(row.code)
    if (!applicationCode(code) || seen.has(code)) continue
    seen.add(code)
    const workspace = launchMap(row.workspace)
    const profile = workspace?.[code]
    const available = row.available === true && (profile === undefined || profile?.status === 'active')
    const raw = text(row.baseUrl)
    const validPage = !raw || /^\/?[a-z0-9_-][^:\s\\]*$/i.test(raw)
    const appId =
      available && validPage && /^wx[0-9a-zA-Z]{16}$/.test(text(row.appId)) ? text(row.appId) : ''
    const url = !available ? '' : appId ? raw : validUrl(raw, local) ? raw : ''
    const origin = text(row.trustedOrigin)
    const trustedOrigin =
      row.appType !== 'external' &&
      origin &&
      /^https?:\/\/[^/]+$/.test(origin) &&
      (url === origin || url.startsWith(origin + '/'))
        ? origin
        : ''
    list.push({
      code,
      shortName: text(row.shortName) || code.toUpperCase(),
      name: text(row.name) || code.toUpperCase(),
      description: text(row.description),
      group: text(row.categoryName) || text(row.category),
      icon: /^[a-z0-9-]+:[a-z0-9-]+$/.test(text(row.icon)) ? text(row.icon) : '',
      iconUrl: validUrl(text(row.iconUrl), false) ? text(row.iconUrl) : '',
      themeColor: /^#[a-f0-9]{6}$/i.test(text(row.themeColor)) ? text(row.themeColor) : '',
      ...(workspace ? { workspace } : {}),
      visible: row.visible === true && profile !== null && profile?.status !== 'disabled',
      available,
      url,
      appId,
      trustedOrigin,
      sort: typeof row.sort === 'number' && Number.isFinite(row.sort) ? row.sort : Number.MAX_SAFE_INTEGER
    })
  }
  return list.sort((a, b) => a.sort - b.sort)
}

export function mobileDestination(entry: DirectoryApplication) {
  if (!entry.available || !entry.visible) return ''
  // #ifdef MP-WEIXIN
  return entry.appId
  // #endif
  // #ifndef MP-WEIXIN
  return entry.appId ? '' : entry.url
  // #endif
}

/** A built-in glyph is an offline cache, never an application list. */
export function directoryIcon(entry: DirectoryApplication, assets: object, base: string, suffix = '') {
  if (entry.iconUrl) return entry.iconUrl
  if (!entry.icon) return ''
  const [prefix, name] = entry.icon.split(':')
  if (prefix === 'ri' && Object.prototype.hasOwnProperty.call(assets, name))
    return base + name + suffix + '.png'
  return 'https://api.iconify.design/' + prefix + '/' + name + '.svg'
}

export const allCategories = '全部'
export function directoryCategories(items: readonly { group: string }[]) {
  return [...new Set([allCategories, ...items.map(item => item.group).filter(Boolean)])]
}

export function categoryItems<T extends { group: string }>(items: T[], category: string) {
  return category === allCategories ? items : items.filter(item => item.group === category)
}
