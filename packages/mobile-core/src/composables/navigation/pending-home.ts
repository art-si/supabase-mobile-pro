import { onShow } from '@dcloudio/uni-app'
import { enableManagedWorkspaceAppearance, refreshAppearance } from '../appearance/appearance-preference'
import { useAppBack } from './back/app-back'

// #ifdef APP && VUE3-VAPOR
import { useNativeIconFont } from '../glass/native-icon-font'
// #endif

export function usePendingHome() {
  useAppBack()
  enableManagedWorkspaceAppearance()
  onShow(() => { void refreshAppearance('foreground') })
  // #ifdef APP && VUE3-VAPOR
  useNativeIconFont()
  // #endif
}
