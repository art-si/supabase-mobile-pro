import type { MobileIconName } from '../../assets/icons/icons'

export type MobileActionEntry = {
  key: string
  label: string
  icon: MobileIconName
  open: () => void
  controls?: string
  destructive?: boolean
  disabled?: boolean
}
