import { isRecordId } from '../../utils/data/record-id.ts'

export function phoneKey(value: string) {
  if (!/^\+?[\d ()-]+$/.test(value)) return ''
  return value.replace(/\D/g, '').replace(/^86(1\d{10})$/, '$1')
}

export function visibleProfileName(profile?: { displayName?: string; phone?: string; account?: string }) {
  const value = profile?.displayName?.trim() || ''
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return ''
  const number = phoneKey(value)
  if (number && [profile?.phone || '', profile?.account || ''].some(contact => phoneKey(contact) === number)) return ''
  return value
}

export function maskedAccount(identifier: string) {
  const email = /^([^@\s]+)@([^@\s]+)$/.exec(identifier)
  if (email) return email[1].slice(0, 1) + '•••@' + email[2]
  const phone = phoneKey(identifier.trim())
  if (phone.length >= 8 && phone.length <= 18) return phone.slice(0, 3) + '••••' + phone.slice(-4)
  return identifier
}

export function publicAvatar(value: unknown) {
  const avatar = typeof value === 'string' ? value.trim() : ''
  // The image request must never carry the account bearer token.
  return avatar.length <= 1800 && /^https:\/\/[a-z0-9.-]+(?::[0-9]{1,5})?\/[^\s\\]+$/i.test(avatar) && !avatar.includes('@') ? avatar : ''
}

export function accountProfilePath(id: string, includeContacts = false) {
  if (!isRecordId(id)) throw new Error('无法确认当前用户')
  const columns = 'user_name,nick_name,avatar' + (includeContacts ? ',user_email,user_phone' : '')
  return '/rest/v1/sys_user?select=' + columns + '&auth_user_id=eq.' + id + '&deleted_at=is.null&limit=1'
}
