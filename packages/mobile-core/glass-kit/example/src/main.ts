import { createSSRApp } from 'vue'
import App from './App.vue'
import { installGlass } from './uni_modules/art-liquidglass/index'

export function createApp() {
  const app = createSSRApp(App)
  installGlass(app, 'example.display.v1')
  return { app }
}
