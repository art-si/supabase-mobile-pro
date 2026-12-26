import { UserFacingError } from './user-facing-error.ts'
import { fetchPasswordPolicy } from './register-validation.ts'
interface LoginPolicy {
  maintenance: boolean
  maintenanceMessage?: string
  registration: boolean
  captcha: boolean
}

type AccountRequest = (path: string, payload?: Record<string, unknown>, token?: string, method?: 'PUT') => Promise<unknown>

function record(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {}
}

// Public account endpoints never inherit an active account's access token.
export function createAccountAccess(send: AccountRequest, readLoginOptions: () => Promise<LoginPolicy>) {
  const publicRequest = (path: string, payload?: Record<string, unknown>) => send(path, payload, '')

  const loadPasswordRules = () => fetchPasswordPolicy(publicRequest)

  async function registerPlatformAccount(email: string, password: string) {
    const policy = await readLoginOptions()
    if (policy.maintenance) throw new UserFacingError(policy.maintenanceMessage || '平台正在维护，请稍后再试')
    if (!policy.registration) throw new UserFacingError('当前站点未开放注册')
    if (policy.captcha) throw new UserFacingError('当前注册接口未接入人机验证，暂不能注册')
    const result = record(await publicRequest('/functions/v1/register-and-sync-user', { email: email.trim().toLowerCase(), password }).catch(error => {
      const status = record(error).status
      if (status === 403) throw new UserFacingError('当前移动端地址未获注册授权')
      if (status === 409) throw new UserFacingError('该邮箱无法注册，请尝试登录或找回密码')
      if (status === 0) throw new UserFacingError('无法连接注册服务，请检查网络或移动端域名授权')
      throw error
    }))
    if (result.ok !== true) throw new UserFacingError('注册未完成，请稍后重试')
  }

  async function requestPlatformPasswordRecovery(email: string, redirect: string, challenge: string) {
    const policy = await readLoginOptions()
    if (policy.maintenance) throw new UserFacingError(policy.maintenanceMessage || '平台正在维护，请稍后再试')
    await publicRequest('/auth/v1/recover?redirect_to=' + encodeURIComponent(redirect), {
      email: email.trim().toLowerCase(), code_challenge: challenge, code_challenge_method: 's256'
    })
  }

  async function exchangeRecoveryCode(code: string, verifier: string) {
    const result = record(await publicRequest('/auth/v1/token?grant_type=pkce', { auth_code: code, code_verifier: verifier }))
    if (typeof result.access_token !== 'string' || !result.access_token) throw new UserFacingError('重置链接无效或已过期')
    return result.access_token
  }

  async function resetPlatformPassword(password: string, recoveryToken: string) {
    await send('/auth/v1/user', { password }, recoveryToken, 'PUT')
  }

  return { loadPasswordRules, registerPlatformAccount, requestPlatformPasswordRecovery, exchangeRecoveryCode, resetPlatformPassword }
}
