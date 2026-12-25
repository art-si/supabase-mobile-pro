import type { App } from 'vue'
import { createPinia } from 'pinia'
import { installGlass } from './install-glass'

/** One application-wide opt-in. Keep storage isolated even when H5 hosts share an origin. */
export function installMobilePlugins(app: App, options: { glassStorage?: string } = {}) {
  app.use(createPinia())
  if (!options.glassStorage) return
  installGlass(app, options.glassStorage)
}
