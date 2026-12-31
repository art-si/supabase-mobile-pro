import type { App } from 'vue'
import { createPinia } from 'pinia'
import { installGlass } from '../glass/render/install-glass'
import { installProductAppearance } from '../appearance/product-appearance'
// #ifdef APP-HARMONY && VUE3-VAPOR
import { installHarmonyVisuals } from './harmony-visual-bridge'
// #endif

/** Only product applications join the shared appearance. Standalone glass stays independent. */
export function installMobilePlugins(app: App, options: { glassStorage?: string } = {}) {
  app.use(createPinia())
  if (!options.glassStorage) return
  // #ifdef APP-HARMONY && VUE3-VAPOR
  installHarmonyVisuals()
  // #endif
  installGlass(app, options.glassStorage)
  installProductAppearance(options.glassStorage)
}
