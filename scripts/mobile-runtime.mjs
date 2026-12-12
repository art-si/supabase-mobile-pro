import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import { installedMobileProRoot } from './consumer.mjs'
import { mobileDevPortPlugin } from './mobile-dev-port.mjs'

const sourceDirectory = resolve(import.meta.dirname, '../packages/mobile-core/src')
const fontLicense = resolve(sourceDirectory, '../assets/fonts/NotoSansSC-OFL.txt')
const iconLicense = resolve(sourceDirectory, '../assets/fonts/BootstrapIcons-MIT.txt')
const generatedMarker = '.mobile-pro-generated'
const markerText = 'Generated from supabase-mobile-pro/packages/mobile-core/src.'

function ensureLocalDirectory(path) {
  mkdirSync(path, { recursive: true })
  if (!lstatSync(path).isDirectory()) throw new Error(`不是应用内普通目录：${path}`)
}

function writeIfChanged(from, to) {
  const stat = lstatSync(to, { throwIfNoEntry: false })
  if (stat && (!stat.isFile() || stat.nlink > 1)) throw new Error(`不会覆盖非普通文件：${to}`)
  const contents = readFileSync(from)
  if (!existsSync(to) || !contents.equals(readFileSync(to))) writeFileSync(to, contents)
}

function syncDirectory(source, target) {
  mkdirSync(target, { recursive: true })
  const entries = readdirSync(source, { withFileTypes: true })
  const expected = new Map(entries.map((entry) => [entry.name, entry]))

  for (const entry of readdirSync(target, { withFileTypes: true })) {
    if (entry.name === generatedMarker) continue
    // Only descend into checked directories created for build output. Unlink symlinks.
    const original = expected.get(entry.name)
    if (!original || original.isDirectory() !== entry.isDirectory() || entry.isSymbolicLink()) {
      rmSync(join(target, entry.name), { force: true, recursive: entry.isDirectory() })
    }
  }

  for (const entry of entries) {
    const from = join(source, entry.name)
    const to = join(target, entry.name)
    if (entry.isDirectory()) {
      syncDirectory(from, to)
    } else {
      writeIfChanged(from, to)
    }
  }
}

export function prepareMobileCore(applicationRoot) {
  const appSource = join(realpathSync(applicationRoot), 'src')
  if (!lstatSync(appSource).isDirectory()) {
    throw new Error(`${appSource} 必须是项目中的目录。`)
  }
  const directory = join(appSource, '_mobile-core')
  ensureLocalDirectory(directory)
  const marker = join(directory, generatedMarker)
  const mark = lstatSync(marker, { throwIfNoEntry: false })
  if (mark) {
    if (!mark.isFile() || readFileSync(marker, 'utf8').trim() !== markerText) {
      throw new Error(`不能确认生成目录归属，不会覆盖：${directory}`)
    }
  } else {
    if (readdirSync(directory).length > 0) {
      throw new Error(`${directory} 已存在手动保存的文件。请先移走这些文件再构建。`)
    }
    writeFileSync(marker, markerText + '\n', { flag: 'wx' })
  }
  const staticRoot = join(appSource, 'static')
  const staticFonts = join(staticRoot, 'fonts')
  ensureLocalDirectory(staticRoot)
  ensureLocalDirectory(staticFonts)
  syncDirectory(sourceDirectory, directory)
  writeIfChanged(fontLicense, join(staticFonts, 'NotoSansSC-OFL.txt'))
  writeIfChanged(iconLicense, join(staticFonts, 'BootstrapIcons-MIT.txt'))
  return directory
}

function createUniPlugins(applicationRoot, uniPlugin) {
  if (uniPlugin) return (uniPlugin.default ?? uniPlugin)()
  const platformRoot = installedMobileProRoot(applicationRoot)
  const require = createRequire(resolve(platformRoot, 'package.json'))
  const plugin = require('@dcloudio/vite-plugin-uni')
  const previousContext = process.env.UNI_CLI_CONTEXT
  // Register Uni's platform plugins from Pro. Subsequent build hooks use the application's context.
  process.env.UNI_CLI_CONTEXT = platformRoot
  try {
    return (plugin.default ?? plugin)()
  } finally {
    if (previousContext === undefined) delete process.env.UNI_CLI_CONTEXT
    else process.env.UNI_CLI_CONTEXT = previousContext
  }
}

export function createMobileViteConfig(applicationRoot, uniPlugin) {
  const xProject = process.env.MOBILE_X_PROJECT
  const mobileCore = xProject ? join(xProject, '_mobile-core') : prepareMobileCore(applicationRoot)
  const h5 = process.env.UNI_PLATFORM === 'h5'
  const appPlatform = process.env.UNI_APP_PLATFORM || process.env.UNI_PLATFORM?.replace(/^app-/, '')
  const nativeX = xProject && ['android', 'ios', 'harmony'].includes(appPlatform)
  const alias = { '@mobile-core': mobileCore }
  if (xProject) {
    // HBuilderX and the legacy CLI provide different uni plugins and Vue runtimes.
    const compiler = createRequire(join(process.env.UNI_CLI_CONTEXT, 'package.json'))
    uniPlugin = compiler('@dcloudio/vite-plugin-uni')
    alias['@wot-ui/ui'] = join(xProject, '_wot')
  } else if (!uniPlugin) {
    const require = createRequire(resolve(installedMobileProRoot(applicationRoot), 'package.json'))
    // Uni preserves symlink paths. Resolve Pinia at its package root so its own dependencies remain reachable.
    alias.pinia = dirname(require.resolve('pinia/package.json'))
  }
  return {
    base: h5 ? './' : '/',
    ...(xProject ? { envDir: applicationRoot } : {}),
    resolve: { alias },
    css: {
      ...(xProject ? { postcss: { plugins: [normalizeMobileCss(xProject, nativeX)] } } : {}),
      preprocessorOptions: {
        scss: {
          quietDeps: true,
          silenceDeprecations: ['import', 'global-builtin']
        }
      }
    },
    build: xProject ? {} : { rolldownOptions: { checks: { pluginTimings: false } } },
    plugins: [
      h5 && mobileDevPortPlugin(),
      nativeX && {
        name: 'mobile-native-url-polyfill',
        enforce: 'pre',
        resolveId(source) {
          if (source === 'core-js/actual/url') return '\0mobile-pro-native-url'
        },
        async load(id) {
          if (id !== '\0mobile-pro-native-url') return
          // Native JS services have no CommonJS loader. Bundle the consumer's locked URL
          // polyfill and its relative imports with the esbuild shipped by the running compiler.
          const app = createRequire(join(applicationRoot, 'package.json'))
          const compiler = createRequire(join(process.env.UNI_CLI_CONTEXT, 'package.json'))
          const { outputFiles } = await compiler('esbuild').build({
            entryPoints: [app.resolve('core-js/actual/url')],
            bundle: true,
            format: 'esm',
            platform: 'browser',
            target: 'es2018',
            write: false
          })
          return outputFiles[0].text
        }
      },
      createUniPlugins(applicationRoot, uniPlugin),
      xProject && h5 && {
        name: 'mobile-x-web-target',
        enforce: 'post',
        // HBuilderX's H5 config hook resets the target to ES2015. Our media decoder uses BigInt.
        config(config) {
          config.build.target = 'es2020'
          // HBuilderX 5.34 still reads the router query in a single-page Vapor
          // build, even when its single-page optimization disables the router.
          if (config.define?.__UNI_FEATURE_PAGES__ === false)
            config.define.__UNI_FEATURE_PAGES__ = true
        },
        transform: prepareWebVaporRuntime
      },
      nativeX && {
        name: 'mobile-native-app-service',
        enforce: 'post',
        outputOptions(options) {
          // HBuilderX selects the format during its config hook. The native IIFE has one entry.
          if (options.format === 'iife')
            return { ...options, manualChunks: undefined, inlineDynamicImports: true }
        }
      },
      h5 && {
        name: 'mobile-pro-h5-boot',
        transformIndexHtml(html) {
          const marker = '<!-- mobile-boot -->'
          const tags = []
          if (html.includes(marker)) {
            const title = html.match(/<title>([^<]+)<\/title>/i)?.[1]
            if (!title?.trim()) throw new Error('H5 启动页需要在 index.html 中设置页面标题。')
            const markup = readFileSync(join(sourceDirectory, 'h5-boot.html'), 'utf8').trim()
            html = html.replace(marker, () => markup.replace('{{title}}', () => title))
            tags.push({ tag: 'style', children: readFileSync(join(sourceDirectory, 'styles/h5-boot.css'), 'utf8'), injectTo: 'head' })
          }
          // A host can supply its own branded markup without copying the recovery controller.
          if (!html.includes('data-mobile-boot-root')) return tags.length ? { html, tags } : undefined
          tags.push(
            { tag: 'script', children: readFileSync(join(sourceDirectory, 'h5-boot-recovery.js'), 'utf8'), injectTo: 'head-prepend' },
            { tag: 'style', children: readFileSync(join(sourceDirectory, 'styles/h5-boot-recovery.css'), 'utf8'), injectTo: 'head' }
          )
          return { html, tags }
        }
      },
      {
        name: 'h5-nojekyll',
        apply: 'build',
        writeBundle({ dir }) {
          if (h5 && dir) writeFileSync(join(dir, '.nojekyll'), '')
        }
      }
    ]
  }
}

// Reuse the running compiler's Web control rules without copying its CSS.
export function prepareWebVaporRuntime(source, id) {
  if (!id.split(sep).join('/').endsWith('/@dcloudio/uni-h5/dist-x-vapor/uni-h5.es.js')) return
  const styles = ['input', 'textarea'].map(name => resolve(dirname(id), '../style/vapor', name + '.css')).filter(existsSync)
  let result = source
  const unsafeReset = 'function useResizeSensorReset(rootRef) {\n  return () => {\n    const { firstElementChild, lastElementChild } = rootRef.value;'
  // 5.34 may resize a cached page while its DOM is detached.
  if (result.includes(unsafeReset)) result = result.replace(unsafeReset,
    unsafeReset.replace('const { firstElementChild', 'if (!rootRef.value?.firstElementChild || !rootRef.value.lastElementChild) return;\n    const { firstElementChild'))
  // 5.38 separates these Web rules from style-x-vapor. Inner fields still need
  // the official reset to inherit their authored font, color and dimensions.
  if (styles.length) result = styles.map(file => 'import ' + JSON.stringify(file.split(sep).join('/')) + ';').join('\n') + '\n' + result
  return result === source ? undefined : result
}

// Native controls use logical pixels. Keep the authored floor when the web
// stylesheet couples it to responsive units on its 375-point design canvas.
function nativeLogicalSize(value) {
  // The same logical conversion applies inside calc(), including flex-basis.
  value = value.replace(/(^|[\s(,+*\/-])(\d*\.?\d+)rem(?=[\s),+*\/-]|$)/g,
    (_, before, size) => before + Number(size) * 16 + 'px')
  const token = /^var\((--mobile-type-[a-z-]+),\s*(.+)\)$/.exec(value)
  if (token) return 'var(' + token[1] + ', ' + nativeLogicalSize(token[2]) + ')'
  const rem = /^([\d.]+)rem$/.exec(value)
  if (rem) return Number(rem[1]) * 16 + 'px'
  const maximum = /^max\(([^()]+)\)$/.exec(value)
  if (!maximum) return value
  const parts = maximum[1].split(',').map(part => /^([\d.]+)(px|rpx|rem)$/.exec(part.trim()))
  if (parts.some(part => !part)) return value
  const units = { px: 1, rem: 16, rpx: 0.5 }
  return Math.max(...parts.map(([, number, unit]) => Number(number) * units[unit])) + 'px'
}

export function normalizeMobileCss(project, native) {
  return {
    postcssPlugin: 'mobile-pro-platform-css',
    Once(root) {
      const file = root.source?.input?.file
      if (!file) return
      // The new Web wrapper centers its placeholder; the legacy component sheet
      // still applies translateY(-50%). Cancel that second offset only for this SDK rule.
      if (!native && file.split(sep).join('/').endsWith('/@dcloudio/uni-h5/style/vapor/input.css')) {
        root.walkRules('.uni-input-placeholder', rule => {
          if (rule.nodes.some(node => node.type === 'decl' && node.prop === 'top' && node.value === 'auto'))
            rule.append({ prop: 'transform', value: 'none' })
        })
        return
      }
      const path = relative(project, file)
      if (path.startsWith('..' + sep) || path.split(sep).includes('node_modules')) return
      if (native) {
        // Vapor has no inherited font shorthand. This value makes its parser drop the whole sheet.
        root.walkDecls('font', declaration => {
          if (declaration.value === 'inherit') declaration.remove()
        })
        root.walkDecls(/^(font-size|flex-basis|(?:(?:min|max)-)?(?:width|height)|(?:padding|margin)(?:-[a-z-]+)?)$/, declaration => {
          declaration.value = nativeLogicalSize(declaration.value)
            .replace(/(^|[\s(,+*\/-])(\d*\.?\d+)rem(?=[\s),+*\/-]|$)/g,
              (_, before, size) => before + Number(size) * 16 + 'px')
        })
        if (path.replaceAll('\\', '/').startsWith('_wot/components/wd-icon/')) {
          root.walkDecls(/^(font-style|font-weight)$/, declaration => {
            if (declaration.value === 'inherit')
              declaration.value = declaration.prop === 'font-weight' ? '400' : 'normal'
          })
        }
        if (path.replaceAll('\\', '/').startsWith('_wot/components/wd-popup/')) {
          root.walkDecls('max-height', declaration => {
            if (declaration.value === '100%') declaration.value = 'var(--mobile-window-height)'
          })
        }
        root.walkDecls('flex', declaration => {
          // Keep the grow and shrink factors when an authored form row wraps.
          const parts = /^(\d+(?:\.\d+)?\s+\d+(?:\.\d+)?\s+)(.+)$/.exec(declaration.value)
          if (parts) declaration.value = parts[1] + nativeLogicalSize(parts[2])
        })
      }
      root.walkRules(rule => {
        if (native && rule.selectors.includes(':root')) {
          rule.selectors = [...new Set(rule.selectors.map(selector => selector === ':root' ? 'page' : selector))]
        }
        const declarations = rule.nodes.filter(node => node.type === 'decl')
        const display = declarations.find(node => node.prop === 'display')
        let direction = 'row'
        if (native) {
          const explicitRTL = declarations.some(node => node.prop === 'direction' && node.value === 'rtl')
          for (const node of declarations) {
            if (node.prop === 'text-align' && ['start', 'end'].includes(node.value)) {
              node.value = (node.value === 'start') === explicitRTL ? 'right' : 'left'
            }
            if (['align-items', 'align-self', 'justify-content'].includes(node.prop) && ['start', 'end'].includes(node.value)) {
              node.value = 'flex-' + node.value
            }
          }
          if (display?.value === 'inline-flex') display.value = 'flex'
          if (display && ['block', 'inline-block'].includes(display.value)) {
            display.value = 'flex'
            direction = 'column'
          }
        }
        if (!display || !/^(inline-)?flex$/.test(display.value)) return
        if (declarations.some(node => node.prop === 'flex-direction' || node.prop === 'flex-flow')) return
        // The native default is column. CSS flex starts as a row, while ordinary blocks stack.
        display.cloneAfter({ prop: 'flex-direction', value: direction, important: false })
      })
    }
  }
}

/** Only call from trusted server tooling, never a consumer's browser entry. */
export async function loadMobileAmapWebService() {
  const [service, preview] = await Promise.all([
    import('../packages/mobile-server/amap.ts'), import('../packages/mobile-server/amap-static.ts')
  ])
  return { ...service, ...preview }
}

/** Node/Edge use only; AMap JS security codes must never enter the app build. */
export async function loadMobileAmapJsHandler() {
  return import('../packages/mobile-server/amap-js.ts')
}
