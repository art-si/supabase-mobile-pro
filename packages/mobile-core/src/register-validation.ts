export interface PlatformPasswordPolicy {
  minLength: number
  complex: boolean
}

export function passwordPolicyError(password: string, policy: PlatformPasswordPolicy): string {
  if (!password) return '请输入密码'
  if (password.length < policy.minLength) return `密码至少需要 ${policy.minLength} 位`
  if (policy.complex && !(
    /[A-Z]/.test(password)
    && /[a-z]/.test(password)
    && /\d/.test(password)
    && /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)
  )) return '密码须包含大写字母、小写字母、数字和特殊字符'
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
