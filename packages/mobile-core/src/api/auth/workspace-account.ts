import { UserFacingError } from '../../utils/errors/user-facing-error.ts'
import { createSupabaseRest } from '../transport/supabase-rest'
import { fromWorkspace, hasWorkspaceLaunch, requestWorkspaceAccess, returnToWorkspaceFrame } from '../../utils/workspace/workspace-sso'

const origin = String(import.meta.env.VITE_MOBILE_WORKSPACE_ORIGIN || '').trim()
const api = String(import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '')
const client = createSupabaseRest(api, String(import.meta.env.VITE_SUPABASE_KEY || '').trim())

export function workspaceAccount() {
  // #ifdef H5
  return !!origin && window.parent !== window && (hasWorkspaceLaunch() || fromWorkspace(origin))
  // #endif
  // #ifndef H5
  return false
  // #endif
}

export function leaveWorkspace() {
  return workspaceAccount() && returnToWorkspaceFrame(origin)
}

// These Pinia clients own their profile checks, not the workspace refresh credential.
export async function requestWorkspaceSession(app: string, receiveScope?: (scope: string) => void) {
  if (!workspaceAccount()) throw new UserFacingError('请从工作台重新进入。')
  const token = await requestWorkspaceAccess({ app, api, workspaceOrigin: origin, receiveScope })
  if (!token) throw new UserFacingError('当前账号没有此应用的访问权限。')
  const status = await client.request<{ allowed?: boolean }>('/functions/v1/check_user_status', { method: 'POST', body: {}, token })
  if (status?.allowed !== true) throw new UserFacingError('当前账号暂时无法进入该应用。')
  const user = await client.request<{ id: string; email?: string }>('/auth/v1/user', { token })
  if (!user?.id) throw new UserFacingError('无法确认账号，请重新进入。')
  // Revalidate through the owner periodically. Only the owner rotates its session.
  const expires = Math.floor(Date.now() / 1000) + 600
  return { access_token: token, refresh_token: '', user, expires_at: expires, expires_in: 600 }
}
