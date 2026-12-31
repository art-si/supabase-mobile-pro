import { readRecord } from '../../data/api-values.ts'
import type { BusinessSession } from '../../../stores/session/business-auth'
import { parseMobileOAuthChannels } from '../../../api/auth/mobile-oauth.ts'
import { sessionToken } from '../../../stores/session/session-snapshot.ts'
import { UserFacingError } from '../../errors/user-facing-error.ts'

export const huaweiProvider = 'custom:huawei'

// The same public policy drives the workbench and each standalone business app.
export function huaweiPolicy(response: unknown) {
  if (!Array.isArray(response) || response.length !== 1) return
  const raw = readRecord(response[0])?.param_value
  let site
  try { site = readRecord(typeof raw === 'string' ? JSON.parse(raw) : raw) }
  catch { return }
  if (!site || site.maintenanceEnabled === true || !Array.isArray(site.authChannels)) return
  const row = site.authChannels.find(entry => entry?.key === 'huawei')
  if (!row || row.provider !== huaweiProvider) return
  if (row.enabled === false) return { pending: true as const }
  const channel = parseMobileOAuthChannels(site.authChannels).find(item =>
    item.key === 'huawei' && item.provider === huaweiProvider)
  if (channel) return { pending: false as const, channel }
}

/** The auth server's code exchange is the only source of session and identity data. */
export function huaweiGrant(value: unknown): BusinessSession {
  const grant = readRecord(value)
  const user = readRecord(grant?.user)
  const access = sessionToken(grant?.access_token)
  const refresh = sessionToken(grant?.refresh_token)
  const id = sessionToken(user?.id)
  const identities = user?.identities
  // app_metadata.provider can name the original password identity after linking.
  if (!access || !refresh || !id ||
      !Array.isArray(identities) || !identities.some(item =>
        item?.provider === huaweiProvider && (!item.user_id || item.user_id === id))) {
    throw new UserFacingError('华为帐号与返回的登录信息不匹配，请重试')
  }
  return {
    access_token: access, refresh_token: refresh,
    expires_at: typeof grant?.expires_at === 'number' ? grant.expires_at : undefined,
    expires_in: typeof grant?.expires_in === 'number' ? grant.expires_in : undefined,
    user: {
      id,
      email: typeof user?.email === 'string' ? user.email : undefined,
      phone: typeof user?.phone === 'string' ? user.phone : undefined,
      user_metadata: readRecord(user?.user_metadata),
      app_metadata: readRecord(user?.app_metadata),
    },
  }
}
