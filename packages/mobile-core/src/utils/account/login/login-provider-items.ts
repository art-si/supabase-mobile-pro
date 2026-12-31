import type { MobileOAuthChannel } from '../../../api/auth/mobile-oauth'

type Choice = Pick<MobileOAuthChannel, 'key' | 'label' | 'icon'> & { disabled: boolean; pending?: boolean }

/** Pending entries never enter the OAuth or account-binding channel lists. */
export function loginProviderItems(
  config: unknown,
  channels: readonly MobileOAuthChannel[],
  available: (channel: MobileOAuthChannel) => boolean,
): Choice[] {
  const items: Choice[] = []
  if (!Array.isArray(config)) return items
  const enabled = new Map(channels.map(channel => [channel.key, channel]))
  const seen = new Set<string>()
  for (const row of config) {
    if (typeof row?.key !== 'string') continue
    const key = row.key.trim().toLowerCase()
    if (seen.has(key)) continue
    const channel = enabled.get(key)
    if (channel) {
      items.push({ key, label: channel.label, icon: channel.icon, disabled: !available(channel) })
    } else if (row.enabled === false && row.provider === 'custom:' + key && (key === 'huawei' || key === 'dingtalk')) {
      const label = key === 'huawei' ? '华为' : '钉钉'
      const icon = key === 'huawei' ? 'simple-icons:huawei' : 'ri:dingding-fill'
      items.push({ key, label, icon, disabled: true, pending: true })
    } else continue
    seen.add(key)
    if (items.length === 20) break
  }
  return items
}
