import { mobileVueGlass } from '../packages/mobile-core/glass-kit/vite.mjs'
export { shareGlassRenderer } from '../packages/mobile-core/glass-kit/vite.mjs'
export { checkMobileScaffold } from './mobile-scaffold.mjs'
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'
import { installedMobileProRoot } from './consumer.mjs'
import { mobileCoreRoot as sourceDirectory } from './mobile-core-source.mjs'
import { prepareMobileCore } from './mobile-core-sync.mjs'
export { prepareMobileCore }
import { mobileDevPortPlugin } from './mobile-dev-port.mjs'
import { nativeTextProfile, tmsFamily, tmsWeights } from './mobile-text.mjs'
import { embedWebWotIcons } from './mobile-x-wot.mjs'
import { miniappComponents } from './mobile-weixin-packages.mjs'
import { normalizeScopedWxss, prepareWeixinView } from './mobile-weixin-view.mjs'
import { h5PageRedirect, weixinAppPages } from './mobile-pages.mjs'
import { clients, management } from './workspace-clients.mjs'
import { workspaceLocalPreview } from './workspace-local-preview.mjs'

// Uni resolves components inside the app's source tree. Keep that generated
// copy current for each running H5 consumer, including renames and removals.
export function mobileCoreDevSync(applicationRoot) {
  return {
    name: 'mobile-pro-core-sync',
    apply: 'serve',
    configureServer(server) {
      const { watcher } = server
      let pending
      const sync = (event, file) => {
        if (!['add', 'change', 'unlink', 'unlinkDir'].includes(event)) return
        if (!resolve(file).startsWith(sourceDirectory + sep)) return
        clearTimeout(pending)
        pending = setTimeout(() => {
          try {
            prepareMobileCore(applicationRoot)
          } catch (error) {
            server.config.logger.error('[mobile-pro] ' + error.message)
          }
        }, 100)
      }
      watcher.add(sourceDirectory)
      watcher.on('all', sync)
      server.httpServer?.once('close', () => {
        clearTimeout(pending)
        watcher.off('all', sync)
      })
    }
  }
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

export function isPrivateMobileEnv(key) {
  return /^VITE_(?:AMAP_(?:SECURITY_JS_CODE|WEB_SERVICE_KEY)$|\w*(?:SERVICE_ROLE|DATABASE_PASSWORD|PRIVATE_KEY|SUPABASE_SECRET))/i.test(key)
}

function privateMobileKeys(env) {
  return Object.keys(env).filter(key => isPrivateMobileEnv(key) || /^sb_secret_/i.test(String(env[key]).trim()))
}

export function createMobileViteConfig(applicationRoot, uniPlugin) {
  const xProject = process.env.MOBILE_X_PROJECT
  const mobileCore = xProject ? join(xProject, '_mobile-core') : prepareMobileCore(applicationRoot)
  const h5 = process.env.UNI_PLATFORM === 'h5'
  const localPreview = h5 && process.env.MOBILE_WORKSPACE_LOCAL_SOURCE_PREVIEW === '1' &&
    process.env.MOBILE_WORKSPACE_MULTI_SERVERS !== '1' && process.env.VITE_MOBILE_LOCAL_WORKSPACE_BUILD === '1' &&
    process.env.VITE_MOBILE_LOCAL_WORKSPACE_APP !== 'note'
  const appPlatform = process.env.UNI_APP_PLATFORM || process.env.UNI_PLATFORM?.replace(/^app-/, '')
  const nativeX = xProject && ['android', 'ios', 'harmony'].includes(appPlatform)
  const recipe = resolve(applicationRoot, 'mobile-x.json')
  const weixin = process.env.UNI_PLATFORM === 'mp-weixin'
  const settings = (nativeX || weixin) && existsSync(recipe)
    ? JSON.parse(readFileSync(recipe, 'utf8').replace(/^\uFEFF/, '')) : {}
  const nativeText = nativeX ? nativeTextProfile(settings, appPlatform) : undefined
  // Both Uni CLI and HBuilderX pin Vite 5.2.8, which only calls Sass.render.
  // Switch to api: 'modern' when both compilers support Vite >= 5.4.
  const sassOptions = {
    quietDeps: true,
    silenceDeprecations: ['import', 'global-builtin', 'legacy-js-api']
  }
  let parseView
  const alias = { '@mobile-core': mobileCore }
  const cssPlugins = xProject ? [normalizeMobileCss(xProject, nativeX, nativeText, appPlatform === 'android')] : []
  if (h5 || process.env.UNI_PLATFORM === 'web') {
    const note = process.env.VITE_MOBILE_LOCAL_WORKSPACE_APP === 'note' ||
      basename(realpathSync(applicationRoot)) === 'supabase-mobile-note'
    if (!nativeX && !note) cssPlugins.push(embedWebWotIcons(applicationRoot))
    // Staged consumer sources can be outside Pro's node_modules lookup path.
    const css = createRequire(import.meta.url).resolve('@thegw/liquidglass-vue/style.css')
    alias['@thegw/liquidglass-vue/style.css'] = 'virtual:mobile-glass-vue-style'
    alias['@thegw/liquidglass-vue'] = join(dirname(css), 'liquidglass-vue.js')
  }
  if (xProject) {
    // HBuilderX and the legacy CLI provide different uni plugins and Vue runtimes.
    const compiler = createRequire(join(process.env.UNI_CLI_CONTEXT, 'package.json'))
    uniPlugin = compiler('@dcloudio/vite-plugin-uni')
    alias['@wot-ui/ui'] = join(xProject, '_wot')
    // HBuilderX preserves the staged node_modules junction. Resolve the real
    // Pinia package so its private dependencies stay visible to the bundler.
    alias.pinia = dirname(createRequire(import.meta.url).resolve('pinia/package.json'))
  } else if (!uniPlugin) {
    const require = createRequire(resolve(installedMobileProRoot(applicationRoot), 'package.json'))
    // Uni preserves symlink paths. Resolve Pinia at its package root so its own dependencies remain reachable.
    alias.pinia = dirname(require.resolve('pinia/package.json'))
  }
  return {
    base: h5 ? './' : '/',
    ...(xProject ? { envDir: applicationRoot } : {}),
    ...(nativeX ? { define: {
      __MOBILE_PRO_SC__: nativeText === 'harmony',
      __MOBILE_TMS_SC__: nativeText === 'tms-sc' ? JSON.stringify(tmsWeights) : 'null',
      __MOBILE_PRO_CJK_ADVANCE__: appPlatform === 'android' && !!nativeText,
      // A leaked environment variable cannot enable tracing in a consumer build.
      __MOBILE_PRO_QA_DOCK__: ['android', 'harmony'].includes(appPlatform) &&
        /^build-[a-zA-Z0-9_-]{6}$/.test(process.env.MOBILE_PRO_QA_DOCK || '') &&
        resolve(applicationRoot) === resolve(import.meta.dirname, '../artifacts/render-check', process.env.MOBILE_PRO_QA_DOCK) &&
        dirname(resolve(xProject)) === resolve(applicationRoot, 'dist/uni-app-x')
        ? JSON.stringify(process.env.MOBILE_PRO_QA_DOCK) : false
    } } : {}),
    resolve: { alias },
    css: {
      ...(cssPlugins.length ? { postcss: { plugins: cssPlugins } } : {}),
      preprocessorOptions: {
        scss: { ...sassOptions },
        sass: { ...sassOptions }
      }
    },
    build: xProject ? {} : {
      rolldownOptions: { checks: { pluginTimings: false } },
      ...(localPreview ? { cssMinify: false, reportCompressedSize: false } : {})
    },
    plugins: [
      {
        name: 'mobile-public-env',
        enforce: 'pre',
        async config(config, { mode, command }) {
          // Vite snapshots build-time constants before configResolved runs.
          const { loadEnv } = await import('vite')
          const directory = resolve(config.root || applicationRoot, config.envDir || '.')
          const names = privateMobileKeys(loadEnv(mode, directory))
          const define = Object.fromEntries(names.map(key => ['import.meta.env.' + key, 'undefined']))
          // Local handoff uses the launcher's allowlist, never a list from the URL or a deployed app.
          if (h5 && (command === 'serve' || localPreview)) {
            define.__MOBILE_PREVIEW_HOSTS__ = JSON.stringify(management)
            define.__MOBILE_PREVIEW_CLIENTS__ = JSON.stringify(clients)
          }
          return { define }
        },
        configResolved({ env }) {
          // Legacy local env files may still contain server credentials. Vite
          // serializes the entire exposed env when a consumer reads import.meta.env.
          for (const key of privateMobileKeys(env)) delete env[key]
        }
      },
      h5 && mobileDevPortPlugin(),
      (h5 || process.env.UNI_PLATFORM === 'web') && mobileVueGlass(),
      h5 && !xProject && {
        name: 'mobile-boot-logo-source',
        apply: 'build',
        // Uni copies src/static to the output. Vite resolves inline CSS against
        // index.html at the app root before that copy exists.
        transformIndexHtml: {
          order: 'pre',
          handler(html) {
            return html.replace(/(--boot-logo:\s*url\(['"]?)\.\/(static\/(?:brand\/)?[\w.-]+)(?=['"]?\))/g,
              (_, prefix, asset) => prefix + './src/' + asset)
          }
        }
      },
      h5 && !xProject && mobileCoreDevSync(applicationRoot),
      h5 && !xProject && workspaceLocalPreview(applicationRoot),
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
      weixin && weixinAppPages(xProject || join(applicationRoot, 'src')),
      weixin && {
        name: 'mobile-weixin-view',
        enforce: 'pre',
        transform(source, id) {
          // Load Vue's parser from the active Uni toolchain. Pro's own Vue
          // version may differ from the legacy CLI or HBuilderX compiler.
          if (!/\.u?vue$/.test(id)) return
          if (!parseView) {
            const base = xProject ? process.env.UNI_CLI_CONTEXT : installedMobileProRoot(applicationRoot)
            const toolchain = createRequire(join(base, 'package.json'))
            const compiler = createRequire(toolchain.resolve('@dcloudio/vite-plugin-uni'))
            parseView = compiler('@vue/compiler-sfc').parse
          }
          return prepareWeixinView(source, id, parseView)
        }
      },
      createUniPlugins(applicationRoot, uniPlugin),
      h5 && !xProject && {
        name: 'mobile-h5-external-chunks',
        apply: 'build',
        enforce: 'post',
        outputOptions(options) {
          const original = options.chunkFileNames
          if (typeof original === 'function')
            return { ...options, chunkFileNames: mobileH5ChunkNames(original) }
        }
      },
      weixin && {
        name: 'mobile-weixin-scoped-styles',
        enforce: 'post',
        generateBundle(_, bundle) {
          let parse
          for (const asset of Object.values(bundle)) {
            if (asset.type !== 'asset' || !asset.fileName.endsWith('.wxss')) continue
            const source = typeof asset.source === 'string' ? asset.source : Buffer.from(asset.source).toString()
            if (!source.includes('*.data-v-')) continue
            if (!parse) {
              const base = xProject ? process.env.UNI_CLI_CONTEXT : installedMobileProRoot(applicationRoot)
              const toolchain = createRequire(join(base, 'package.json'))
              parse = createRequire(toolchain.resolve('vite/package.json'))('postcss').parse
            }
            asset.source = normalizeScopedWxss(source, parse)
          }
        }
      },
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
          const redirect = h5PageRedirect(xProject || join(applicationRoot, 'src'))
          if (redirect) tags.push({ tag: 'script', children: redirect, injectTo: 'head-prepend' })
          if (html.includes(marker)) {
            const title = html.match(/<title>([^<]+)<\/title>/i)?.[1]
            if (!title?.trim()) throw new Error('H5 启动页需要在 index.html 中设置页面标题。')
            const markup = readFileSync(join(sourceDirectory, 'assets/boot/h5-boot.html'), 'utf8').trim()
            html = html.replace(marker, () => markup.replace('{{title}}', () => title))
            tags.push({ tag: 'style', children: readFileSync(join(sourceDirectory, 'styles/boot/h5-boot.css'), 'utf8'), injectTo: 'head' })
          }
          // A host can supply its own branded markup without copying the recovery controller.
          if (!html.includes('data-mobile-boot-root')) return tags.length ? { html, tags } : undefined
          tags.push(
            { tag: 'script', children: readFileSync(join(sourceDirectory, 'assets/boot/h5-boot-recovery.js'), 'utf8'), injectTo: 'head-prepend' },
            { tag: 'style', children: readFileSync(join(sourceDirectory, 'styles/boot/h5-boot-recovery.css'), 'utf8'), injectTo: 'head' }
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
      },
      // Resolve ownership after Uni has emitted the platform-specific component graph.
      weixin && settings.weixinSubpackageComponents === true && miniappComponents()
    ]
  }
}

// Uni flattens paths outside src into "..-node_modules-…". The bundler treats
// those filenames as relative and omits "./", leaving an unresolvable import.
export function mobileH5ChunkNames(original) {
  return chunk => original(chunk).replace(/(^|\/)\.\.-/, '$1external-..-')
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

// Native Vapor accepts physical edges. Preserve CSS order and specificity,
// including shorthand values containing spaces inside var() or calc().
function expandNativeEdges(rule, list) {
  const rtl = rule.nodes.some(node => node.prop === 'direction' && node.value === 'rtl')
  const inline = rtl ? ['right', 'left'] : ['left', 'right']
  for (const node of [...rule.nodes]) {
    if (node.type !== 'decl') continue
    const border = /^border-(inline|block)(?:-(start|end))?(-(?:color|width|style))?$/.exec(node.prop)
    if (border) {
      const sides = border[1] === 'inline' ? inline : ['top', 'bottom']
      const edges = border[2] ? [sides[border[2] === 'start' ? 0 : 1]] : sides
      const values = border[3] ? list.space(node.value) : [node.value]
      edges.forEach((side, i) => node.cloneBefore({
        prop: 'border-' + side + (border[3] || ''), value: values[i] ?? values[0]
      }))
      node.remove()
      continue
    }
    const match = /^(margin|padding|inset)-(inline|block)(?:-(start|end))?$/.exec(node.prop)
    if (!match && node.prop !== 'inset') continue
    const values = list.space(node.value)
    const sides = match ? (match[2] === 'inline' ? inline : ['top', 'bottom']) : ['top', 'right', 'bottom', 'left']
    const edges = match?.[3] ? [sides[match[3] === 'start' ? 0 : 1]] : sides
    if (!values.length || values.length > edges.length) continue
    const prefix = match && match[1] !== 'inset' ? match[1] + '-' : ''
    edges.forEach((side, index) => node.cloneBefore({
      prop: prefix + side,
      value: nativeLogicalSize(values[index] ?? values[index % 2] ?? values[0])
    }))
    node.remove()
  }
}

function prepareNativeStyles(root, list, path) {
  root.walkAtRules('media', rule => {
    if (/^\(hover:\s*hover\)$/.test(rule.params)) rule.remove()
  })
  root.walkRules(rule => {
    // Browser interaction rules have no native node. Vapor feedback is
    // provided by hover-class and the control's explicit focus state.
    const selectors = rule.selectors.filter(s => !/:(?:focus-visible|focus-within|active|hover)\b/.test(s))
      // Wot binds themeClass directly to the portal root on App.
      .map(s => s.replace(/^(\.wot-theme-(?:dark|light))\s+\.wd-root-portal$/, '$1.wd-root-portal'))
    if (!selectors.length) return rule.remove()
    if (selectors.some((s, i) => s !== rule.selectors[i]) || selectors.length !== rule.selectors.length)
      rule.selectors = [...new Set(selectors)]
    expandNativeEdges(rule, list)
    // A single implicit grid track stacks children. Multi-column layouts
    // must declare their native axis and cell sizes with native-layout.
    const grid = rule.nodes.find(n => n.prop === 'display' && n.value === 'grid')
    if (!grid || !rule.nodes.some(n => n.prop === 'grid-template-columns')) {
      if (grid) {
        grid.value = 'flex'
        // An implicit grid stretches each cell, even inside a centered action.
        if (!rule.nodes.some(n => ['align-items', 'justify-items', 'place-items'].includes(n.prop)))
          grid.cloneAfter({ prop: 'align-items', value: 'stretch' })
        if (!rule.nodes.some(n => n.prop === 'flex-direction'))
          grid.cloneAfter({ prop: 'flex-direction', value: 'column' })
      }
      for (const decl of rule.nodes) {
        if (['place-items', 'place-content'].includes(decl.prop) && decl.value === 'center') {
          decl.prop = 'align-items'
          decl.cloneAfter({ prop: 'justify-content', value: 'center' })
        }
        if (decl.prop === 'justify-items') decl.prop = 'align-items'
      }
    } else if (rule.nodes.some(n => n.prop === 'flex-direction')) {
      grid.value = 'flex'
    }
    if (rule.nodes.some(n => n.prop === 'display' && n.value === 'flex'))
      rule.walkDecls('grid-template-columns', decl => decl.remove())
    if (rule.selector === 'page')
      rule.walkDecls('min-height', decl => {
        if (decl.value === '100%') decl.replaceWith({ prop: 'flex', value: '1' })
      })
    // Vapor rejects percentage max-width. Let long, wrappable text shrink
    // inside a row while short runs keep their intrinsic width.
    if (rule.nodes.some(n => n.prop === 'overflow-wrap' && /^(anywhere|break-word)$/.test(n.value))) {
      rule.walkDecls('max-width', decl => {
        if (decl.value !== '100%') return
        if (!rule.nodes.some(n => n.prop === 'min-width')) decl.cloneBefore({ prop: 'min-width', value: '0px' })
        if (!rule.nodes.some(n => n.prop === 'flex' || n.prop === 'flex-shrink'))
          decl.cloneBefore({ prop: 'flex-shrink', value: '1' })
        decl.remove()
      })
    }
    if (path.startsWith('_wot/components/wd-popup/')) {
      // Wot emits :deep() before Vue's scoped-style rewrite. Its close icon
      // receives this unique class on its own native text node.
      if (/\.wd-popup__close\b/.test(rule.selector)) rule.selector = '.wd-popup__close'
      // The native sheet scroll-view owns scrolling, not the popup surface.
      rule.walkDecls('overflow-y', decl => { if (decl.value === 'auto') decl.remove() })
    }
  })
  root.walkDecls(decl => {
    if (path.startsWith('_wot/components/wd-button/')) {
      if (/^margin-(left|right)$/.test(decl.prop) && decl.value === 'initial') decl.value = '0px'
      if (decl.prop === 'border-radius' && decl.value === 'inherit') decl.value = 'var(--wot-button-radius-main, 4px)'
    }
    if (decl.prop === 'grid-column' && /^1\s*\/\s*-1$/.test(decl.value)) {
      decl.prop = 'width'
      decl.value = '100%'
    }
    if (decl.prop === 'justify-self' && /^(start|end|center)$/.test(decl.value))
      decl.prop = 'align-self'
    if (decl.prop === 'overflow-x' && decl.value === 'hidden' && decl.parent.selector === 'page') return decl.remove()
    if (decl.prop === 'text-decoration' && decl.value === 'none') decl.prop = 'text-decoration-line'
    if (decl.prop === 'word-break' && decl.value === 'break-word') decl.value = 'break-all'
    if (decl.prop === 'overflow-wrap' && /^(anywhere|break-word)$/.test(decl.value)) {
      if (decl.parent.nodes.some(other => other.prop === 'word-break')) return decl.remove()
      decl.prop = 'word-break'
      decl.value = 'break-all'
    }
    // Browser-only text rasterization, balancing and pointer hints.
    if (/^(?:-webkit-(?:tap-highlight-color|font-smoothing)|-moz-osx-font-smoothing|touch-action|font-optical-sizing|font-synthesis|font-variant-numeric|text-wrap|text-rendering|cursor|vertical-align)$/.test(decl.prop))
      decl.remove()
  })
}

// An editor or an icon picker still contains ordinary text. Match the
// styled element, not ancestor classes or a component name in a BEM prefix.
function nativeTextSelector(selector) {
  const subject = selector.trim().split(/[\s>+~]+/).at(-1).replace(/\[[^\]]*\]|:[\w-]+/g, '')
  const protectedRole = /(?:^|[-_.])(icon|glyph|emoji|input|textarea|editor|code)(?:$|--|[.])/
  if (protectedRole.test(subject)) return false
  if (/(?:^|[-_.])(?:glyph|emoji|input|textarea|code)(?:[-_]|$)/.test(subject)) return false
  return !/(?:^|[-_.])icon[-_]/.test(subject) ||
    /[-_](?:text|name|count|label|title|caption|hint|description)(?:--[\w-]+)?$/.test(subject)
}

// Keep icons, authored faces, form controls and third-party styles out of
// the body type ramp. Mobile Chrome uses Medium at 500 and Bold from 600.
function proSCFamily(value) {
  const weight = value === 'bold' ? 700 : value === 'normal' || value == null ? 400 : Number(value)
  if (!Number.isFinite(weight)) return
  return weight >= 600 ? 'ProSC700' : weight >= 500 ? 'ProSC500' : 'ProSC400'
}

export function applyNativeTypography(root, platform, androidTracking = platform === 'android') {
  const weighted = new WeakMap()
  const tracked = new Set()
  const tms = platform === 'tms-sc'
  // An inherited token can vary by section (for example grouped row labels).
  // Keep its family next to the authored weight so both follow the cascade.
  const weightToken = /^--mobile-(?:font-(?:medium|bold|semibold)|[\w-]+-weight)$/
  const familyFor = tms ? tmsFamily : proSCFamily
  if (tms || platform === 'harmony') root.walkDecls(weightToken, d => {
    const family = familyFor(d.value)
    if (family) d.cloneAfter({ prop: d.prop + '-family', value: family })
  })
  if (androidTracking) root.walkDecls('letter-spacing', d => {
    for (const selector of d.parent.selectors ?? []) tracked.add(selector)
  })
  // reading.scss exports a namespaced 600 weight. Keep the reference live
  // so a consumer override still wins on Android.
  if (platform === 'android') root.walkDecls(/^--[\w-]+-title-weight$/, declaration => {
    if (declaration.value === '600' && declaration.parent.nodes.some(d =>
      d.prop === declaration.prop.replace(/weight$/, 'size') && d.value === 'var(--mobile-type-title)'))
      declaration.value = '700'
  })
  root.walkRules(rule => {
    if (!rule.selector) return
    const declarations = rule.nodes.filter(node => node.type === 'decl')
    if (declarations.some(d => d.prop === 'font-family' || d.prop === 'font')) return
    if (!declarations.some(d => d.prop === 'font-size' || d.prop === 'font-weight')) return
    const selectors = rule.selectors
    const labels = selectors.filter(nativeTextSelector)
    if (!labels.length) return
    if (labels.length !== selectors.length) {
      rule.cloneBefore({ selector: selectors.filter(s => !nativeTextSelector(s)).join(', ') })
      rule.selectors = labels
    }
    if (androidTracking && !rule.selectors.some(selector => tracked.has(selector))) {
      const size = declarations.findLast(d => d.prop === 'font-size')
      const role = size?.value.match(/^var\((--(?:mobile-type-[\w-]+|[\w-]+-(?:title|text|heading|name|action|caption|label|small|nav|value)-size))\s*[,)]/)?.[1]
      if (role) rule.append({ prop: 'letter-spacing', value: 'var(' + role + '-advance, 0px)' })
    }
    const weight = declarations.findLast(d => d.prop === 'font-weight')
    const body = declarations.some(d => d.prop === 'font-size' && (tms || /var\(--mobile-type-/.test(d.value)))
    if (!body && !weight) return
    const titleToken = weight?.value.match(/^var\((--[\w-]+)-title-weight\)$/)
    const readingTitle = titleToken && declarations.some(d => d.prop === 'font-size' &&
      (d.value === 'var(--mobile-header-title-size)' || d.value === 'var(' + titleToken[1] + '-heading-size)'))
    // The reading header centres a 1.25 line box. Both native text engines
    // put the CJK baseline half a CSS pixel above Chrome's line box. Keep
    // the box, wrapping and any authored transform intact.
    if (readingTitle && declarations.some(d => d.prop === 'font-size' && d.value === 'var(--mobile-header-title-size)') &&
      declarations.some(d => d.prop === 'line-height' && d.value === '1.25') &&
      !declarations.some(d => d.prop === 'transform' || d.prop === 'flex-direction' || d.prop === 'display'))
      rule.append({ prop: 'transform', value: 'translateY(0.5px)' })
    const token = weight?.value.match(/^var\((--mobile-[\w-]+)(?:,\s*(\d{3}))?\)$/)
    let tokenFamily
    if (token && weightToken.test(token[1])) {
      const fallback = token[2] ?? (token[1] === '--mobile-font-medium' ? 550 : token[1] === '--mobile-font-bold' ? 700 : 650)
      tokenFamily = 'var(' + token[1] + '-family, ' + familyFor(fallback) + ')'
    }
    if (weight && !readingTitle && !tokenFamily && !/^(?:[3-9]\d\d|bold|normal)$/.test(weight.value)) return
    if (platform === 'android') {
      // Android already ships Noto CJK SC. Keep its variable text face.
      if (weight?.value === '600' && /(?:fold-native|mobile-segmented|bottom-nav)__label\b/.test(rule.selector))
        weight.value = '700'
      rule.append({ prop: 'font-family', value: 'var(--mobile-display-family, sans-serif)' })
    } else if (platform === 'harmony' || tms) {
      // A later size-only rule may group labels with different weights.
      // Preserve their existing families when resolving native size tokens.
      const seen = weighted.get(rule.parent)
      if (weight) {
        const selectors = seen ?? new Set()
        for (const selector of rule.selectors) selectors.add(selector)
        weighted.set(rule.parent, selectors)
      } else if (seen) {
        const labels = rule.selectors.filter(selector => !seen.has(selector))
        if (!labels.length) return
        if (labels.length !== rule.selectors.length)
          rule = rule.cloneAfter({ selector: labels.join(', ') }).removeAll()
      }
      const face = familyFor(readingTitle ? 600 : weight?.value)
      // Variable weights already resolve the preference in MobileWorkspace.
      rule.append({ prop: 'font-family', value: tokenFamily || 'var(--mobile-display-family, ' + face + ')' })
    }
  })
}

export function normalizeMobileCss(project, native, nativeText, androidTracking) {
  return {
    postcssPlugin: 'mobile-pro-platform-css',
    Once(root, { list }) {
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
        prepareNativeStyles(root, list, path.replaceAll('\\', '/'))
        if (nativeText && !path.replaceAll('\\', '/').startsWith('_wot/'))
          applyNativeTypography(root, nativeText, androidTracking)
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
            if (['align-items', 'align-content', 'align-self', 'justify-content'].includes(node.prop) && ['start', 'end'].includes(node.value)) {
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
