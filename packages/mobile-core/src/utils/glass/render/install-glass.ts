import type { App } from 'vue'

/** Enable only the shared display and motion hooks. The host owns Pinia and navigation. */
export function installGlass(app: App, storage = 'liquid-glass.display.v1') {
  app.provide('mobile-display-storage', storage)
  // #ifdef H5 || MP-WEIXIN || APP && VUE3-VAPOR
  app.provide('mobile-glass-controls', true)
  // #endif
  // #ifdef H5 || APP-ANDROID && VUE3-VAPOR || APP-HARMONY && VUE3-VAPOR
  app.provide('mobile-fluid-motion', 'travel')
  // #endif
}
