import type { App } from 'vue'
import { createPinia } from 'pinia'

/** One application-wide opt-in. Keep storage isolated even when H5 hosts share an origin. */
export function installMobilePlugins(app: App, options: { glassStorage?: string } = {}) {
  app.use(createPinia())
  if (!options.glassStorage) return
  app.provide('mobile-display-storage', options.glassStorage)
  // #ifdef H5 || APP && VUE3-VAPOR
  app.provide('mobile-glass-controls', true)
  // #endif
  // #ifdef H5 || APP-ANDROID && VUE3-VAPOR
  app.provide('mobile-fluid-motion', 'travel')
  // #endif
}
