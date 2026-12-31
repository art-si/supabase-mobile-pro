import { readPublicAuthBrand, type PublicAuthBrand } from '../../utils/account/login/public-auth-brand.ts'
import { readRecord, readText } from '../../utils/data/api-values.ts'
import { UserFacingError } from '../../utils/errors/user-facing-error.ts'

export interface LoginAvailability {
  maintenance: boolean
  maintenanceMessage?: string
  registration: boolean
  captcha: boolean
}

export type PublicLoginPolicy = LoginAvailability & PublicAuthBrand & {
  maintenanceMessage: string
  captchaSiteKey: string
  authChannels: unknown
  title: string
  subtitle: string
}

export interface PasswordAttempt<Policy extends PublicLoginPolicy> {
  isActive: () => boolean
  onPolicy: (policy: Policy) => void
  captchaSiteKey: string
  captchaToken: string
}

// Request without an account token. Do not cache this between opening a form and submitting it.
export async function readPublicLoginPolicy(read: (path: string) => Promise<unknown>): Promise<PublicLoginPolicy> {
  const rows = await read('/rest/v1/sys_param?select=param_value&param_key=eq.website.config&enabled=eq.true&limit=1')
  if (!Array.isArray(rows) || rows.length !== 1) throw new UserFacingError('暂时无法读取平台登录配置，请稍后重试')
  const raw = readRecord(rows[0])?.param_value
  let policy: Record<string, unknown> | undefined
  try {
    policy = readRecord(typeof raw === 'string' ? JSON.parse(raw) : raw)
  } catch {
    throw new UserFacingError('平台登录配置异常，请联系管理员')
  }
  if (!policy || typeof policy.captchaEnabled !== 'boolean' ||
      (policy.maintenanceEnabled != null && typeof policy.maintenanceEnabled !== 'boolean')) {
    throw new UserFacingError('平台登录配置不完整，请联系管理员')
  }
  return {
    ...readPublicAuthBrand(policy),
    title: readText(policy.loginTitle, 48),
    subtitle: readText(policy.loginSubtitle || policy.loginDescription, 160),
    captcha: policy.captchaEnabled,
    captchaSiteKey: policy.captchaType === 'turnstile' ? readText(policy.turnstileSiteKey, 100) : '',
    registration: policy.registerEnabled === true,
    maintenance: policy.maintenanceEnabled === true,
    maintenanceMessage: readText(policy.maintenanceMessage, 160),
    authChannels: policy.authChannels,
  }
}

// A challenge belongs to the site key that was active when it was issued.
export function currentCaptchaToken(
  policy: Pick<PublicLoginPolicy, 'captcha' | 'captchaSiteKey'>,
  siteKey: string,
  token: string,
) {
  return policy.captcha && policy.captchaSiteKey && policy.captchaSiteKey === siteKey ? token : ''
}

export function passwordLoginRequest(identifier: string, password: string, captchaToken: string) {
  const login = identifier.trim()
  const email = login.includes('@') ? login.toLowerCase() : ''
  const path = email ? '/auth/v1/token?grant_type=password' : '/functions/v1/login-with-phone'
  const body = email
    ? { email, password, ...(captchaToken ? { gotrue_meta_security: { captcha_token: captchaToken } } : {}) }
    : { phone: login, password, ...(captchaToken ? { captchaToken } : {}) }
  return { login, email, path, body }
}
