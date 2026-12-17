import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'

export function useModuleRoute() {
  const view = ref('')
  onLoad(options => { view.value = options?.view === 'list' ? 'list' : '' })
  return { view }
}

export function openModulePage(path: string) {
  uni.navigateTo({ url: path, fail: () => uni.showToast({ title: '暂时无法打开页面', icon: 'none' }) })
}

export function returnToModule(home: string) {
  if (getCurrentPages().length > 1) uni.navigateBack()
  else uni.reLaunch({ url: home })
}
