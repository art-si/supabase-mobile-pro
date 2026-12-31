// #ifdef H5
import { onLaunch } from '@dcloudio/uni-app'
import { registerAndroidBackHandler } from '../../../utils/navigation/android-back'
// #endif
// #ifdef APP-HARMONY || APP-ANDROID
import { onHide, onLastPageBackPress } from '@dcloudio/uni-app'
import { confirmRootBack, resetRootBack } from './root-back'
// #endif

/** App.vue only. WeChat uses a page-container on the visible page instead. */
export function useAppBack() {
  // #ifdef H5
  onLaunch(() => registerAndroidBackHandler())
  // #endif
  // #ifdef APP-HARMONY || APP-ANDROID
  onHide(resetRootBack)
  onLastPageBackPress(() => {
    if (confirmRootBack()) (uni as Uni & { exit(): void }).exit()
  })
  // #endif
}
