import type { Lookup } from '../../api/directory/lookup-query'
import type { MobileStatusTone } from '../../stores/appearance/theme'

type Tag = { label: string; tone: MobileStatusTone }

const common = new Map<string, Tag>([
  ['enabled', { label: '启用', tone: 'green' }],
  ['disabled', { label: '停用', tone: 'gray' }],
  ['draft', { label: '草稿', tone: 'gray' }],
  ['approved', { label: '已通过', tone: 'green' }],
  ['pending_review', { label: '待审核', tone: 'orange' }],
  ['rejected', { label: '已驳回', tone: 'red' }],
  ['pending', { label: '待处理', tone: 'orange' }],
  ['effective', { label: '已生效', tone: 'green' }],
  ['completed', { label: '已完成', tone: 'green' }],
  ['cancelled', { label: '已取消', tone: 'gray' }],
  ['voided', { label: '已作废', tone: 'gray' }],
  ['closed', { label: '已关闭', tone: 'gray' }],
  ['abnormal', { label: '异常', tone: 'red' }],
  ['confirmed', { label: '已确认', tone: 'green' }],
  ['submitted', { label: '已提交', tone: 'blue' }],
  ['expired', { label: '已过期', tone: 'gray' }],
  ['in_progress', { label: '处理中', tone: 'blue' }],
  ['pending_confirm', { label: '待确认', tone: 'orange' }],
])

function statusTone(value: unknown): MobileStatusTone | undefined {
  switch (value) {
    case 'green': case 'red': case 'blue': case 'orange': case 'gray': return value
  }
}

// A server dictionary takes precedence. A query can specialize the label
// without copying the color or other queries' mappings from the app.
export function lookupStatus(
  spec: Pick<Lookup, 'statusTags' | 'statusLabels'>,
  row: Record<string, unknown>,
): Tag {
  if (typeof row.statusLabel === 'string' && row.statusLabel.trim()) {
    const tag = row.statusTagType
    const tone = tag === 'success' ? 'green' : tag === 'warning' ? 'orange'
      : tag === 'danger' ? 'red' : tag === 'primary' ? 'blue' : 'gray'
    return { label: row.statusLabel, tone }
  }
  const key = String(row.status ?? '')
  const label = spec.statusLabels?.[key]
  const configured = spec.statusTags?.[key]
  const fallback = common.get(key)
  return {
    label: (typeof label === 'string' && label) || configured?.label || fallback?.label || key || '—',
    tone: statusTone(configured?.tone) ?? fallback?.tone ?? 'gray',
  }
}
