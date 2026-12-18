import { directoryRequest, parseApplicationDirectory, type DirectoryApplication } from './application-directory'
import { isLocalWorkspacePreview, requestWorkspaceAccess, returnToWorkspaceFrame } from './workspace-sso'
import { createWorkspaceQueryClient } from './workspace-query-client'

export type Lookup = {
  code: string
  title: string
  list: string
  table: string
  permission: string
  fields: { key: string; label: string }[]
  features?: ModuleFeature[]
  filter?: { key: string; value: string }
}

export type ModuleFeature = { name: string; group: string; icon: string; lookup?: boolean; page?: string }

const api = String(import.meta.env.VITE_PLATFORM_API_URL || '').trim().replace(/\/$/, '')
const key = String(import.meta.env.VITE_PLATFORM_API_PUBLIC_KEY || '').trim()
const origin = String(import.meta.env.VITE_MOBILE_WORKSPACE_ORIGIN || '').trim()
export const leaveLookup = () => returnToWorkspaceFrame(origin)
export const batchSize = 20

export type LookupSource = {
  read: (offset: number, term: string) => Promise<{ rows: Record<string, unknown>[]; more: boolean }>
  connect?: () => Promise<string | null>
  applications?: () => Promise<DirectoryApplication[]>
  leave: () => void
  dispose: () => void
}

export function createLookup(spec: Lookup): LookupSource {
  if (isLocalWorkspacePreview() && new URLSearchParams(window.location.search).get('workspaceQuery') === '1') {
    return createWorkspaceQueryClient(spec.code, origin)
  }
  let access = ''
  let generation = 0
  let pending: AbortController | undefined
  let handshake: Promise<string | null> | undefined
  function connect() {
    if (access) return Promise.resolve(access)
    const started = generation
    handshake ??= requestWorkspaceAccess({ app: spec.code, api, workspaceOrigin: origin }).then(token => {
      if (token && started === generation) access = token
      return token
    }).finally(() => { handshake = undefined })
    return handshake
  }
  function dispose() {
    generation++
    pending?.abort()
    access = ''
  }
  type Call = (path: string, data?: object) => Promise<unknown>
  async function authorized<T>(use: (list: DirectoryApplication[], call: Call) => Promise<T>) {
    if (!/^https:\/\/[a-z0-9.-]+$/.test(api) || !/^sb_publishable_[a-z0-9_-]+$/i.test(key) || !origin) {
      throw new Error('移动服务尚未配置，请联系管理员。')
    }
    const id = ++generation
    pending?.abort()
    const controller = new AbortController()
    pending = controller
    const check = () => {
      if (controller.signal.aborted || id !== generation) throw new Error('请求已取消，请重试。')
    }
    if (!access) {
      const token = await connect()
      check()
      if (!token) throw new Error('请从已登录的移动工作台打开。')
      access = token
    }
    const timer = window.setTimeout(() => controller.abort(), 20000)
    async function call(path: string, data?: object) {
      check()
      const response = await fetch(api + path, {
        signal: controller.signal, redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
        method: data ? 'POST' : 'GET',
        headers: { apikey: key, Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
        body: data ? JSON.stringify(data) : undefined,
      })
      if (response.status === 401) throw new Error('登录已过期，请返回工作台重新进入。')
      if (!response.ok) throw new Error(response.status === 403 ? '当前账号没有查看权限。' : '读取失败，请稍后重试。')
      return response.json()
    }
    try {
      const status = await call('/functions/v1/check_user_status', {})
      if (status?.allowed !== true) throw new Error('账号暂时不可用，请返回工作台。')
      const list = parseApplicationDirectory(await call('/rest/v1/rpc/get_accessible_applications', directoryRequest()))
      const item = list.find(row => row.code === spec.code)
      if (!item?.visible || !item.available || item.trustedOrigin !== location.origin ||
          new URL(item.url).pathname !== location.pathname) throw new Error('移动入口已变更，请返回工作台刷新。')
      const result = await use(list, call)
      check()
      return result
    } catch (err) {
      if (id === generation && err instanceof Error && /过期|权限|变更|账号暂时/.test(err.message)) access = ''
      throw err
    } finally { window.clearTimeout(timer) }
  }
  function read(offset: number, term: string) {
    return authorized(async (_, call) => {
      if (await call('/rest/v1/rpc/current_has_permission', { p_permission: spec.permission }) !== true) {
        throw new Error('当前账号没有查看权限。')
      }
      const params = new URLSearchParams({
        select: ['id', 'status', ...spec.fields.map(f => f.key)].join(','),
        order: spec.fields[0].key + '.desc,id.desc', offset: String(offset), limit: String(batchSize + 1),
      })
      // Only a literal, single-field document number is accepted. No raw filter expressions.
      const query = term.trim()
      if (query && !/^[a-zA-Z0-9\u4e00-\u9fff./ -]{1,64}$/.test(query)) throw new Error('请输入编号中的文字、数字、点、斜线或短横线。')
      if (query) params.set(spec.fields[0].key, 'ilike.*' + query + '*')
      if (spec.filter) params.set(spec.filter.key, 'eq.' + spec.filter.value)
      const data = await call('/rest/v1/' + spec.table + '?' + params.toString())
      if (!Array.isArray(data) || data.some(item => !item?.id || typeof item.status !== 'string')) {
        throw new Error('未能核对业务数据，请刷新。')
      }
      return { rows: data.slice(0, batchSize) as Record<string, unknown>[], more: data.length > batchSize }
    })
  }
  return { read, connect, applications: () => authorized(async list => list), dispose, leave: leaveLookup }
}
