import { onBeforeUnmount, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'

const moduleHome = '/pages/home/index'
const moduleList = moduleHome + '?view=list'

// Single-page H5 builds omit the uni router. Keep list navigation in the frame's
// own history, without changing its workspace launch parameters.
export function useModuleRoute() {
  const view = ref('')
  // #ifdef H5
  function sync() {
    const params = new URLSearchParams(window.location.hash.split('?')[1])
    view.value = params.get('view') === 'list' ? 'list' : ''
  }
  sync()
  window.addEventListener('hashchange', sync)
  onBeforeUnmount(() => window.removeEventListener('hashchange', sync))
  // #endif
  // #ifndef H5
  onLoad(options => { view.value = options?.view === 'list' ? 'list' : '' })
  // #endif
  return { view }
}

export function openModuleList() {
  // #ifdef H5
  window.location.hash = moduleList
  window.history.replaceState({ ...window.history.state, moduleList: true }, '')
  // #endif
  // #ifndef H5
  openModulePage(moduleList)
  // #endif
}

export function leaveModuleList() {
  // #ifdef H5
  if (window.history.state?.moduleList) window.history.back()
  else window.location.replace('#' + moduleHome)
  // #endif
  // #ifndef H5
  returnToModule(moduleHome)
  // #endif
}

export function openModulePage(path: string) {
  uni.navigateTo({ url: path, fail: () => uni.showToast({ title: '暂时无法打开页面', icon: 'none' }) })
}

export function returnToModule(home: string) {
  if (getCurrentPages().length > 1) uni.navigateBack()
  else uni.reLaunch({ url: home })
}

/** Evaluate the current grant list at tap time, including after an account change. */
export function moduleFeatureOpener(signedIn: { readonly value: boolean }, spec: {
  readonly value: { features: readonly { page?: string }[] }
}) {
  return (path: string) => {
    if (signedIn.value && path && spec.value.features.some(item => item.page === path)) openModulePage(path)
  }
}
