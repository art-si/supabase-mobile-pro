import { onShow } from '@dcloudio/uni-app'
import { enableManagedWorkspaceAppearance, refreshAppearance } from './appearance-preference'
import { useAppBack } from './app-back'

// #ifdef APP && VUE3-VAPOR
import { useNativeIconFont } from './native-icon-font'
// #endif

export function usePendingHome() {
  useAppBack()
  enableManagedWorkspaceAppearance()
  onShow(() => { void refreshAppearance() })
  // #ifdef APP && VUE3-VAPOR
  useNativeIconFont()
  // #endif
}
