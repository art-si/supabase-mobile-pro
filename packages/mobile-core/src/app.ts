import type { App } from 'vue'
import { createPinia } from 'pinia'
import { installGlass } from './install-glass'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { installHarmonyVisuals } from './harmony-visual-bridge'
// #endif

/** One application-wide opt-in. Keep storage isolated even when H5 hosts share an origin. */
export function installMobilePlugins(app: App, options: { glassStorage?: string } = {}) {
  app.use(createPinia())
  if (!options.glassStorage) return
  // #ifdef APP-HARMONY && VUE3-VAPOR
  installHarmonyVisuals()
  // #endif
  installGlass(app, options.glassStorage)
}
