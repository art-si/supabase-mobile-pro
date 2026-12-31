import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// LiquidGlass-Vue ships a private, second copy of the lens engine.
// Use the page's renderer and the kit's normal moving-backdrop painter.
// Its optional viewport atlas needs a shader extension unique to Vue.
// Match both pieces or neither. Future distributions keep their own engine
// until the adapter and the pinned-package regression have been reviewed.
export function shareGlassRenderer(code) {
  const getter = /function ([\w$]+)\(\) \{\s*return typeof window > "u" \? null : \(([\w$]+) === void 0 && \(\2 = [\w$]+\(\)\), \2\);\s*\}/g
  const atlas = /[\w$]+\.hasAttribute\("data-glass-viewport"\)/g
  if (code.match(getter)?.length !== 1 || code.match(atlas)?.length !== 1) return code
  return "import { getGlassEngine as mobileGlassEngine } from '@mobile-core/vendor/liquid-glass/engine'\n"
    + code.replace(getter, 'function $1() { return mobileGlassEngine() }').replace(atlas, 'false')
}

// The H5 kit runs on the host's Vue, including uni-h5-vue 3.4.
export function mobileVueGlass() {
  const require = createRequire(import.meta.url)
  const bridge = 'virtual:mobile-glass-vue-runtime'
  const style = 'virtual:mobile-glass-vue-style'
  const css = require.resolve('@thegw/liquidglass-vue/style.css')
  return {
    name: 'mobile-vue-glass',
    enforce: 'pre',
    config: () => ({ optimizeDeps: { exclude: ['@thegw/liquidglass-vue', '@ui-sdk/vue'] } }),
    resolveId(id) {
      if (id === bridge || id === style) return '\0' + id
    },
    load(id) {
      if (id === '\0' + bridge) return [
        "export * from 'vue'",
        "import * as runtime from 'vue'",
        'let sequence = 0',
        "export const useId = Reflect.get(runtime, 'useId') || (() => 'mobile-glass-' + (++sequence))",
        // The kit's compiled render function passes the template ref object to the VNode directly.
        "export const useTemplateRef = Reflect.get(runtime, 'useTemplateRef') || (() => runtime.shallowRef(null))",
      ].join('\n')
      if (id !== '\0' + style) return
      // The precompiled kit creates real DOM. Uni's CSS pass rewrites button,
      // input etc. to uni-* tags, breaking its hit targets and selectors.
      const { parse } = createRequire(require.resolve('vite/package.json'))('postcss')
      const sheet = parse(readFileSync(css, 'utf8'), { from: css })
      sheet.walkAtRules('layer', layer => {
        if (layer.params !== 'utilities') return
        layer.walkRules(rule => {
          if (rule.parent.name === 'keyframes') return
          const scope = ':where(.mobile-vue-example,.glass-native,[data-glass-host],[data-glass-skip],[data-glass-portal])'
          rule.selectors = rule.selectors.map(s => ':is(' + scope + ',' + scope + ' *)' + s)
        })
      })
      const source = sheet.toString().replace(/\.dark(?![\\\w-])/g, ':is(.dark,.mobile-appearance-dark)')
      return [
        "const id = 'mobile-glass-vue-style'",
        "const style = document.getElementById(id) || document.createElement('style')",
        'style.id = id',
        'style.textContent = ' + JSON.stringify(source),
        'if (!style.isConnected) document.head.appendChild(style)',
      ].join('\n')
    },
    transform(code, id) {
      const path = id.replaceAll('\\', '/').split('?')[0]
      if (path.includes('/@thegw/liquidglass-vue/dist-lib/') && code.includes('data-glass-viewport')) {
        code = shareGlassRenderer(code)
      }
      if (/\/(?:@thegw\/liquidglass-vue|@ui-sdk\/vue)\/.*\.js$/.test(path) && /\b(?:useId|useTemplateRef)\b/.test(code)) {
        return code.replace(/from (['"])vue\1/g, "from '" + bridge + "'")
      }
    },
  }
}

/** CLI web builds use the same engine and scoped DOM styles as the native preview host. */
export function liquidGlassWeb() {
  if (!['h5', 'web'].includes(process.env.UNI_PLATFORM)) return false
  const plugin = mobileVueGlass()
  const css = createRequire(import.meta.url).resolve('@thegw/liquidglass-vue/style.css')
  const root = dirname(fileURLToPath(import.meta.url))
  const alias = {
    '@thegw/liquidglass-vue/style.css': 'virtual:mobile-glass-vue-style',
    '@thegw/liquidglass-vue': join(dirname(css), 'liquidglass-vue.js'),
    'virtual:lg-engine': join(root, 'lib/vendor/liquid-glass/engine.ts')
  }
  return { ...plugin, config: () => ({ ...plugin.config(), resolve: { alias } }) }
}
