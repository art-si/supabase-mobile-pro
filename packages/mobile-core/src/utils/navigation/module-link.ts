import { moduleUri, type ModuleRequest } from './module-inbox'
// #ifdef APP-ANDROID || APP-HARMONY
import { openModuleLink } from '@/uni_modules/mobile-pro-links'
// #endif

interface ModuleTarget {
  android: string
  harmony: string
  name: string
}

let opening = false
export async function openInstalledModule(target: ModuleTarget, request: ModuleRequest) {
  if (opening) return
  const uri = moduleUri(request)
  if (!uri) return
  opening = true
  try {
    // #ifdef APP-ANDROID
    if (await openModuleLink(target.android, uri)) return
    // #endif
    // #ifdef APP-HARMONY
    if (await openModuleLink(target.harmony, uri)) return
    // #endif
  } catch {
    // Missing targets and unavailable versions both leave the current view intact.
  } finally {
    opening = false
  }
  uni.showToast({ title: '请安装或更新' + target.name, icon: 'none' })
}
