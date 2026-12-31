export interface PlatformPasswordPolicy {
  minLength: number
  complex: boolean
}

export const defaultPasswordPolicy: Readonly<PlatformPasswordPolicy> = { minLength: 6, complex: false }

export async function fetchPasswordPolicy(read: (path: string) => Promise<unknown>) {
  const rules = { ...defaultPasswordPolicy }
  const rows = await read('/rest/v1/sys_param?select=param_key,param_value&param_key=in.(security.password.min_length,security.password.require_complex)&enabled=eq.true').catch(() => [])
  if (!Array.isArray(rows)) return rules
  for (const row of rows) {
    const value = String(row?.param_value ?? '').trim().toLowerCase()
    if (row?.param_key === 'security.password.min_length' && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0) rules.minLength = Number(value)
    if (row?.param_key === 'security.password.require_complex') rules.complex = value === 'true' || value === '1'
  }
  return rules
}

export function passwordPolicyHint(policy: PlatformPasswordPolicy) {
  return '至少 ' + policy.minLength + ' 位' + (policy.complex ? '，含大小写字母、数字和特殊字符' : '')
}

export function recoveryTitle(complete: boolean, sent: boolean, resetting: boolean) {
  return complete ? '密码已重置' : sent ? '请查收邮件' : resetting ? '设置新密码' : '找回密码'
}

export function hasPasswordComplexity(password: string) {
  return /[A-Z]/.test(password)
    && /[a-z]/.test(password)
    && /\d/.test(password)
    && /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)
}

export function passwordPolicyError(password: string, policy: PlatformPasswordPolicy): string {
  if (!password) return '请输入密码'
  if (password.length < policy.minLength) return `密码至少需要 ${policy.minLength} 位`
  if (policy.complex && !hasPasswordComplexity(password)) return '密码须包含大写字母、小写字母、数字和特殊字符'
  return ''
}

export function registrationEmailError(email: string): string {
  if (!email) return '请输入邮箱'
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : '请输入正确的邮箱'
}

export function passwordConfirmationError(password: string, confirmation: string): string {
  if (!confirmation) return '请再次输入密码'
  return password === confirmation ? '' : '两次输入的密码不一致'
}
