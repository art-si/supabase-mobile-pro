import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { nativeTextProfile, textFonts } from './mobile-text.mjs'
import { withNativeWorkspaceSources } from './workspace-native-clients.mjs'
import { generatedIcons, prepareMobileIcons } from './mobile-core-sync.mjs'
import { mobileCoreFiles, mobileCoreRoot as sharedRoot, readMobileCore } from './mobile-core-source.mjs'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { createHash } from 'node:crypto'
import { parse } from '@vue/compiler-sfc'
import { compileString, sassNull } from 'sass'
import { importWebWotComponents, prepareWotForX } from './mobile-x-wot.mjs'
import { nativeMapProvider, prepareAndroidAmapKey, prepareHarmonyAmapKey, prepareNativeMapProvider, prepareNativeMapRuntimeProvider, verifyAmapPlugin, withoutTencentMapModule } from './mobile-x-native-map.mjs'

const sourceExtensions = new Set(['.vue', '.uvue', '.uts', '.ts', '.js', '.mjs', '.scss', '.css'])
const targets = new Set(['web', 'mp-weixin', 'app-android', 'app-ios', 'app-harmony'])
const childrenOf = (root, path) => path === root || path.startsWith(root + sep)
const slash = (name) => name.split(sep).join('/')
const xName = (name) => name.replace(/\.vue$/, '.uvue')
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n')

// Match simple, static scoped descendants while the SFC still has its Vue
// template. Native CSS can then address the same nodes by a single class.
// State, slot content and list positions need explicit bindings in the app.
function lowerStaticSelectors(descriptor, spans, labelClasses) {
  const blocks = descriptor.styles.filter(s => s.scoped && !s.src)
  if ((!blocks.length && !labelClasses.size) || !descriptor.template?.ast) return
  const elements = []
  function collect(parent, node) {
    const children = (node.children || []).filter(child => child.type === 1)
    for (const [i, child] of children.entries()) {
      const attr = child.props.find(prop => prop.type === 6 && prop.name === 'class')
      const row = { child, parent, attr, i, siblings: children, previous: parent?.last, names: new Set() }
      const defaults = labelClasses.get(child)
      if (defaults) {
        // Keep the default first even on renderers that merge class tokens
        // in attribute order rather than stylesheet order.
        if (attr?.value) {
          const start = attr.value.loc.start.offset + 1
          spans.push({ start, end: start, replacement: defaults + ' ' })
        } else row.names.add(defaults)
      }
      if (parent) parent.last = row
      elements.push(row)
      collect(row, child)
    }
  }
  collect(undefined, descriptor.template.ast)
  function matches(row, parts, index) {
    if (!row) return false
    const spec = parts[index].match(/^(\.[\w-]+|text|image|view|\*)(?::(last-child|first-child|nth-child\((\d+)\)))?$/)
    if (!spec) return false
    const [, token, position, nth] = spec
    if (token.startsWith('.')) {
      if (!row.attr?.value?.content.split(/\s+/).includes(token.slice(1))) return false
    } else if (token !== '*' && row.child.tag !== token) return false
    if (position) {
      if (row.child.props.some(p => p.name === 'for')) return false
      if (row.i !== (nth ? Number(nth) - 1 : position === 'last-child' ? row.siblings.length - 1 : 0)) return false
    }
    if (index === 0) return true
    if (parts[index - 1] === '>') return matches(row.parent, parts, index - 2)
    if (parts[index - 1] === '+') return matches(row.previous, parts, index - 2)
    for (let parent = row.parent; parent; parent = parent.parent)
      if (matches(parent, parts, index - 1)) return true
    return false
  }
  const names = new Map()
  // A component and its parent can both put scoped classes on the same
  // native root. Their first projected selectors need distinct names.
  const scope = createHash('sha256').update(descriptor.source).digest('hex').slice(0, 10)
  for (const block of blocks) {
    const guards = block.content.matchAll(/\/\*\s*#(ifdef|ifndef|endif)\s*([^*]*?)\s*\*\//g)
    let guard = guards.next().value
    const inactive = []
    const rule = /(?:^|[},\n])([ \t]*)(\.[\w-]+(?:[ \t]*(?:[>+]|[ \t])[ \t]*(?:\.[\w-]+|text|image|view|\*)(?::(?:first-child|last-child|nth-child\(\d+\)))?)+)(?=\s*[,{}])/g
    for (const match of block.content.matchAll(rule)) {
      // Ignore browser-only selectors before attaching generated classes
      // to the native branch. Keep original offsets for the source edits.
      while (guard && guard.index < match.index) {
        const [, flag, condition] = guard
        if (flag === 'endif') inactive.pop()
        else inactive.push(flag === 'ifndef'
          ? /^(?:APP|VUE3-VAPOR|APP\s*&&\s*VUE3-VAPOR)$/.test(condition)
          : /^(?:H5|WEB|MP|MP-WEIXIN)$/.test(condition))
        guard = guards.next().value
      }
      if (inactive.includes(true)) continue
      const selector = match[2].trim()
      const parts = selector.replace(/([>+])/g, ' $1 ').split(/\s+/)
      const targets = elements.filter(row => matches(row, parts, parts.length - 1))
      if (!targets.length) continue
      if (!names.has(selector)) names.set(selector, 'mobile-local-' + scope + '-' + names.size)
      const name = names.get(selector)
      for (const target of targets) target.names.add(name)
      const start = block.loc.start.offset + match.index + match[0].indexOf(selector)
      spans.push({ start, end: start + selector.length, replacement: '.' + name })
    }
  }
  for (const { child, attr, names } of elements) {
    if (!names.size) continue
    const value = [...names].join(' ')
    const start = attr?.value ? attr.value.loc.end.offset - 1 : child.loc.start.offset + child.tag.length + 1
    spans.push({ start, end: start, replacement: attr?.value ? ' ' + value : ' class="' + value + '"' })
  }
}


// The pinned tab bar model has no DOM access. Import only its numeric
// dependencies so the native bundle never evaluates the browser engine.
export function prepareTabBarMotion(source) {
  const from = "from './engine'"
  if (!source.includes(from)) throw Error('Tab bar engine import changed')
  return source.replace(from, "from '../../native-dock-spring'")
}

// GlassTabBar (bilalgursen/liquid-glass, MIT) is already a fragment
// shader. Keep its two rays, spectral weights, face, outline and shadow in
// the H5 source. Android supplies a local RenderNode rather than a sampler2D.
export function prepareDockShader(engine) {
  const begin = engine.indexOf('float tabProfile(')
  const end = engine.indexOf('\n#endif', begin)
  // Stop before the CR as well when a Windows checkout uses CRLF.
  const source = engine.slice(begin, end).trimEnd()
  if (begin < 0 || end < 0 || !source.includes('vec4 tabFace(') ||
      !source.includes('textureLod(uFront,') || !source.includes('vec3 tabLens(')) {
    throw Error('GlassTabBar shader changed. Check the native optical inputs.')
  }
  // 2107a38 puts notes between the GLSL template literals. Join just the
  // static pieces, without evaluating TypeScript or embedding it in AGSL.
  const shader = source.replace(/\/\/[^\n]*/g, '').replace(/`\s*\+\s*`/g, '')
    .replace(/\bvec([234])\b/g, 'float$1').replaceAll('mat2(', 'float2x2(')
    .replace('textureLod(uFront,', 'inkAt(')
    .replaceAll('uFaceCast.w', '1.0').replaceAll('uCssPx', '1.0')
    .replaceAll('uBodyX', '0.0').replaceAll('uDevicePx', '(1.0 / density)')
    .replaceAll('uFaceAim', '0.0').replaceAll('uLightDir', 'float2(0.0, -1.0)')
    .replace(/\s+/g, ' ')
  if (/[`$]/.test(shader)) throw Error('GlassTabBar shader changed. Expected static GLSL.')
  if (/textureLod|sampler|\buFront\b/.test(shader)) throw Error('Unmapped GlassTabBar texture')
  return shader
}

export function prepareNativeTemplate(source, filename, panelClass) {
  if (!panelClass && !/<(?:MobileAction|mobile-action|text)\b|\bv-(?:if|else-if|show)\s*=|(?:\:|v-bind:)style\s*=/.test(source)) return source
  const { descriptor } = parse(source, { filename })
  const spans = []
  const labelClasses = new Map()
  const attribute = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')
  let helper = '__mobileProActionLabelClasses'
  while (new RegExp('\\b' + helper + '\\b').test(source)) helper += '_'
  let runtimeLabels = false
  let materialHelper = '__mobileProActionMaterial'
  while (source.includes(materialHelper)) materialHelper += '_'
  let runtimeMaterials = false
  let panels = false
  let panelLight = 'MobileGlassPanelLight'
  while (source.includes(panelLight)) panelLight += 'Layer'
  function visit(node, wrap = false, action = false, repeated = false) {
    // H5 discovers the theme's glass hosts via CSS. Native surfaces have
    // no querySelector. Resolve static, single-owner cards at build time,
    // before inserting material into their default slot. Never add a canvas
    // per item to a feed or change an existing decorative layer.
    if (panelClass && node.type === 1) {
      repeated ||= node.props.some(p => p.type === 7 && p.name === 'for') ||
        ['list-view', 'list-item', 'recycle-list', 'swiper'].includes(node.tag)
      const attr = name => node.props.find(p => p.type === 6 && p.name === name)?.value?.content
      const classes = attr('class')?.split(/\s+/)
      // A standalone panel can be an actionable list row. Preserve its layout
      // and leave actions with their own material or dynamic role in control.
      const plainPanel = classes?.includes('list-row') &&
        !classes.some(c => /^(?:primary|secondary|danger|text-action)$|-(?:primary|secondary|danger)-action$/.test(c)) &&
        !node.props.some(p => (p.type === 7 && p.name === 'bind' && (!p.arg?.isStatic || p.arg.content === 'class')) ||
          ['variant', 'tone', 'block', 'leading-icon', 'leadingIcon'].includes(p.arg?.content ?? p.name))
      const card = node.tag === 'view' ||
        (['MobileAction', 'mobile-action'].includes(node.tag) && (attr('variant') === 'card' || plainPanel))
      if (!repeated && card && node.children.length && descriptor.scriptSetup &&
        classes?.includes(panelClass) && !classes.includes('mobile-list-card') &&
        !node.props.some(p => ['html', 'text', 'slot', 'data-glass-skip', 'data-glass-scene', 'data-backdrop',
          'data-surface', 'glass-material', 'glassMaterial'].includes(p.arg?.content ?? p.name)) &&
        !node.children.some(c => /^(?:MobileGlass(?:CardLight|PanelLight|Rim)|mobile-glass-(?:card-light|panel-light|rim))$/.test(c.tag) ||
          c.props?.some(p => p.type === 7 && p.name === 'slot'))) {
        const start = node.children[0].loc.start.offset
        spans.push({ start, end: start, replacement: '<' + panelLight + ' />\n' })
        panels = true
      }
    }
    // App clamps text with a component property. Keep the original Web and
    // mini program line-clamp rules and respect an explicit caller limit.
    if (node.tag === 'text' && node.props.some(p => p.name === 'class' &&
      /(?:^|\s)(mobile-native-directory-tile-label|mobile-icon-picker__name|line-clamp-2)(?:\s|$)/.test(p.value?.content ?? '')) &&
      !node.props.some(p => [p.name, p.arg?.content].some(name => name === 'max-lines' || name === 'maxLines'))) {
      spans.push({ start: node.loc.start.offset + 5, clamp: true })
    }
    for (const prop of node.props ?? []) {
      if (prop.type === 7 && prop.name === 'bind' && prop.arg?.type === 4 && prop.arg.isStatic && prop.arg.content === 'style' && prop.exp?.loc) {
        // Native Vapor normalizes an array to an object, but a standalone null,
        // undefined or false style reaches Object.keys(undefined) in its renderer.
        // Keep Vue's optional-style semantics without modifying the vendor runtime.
        spans.push({ start: prop.exp.loc.start.offset, end: prop.exp.loc.end.offset, style: true })
      }
      if (prop.type !== 7 || !['if', 'else-if', 'show'].includes(prop.name)) continue
      const loc = prop.exp?.loc
      if (loc) {
        // Native Vapor requires a boolean, while Vue conditions also accept strings,
        // lengths and objects. Keep that truthiness and protect leading newlines from ASI.
        spans.push({ start: loc.start.offset, end: loc.end.offset, condition: true })
      }
    }
    let run
    for (const child of node.children ?? []) {
      const text = child.type === 2 || child.type === 5 // Vue TEXT and INTERPOLATION
      if (wrap && text) {
        if (run) run.end = child.loc.end.offset
        else {
          run = { start: child.loc.start.offset, end: child.loc.end.offset, action }
          spans.push(run)
        }
      } else {
        run = undefined
        const compoundAction = child.tag === 'MobileAction' || child.tag === 'mobile-action'
        const mixedText = child.tag === 'text' && child.children.some((part) => part.type === 1)
        let childAction = child.tag === 'template' ? action : false
        if (compoundAction) {
          const className = child.props.find(prop => prop.type === 6 && prop.name === 'class')?.value?.content || ''
          const classes = className.split(/\s+/)
          const variant = child.props.find(prop => prop.type === 6 && prop.name === 'variant')?.value?.content
          const explicitTone = child.props.find(prop => prop.type === 6 && prop.name === 'tone')?.value?.content
          const boundTone = child.props.find(prop => prop.type === 7 && prop.name === 'bind' && prop.arg?.content === 'tone')?.exp?.content
          const boundClass = child.props.find(prop => prop.type === 7 && prop.name === 'bind' && prop.arg?.content === 'class')?.exp?.content
          const boundVariant = child.props.find(prop => prop.type === 7 && prop.name === 'bind' && prop.arg?.content === 'variant')?.exp?.content
          // H5 inherits the plain clear block's 600 weight into explicit
          // text slots. Vapor only applies fonts on the text node itself.
          const clearBlock = child.props.some(p => p.type === 6 && p.name === 'block') &&
            child.props.some(p => p.type === 6 && ['glass-material', 'glassMaterial'].includes(p.name) && p.value?.content === 'clear')
          const neutralBlock = clearBlock && !boundTone && !explicitTone && !boundVariant && (!variant || variant === 'plain')
          if (neutralBlock) {
            for (const label of child.children) {
              if (label.tag !== 'text' || label.props.some(p => p.name === 'style' ||
                (p.name === 'bind' && (!p.arg || ['class', 'style'].includes(p.arg.content))))) continue
              labelClasses.set(label, 'mobile-clear-block-label')
            }
          }
          const tone = explicitTone || ['danger', 'secondary', 'primary', 'text-action'].find(kind =>
            classes.some(name => name === kind || (kind !== 'text-action' && name.endsWith('-' + kind + '-action'))))
          // Link typography is independent of the destructive colour on Vapor.
          const linkClasses = variant === 'link' && tone === 'danger' ? 'mobile-action__label--link mobile-action__label--danger' : ''
          // A single authored text node inherits the button's type on H5.
          // Attach the same native classes as a bare label, before the app's
          // own styles. Leave multi-line content, icons and dynamic slots alone.
          if ((linkClasses || (['primary', 'secondary', 'danger'].includes(tone) &&
              (!variant || variant === 'plain' || variant === 'auth'))) && !boundTone && !boundClass && !boundVariant && child.children.length === 1) {
            const label = child.children[0]
            if (label.tag === 'text' && label.children.every(p => p.type === 2 || p.type === 5) &&
                !label.props.some(p => p.name === 'style' || p.name === 'bind' ||
                  (p.name === 'class' && /(?:icon|glyph|emoji|mobile-action__label)/.test(p.value?.content ?? ''))))
              labelClasses.set(label, 'mobile-action__label ' + (linkClasses || 'mobile-action__label--' + tone))
          }
          // web-glass.ts can query authored classes. On Vapor they fall through
          // to the host view and cannot select the lens inside MobileAction.
          const ownsMaterial = child.props.some(prop =>
            (prop.name === 'bind' && (!prop.arg || !prop.arg.isStatic)) ||
            ['glassMaterial', 'glass-material', 'data-glass-skip'].includes(prop.arg?.content ?? prop.name))
          if (!ownsMaterial && !boundTone && !explicitTone && !boundVariant &&
            (!variant || variant === 'plain' || variant === 'auth') && boundClass &&
            /(?:primary|secondary)/.test(className + ' ' + boundClass)) {
            runtimeMaterials = true
            const start = child.loc.start.offset + child.tag.length + 1
            const binding = materialHelper + '([' + JSON.stringify(className) + ', (' + boundClass + ')])'
            spans.push({ start, end: start, replacement: ' :glass-material="' + attribute(binding) + '"' })
          } else if (!ownsMaterial && !boundTone && !explicitTone && !boundVariant &&
            (!variant || variant === 'plain' || variant === 'auth') && (tone === 'primary' || tone === 'secondary')) {
            const start = child.loc.start.offset + child.tag.length + 1
            spans.push({ start, end: start, replacement: ' glass-material="' + (tone === 'primary' ? 'tinted' : 'clear') + '"' })
          }
          const disabled = child.props.find(prop =>
            (prop.type === 6 && prop.name === 'disabled') ||
            (prop.type === 7 && prop.name === 'bind' && prop.arg?.content === 'disabled'))
          childAction = {
            // The plain clear host has the accent colour on H5. Native
            // slot text needs the corresponding colour on its own node.
            tone: tone === 'text-action' ? 'text' : tone || (variant === 'link' ? 'link' : neutralBlock ? 'secondary' : undefined),
            className, boundClass, variant, boundVariant, explicitTone, boundTone, linkClasses,
            disabled: disabled?.type === 7 ? disabled.exp?.content : disabled ? 'true' : undefined
          }
        }
        visit(child, Boolean(childAction) || mixedText || (wrap && child.tag === 'template'), childAction, repeated)
      }
    }
  }
  if (descriptor.template?.ast) visit(descriptor.template.ast)
  lowerStaticSelectors(descriptor, spans, labelClasses)
  for (const { start, end, action, condition, style, clamp, replacement } of spans.sort((a, b) => b.start - a.start)) {
    if (replacement !== undefined) {
      source = source.slice(0, start) + replacement + source.slice(end)
      continue
    }
    if (clamp) {
      source = source.slice(0, start) + ' :max-lines="2"' + source.slice(start)
      continue
    }
    const contents = source.slice(start, end)
    if (style) {
      source = source.slice(0, start) + '[(' + contents + '\n)]' + source.slice(end)
      continue
    }
    if (condition) {
      source = source.slice(0, start) + '!!(' + contents + '\n)' + source.slice(end)
      continue
    }
    let opening = '<text>'
    if (action) {
      if (action.boundClass || action.boundVariant || action.boundTone) {
        runtimeLabels = true
        const classes = '[' + JSON.stringify(action.className) + ', (' + (action.boundClass || 'undefined') + ')]'
        const variant = action.boundVariant ? '(' + action.boundVariant + ')' : JSON.stringify(action.variant || 'plain')
        const tone = action.boundTone ? '(' + action.boundTone + ')' : JSON.stringify(action.explicitTone)
        const expression = `${helper}(${classes}, ${variant}, (${action.disabled || 'false'})${tone ? ', ' + tone : ''})`
        opening = '<text class="mobile-action__label" :class="' + attribute(expression) + '">'
      } else {
        const modifier = action.linkClasses ? ' ' + action.linkClasses : action.tone ? ' mobile-action__label--' + action.tone : ''
        const disabled = action.disabled && attribute(action.disabled)
        const binding = disabled ? ` :class="{ 'mobile-action__label--disabled': (${disabled}) }"` : ''
        opening = '<text class="mobile-action__label' + modifier + '"' + binding + '>'
      }
    }
    if (contents.trim()) source = source.slice(0, start) + opening + contents + '</text>' + source.slice(end)
  }
  // A baseline ahead of the consumer's scoped styles preserves its
  // authored weights, colours and sizes, unlike an inline font override.
  if ([...labelClasses.values()].includes('mobile-clear-block-label'))
    source = '<style scoped>.mobile-clear-block-label { font-weight: 600; }</style>\n' + source
  if (panels) {
    source = source.replace(/<script\b[^>]*\bsetup\b[^>]*>/,
      "$&\nimport " + panelLight + " from '@mobile-core/components/MobileGlassPanelLight.vue'\n")
  }
  if (runtimeLabels || runtimeMaterials) {
    const names = []
    if (runtimeLabels) names.push('nativeActionLabelClasses as ' + helper)
    if (runtimeMaterials) names.push('nativeActionMaterial as ' + materialHelper)
    const imported = "\nimport { " + names.join(', ') + " } from '@mobile-core/native-action-label'\n"
    if (descriptor.scriptSetup) source = source.replace(/<script\b[^>]*\bsetup\b[^>]*>/, '$&' + imported)
    else if (!descriptor.script) source = '<script setup lang="ts">' + imported + '</script>\n' + source
    else throw Error('Native action labels require a setup script: ' + filename)
  }
  return source
}

function findModule(stem) {
  for (const file of [
    stem,
    stem + '.ts',
    stem + '.uts',
    stem + '.js',
    stem + '.json',
    join(stem, 'index.ts')
  ]) {
    if (lstatSync(file, { throwIfNoEntry: false })?.isFile()) return file
  }
  throw Error('Shared external source not found: ' + stem)
}

function makeManifest(source, recipe, platform) {
  if (recipe.manifest?.['uni-app-x']?.vapor === false) {
    throw Error('Native uni-app x applications require Vapor.')
  }
  const manifest = {
    name: source.name,
    appid: source.appid,
    description: source.description,
    versionName: source.versionName,
    versionCode: Number(source.versionCode),
    locale: source.locale,
    fallbackLocale: source.fallbackLocale,
    ...recipe.manifest,
    // The generated X project uses isolation 2. Classic CLI builds do not
    // read this manifest. Components opt in to App classes below.
    'uni-app-x': { ...recipe.manifest?.['uni-app-x'], styleIsolationVersion: '2', vapor: true },
    web: { ...source.h5, ...recipe.manifest?.web },
    'mp-weixin': { ...source['mp-weixin'], ...recipe.manifest?.['mp-weixin'] },
    uniStatistics: recipe.manifest?.uniStatistics ?? source.uniStatistics
  }
  if (!Number.isSafeInteger(manifest.versionCode) || manifest.versionCode < 1)
    throw Error('Invalid application versionCode')
  return manifest
}

function registerAndroidMapProjection(project) {
  // Add the adapter to the staged copy only. Never edit the operator's SDK.
  const extras = join(sharedRoot, '../native/map-projection/app-android')
  const target = join(project, 'uni_modules/uni-map-amap/utssdk/app-android')
  const entry = join(target, 'index.uts')
  const source = readFileSync(entry, 'utf8').trimEnd()
  const methods = readFileSync(join(extras, 'register.uts'), 'utf8').trim()
  const helper = 'MobileMapProjection.kt'
  if (source.includes('projectMobileMap') || existsSync(join(target, helper)))
    throw Error('Mobile map projection is already registered')
  copyFileSync(join(extras, helper), join(target, helper))
  // Both initial and updated marker icons pass through the same SDK loader.
  const icons = source.replaceAll('UTSAndroid.convert2AbsFullPath(value.iconPath)', 'mobileMapIconPath(value.iconPath)')
  if (icons === source || !source.includes('internalMapRegistry.get(nodeId)'))
    throw Error('Android AMap adapter no longer matches the staged SDK')
  writeFileSync(entry, icons + '\n\n' + methods + '\n')
}

function registerFileClipboard(project, platform) {
  const extras = join(sharedRoot, '../native/file-clipboard', platform)
  const target = join(project, 'uni_modules/mobile-pro-links/utssdk', platform)
  const helper = platform === 'app-android' ? 'FileClipboard.java' : 'FileClipboard.ets'
  const entry = join(target, 'index.uts')
  const body = readFileSync(entry, 'utf8').replaceAll('\r\n', '\n').trimEnd()
  const methods = readFileSync(join(extras, 'register.uts'), 'utf8').replaceAll('\r\n', '\n').trim()
  const imports = platform === 'app-harmony' ? "import { FileClipboard } from './FileClipboard.ets'\n" : ''
  if (body.includes('beginFileClipboard') || existsSync(join(target, helper)))
    throw Error('Clipboard is already registered in mobile-pro-links')
  copyFileSync(join(extras, helper), join(target, helper))
  writeFileSync(entry, imports + body + '\n\n' + methods + '\n')
}

export function prepareXProject(applicationRoot, platform, { testMiniProgram = false } = {}) {
  const root = realpathSync(applicationRoot)
  const recipe = readJson(join(root, 'mobile-x.json'))
  if (!targets.has(platform) || !recipe.platforms.includes(platform))
    throw Error('Unsupported application target: ' + platform)
  if (testMiniProgram && platform !== 'mp-weixin')
    throw Error('The tourist test identity is only valid for a WeChat simulator project.')
  return withNativeWorkspaceSources(root, platform, recipe, (src, config) =>
    prepareSources(root, src, config, platform, testMiniProgram))
}

function prepareSources(root, src, recipe, platform, testMiniProgram) {
  const mapProvider = nativeMapProvider(recipe, platform)
  const amapPlugin = mapProvider === 'amap'
    ? verifyAmapPlugin(resolve(process.env.MOBILE_AMAP_PLUGIN_DIR || join(sharedRoot, '../uni_modules/uni-map-amap')), platform)
    : undefined
  const parent = join(root, 'dist', 'uni-app-x')
  mkdirSync(parent, { recursive: true })
  const project = mkdtempSync(join(parent, 'project-'))
  const externalRoots = (recipe.clientSourceRoots || []).map((name) => {
    const directory = realpathSync(resolve(root, name))
    if (directory === root || isAbsolute(name) || !childrenOf(root, directory))
      throw Error('Invalid client source root: ' + name)
    return directory
  })
  const written = new Set()
  const sharedFiles = mobileCoreFiles()
  const isPage = file => /^(?:clients\/[\w-]+\/)?pages\//.test(slash(relative(src, file))) && !slash(relative(src, file)).includes('/modules/')
  let usesNativeLinks = false
  let nativeFileClipboard = false

  function outputFor(file) {
    if (childrenOf(sharedRoot, file))
      return join(project, '_mobile-core', xName(relative(sharedRoot, file)))
    if (childrenOf(src, file)) return join(project, xName(relative(src, file)))
    if (externalRoots.some((directory) => childrenOf(directory, file)))
      return join(project, '_external', xName(relative(root, file)))
    throw Error('Client import leaves the declared source roots: ' + relative(root, file))
  }

  function convert(file, target, code) {
    return code.replace(
      /(\bfrom\s+|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*|@(?:use|import|forward)\s+|\bsrc\s*=\s*)(['"])([^'"\n]+)\2/g,
      (original, start, quote, name) => {
        let ref
        if (name.startsWith('@mobile-core/')) {
          // The chooser and the gallery's documentation link use the native
          // browser bridge. Count consumer imports only: all core files are staged.
          if (childrenOf(src, file) && /^@mobile-core\/components\/(MobileApplicationChooser|MobileModuleWorkbench|MobileModulePage|MobileGlassGallery|MobileGlassExamples)\.vue$/.test(name))
            usesNativeLinks = true
          ref = resolve(sharedRoot, name.slice('@mobile-core/'.length))
        } else if (name.startsWith('@/')) ref = resolve(src, name.slice(2))
        else if (name.startsWith('.')) ref = resolve(dirname(file), name)
        else return original
        const external = !childrenOf(sharedRoot, ref) && !childrenOf(src, ref)
        if (external) {
          if (!externalRoots.some((dir) => childrenOf(dir, ref)))
            throw Error('Undeclared external import in ' + relative(root, file) + ': ' + name)
          ref = findModule(ref)
          emit(ref)
        }
        let link = slash(relative(dirname(target), outputFor(ref)))
        if (!extname(name) && external) link = link.replace(/\.(ts|js|uts)$/, '')
        if (!link.startsWith('.')) link = './' + link
        return start + quote + link + quote
      }
    )
  }

  function emit(file) {
    if (written.has(file)) return
    written.add(file)
    const target = outputFor(file)
    if (existsSync(target)) throw Error('Two sources would generate ' + relative(project, target))
    mkdirSync(dirname(target), { recursive: true })
    const path = childrenOf(sharedRoot, file) ? sharedFiles.get(slash(relative(sharedRoot, file))) : undefined
    if (sourceExtensions.has(extname(file))) {
      let source = path ? readMobileCore(path).toString('utf8') : readFileSync(file, 'utf8')
      // Keep the opt-in file reader out of every other generated project.
      if (!nativeFileClipboard && file === join(sharedRoot, 'mobile-file-picker.ts'))
        source = source.replace(/^\/\/ #ifdef APP-ANDROID \|\| APP-HARMONY\r?\nexport \{ fromPath as mobileFileFromPath \}\r?\n\/\/ #endif\r?\n/m, '')
      if (platform.startsWith('app-') && file === join(sharedRoot, 'vendor/liquid-glass/glass-tab-bar-motion.ts'))
        source = prepareTabBarMotion(source)
      if (file === join(sharedRoot, 'components/MobileNativeMap.vue') && mapProvider)
        source = prepareNativeMapProvider(source, mapProvider)
      if (file === join(sharedRoot, 'native-map.ts') && mapProvider)
        source = prepareNativeMapRuntimeProvider(source, mapProvider)
      if (platform.startsWith('app-') && /\.u?vue$/.test(file)) {
        const panelClass = childrenOf(src, file) && ['app-android', 'app-harmony'].includes(platform)
          ? recipe.nativePanelClass : undefined
        source = prepareNativeTemplate(source, file, panelClass)
      }
      if (
        file.endsWith('.vue') &&
        /\bstyleIsolation:\s*['"](?:shared|apply-shared)['"]/.test(source)
      ) {
        // uni-app x 2.0 reads this at the top level. Keep the WeChat-specific options as well.
        const page = isPage(file)
        source = source.replace(
          /\bdefineOptions\(\{\s*(?=options:)/,
          "defineOptions({ styleIsolation: '" + (page ? 'app' : 'app-and-page') + "', "
        )
      } else if (platform !== 'mp-weixin' && file.endsWith('.vue') && file !== join(src, 'App.vue')
        && !isPage(file) && !/\bstyleIsolation\s*:/.test(source)) {
        // Classic apps use their App stylesheet in authored components. In Vapor 2.0 a component
        // defaults to isolated, so a shared class on one of its descendants would otherwise be lost.
        if (/\bdefineOptions\s*\(\s*\{/.test(source)) {
          source = source.replace(/\bdefineOptions\s*\(\s*\{/, "defineOptions({ styleIsolation: 'app', ")
        } else if (/<script\b[^>]*\bsetup\b[^>]*>/.test(source)) {
          source = source.replace(/<script\b[^>]*\bsetup\b[^>]*>/, "$&\ndefineOptions({ styleIsolation: 'app' })\n")
        } else if (!/<script\b/.test(source)) {
          source = "<script setup lang=\"ts\">\ndefineOptions({ styleIsolation: 'app' })\n</script>\n" + source
        }
      }
      // HBuilderX 5.38 embeds a Sass parser predating "not (condition)".
      // Interpolate the query verbatim so the browser applies the same
      // contrast and transparency preferences as classic H5.
      if (platform === 'web' && source.includes('@media not (')) {
        const prepareQueries = css => css.replace(/@media not (\([\w(): -]+\))\s*\{/g, "@media not all and #{'$1'} {")
        if (file.endsWith('.scss')) source = prepareQueries(source)
        else if (/\.u?vue$/.test(file))
          source = source.replace(/<style\b[^>]*\blang=["']scss["'][^>]*>[\s\S]*?<\/style>/g, prepareQueries)
      }
      if (platform === 'web' && /\.u?vue$/.test(file)) {
        source = importWebWotComponents(source, file, parse)
        if (isPage(file)) {
          source = source.replace(/<script\b[^>]*\bsetup\b[^>]*>/, tag =>
            tag + "\nimport { useWebVaporPageLifecycle } from '@mobile-core/web-vapor-page'\nuseWebVaporPageLifecycle()\n"
          )
        }
      }
      writeFileSync(target, convert(file, target, source))
    } else copyFileSync(path ? join(sharedRoot, path) : file, target)
  }

  function copyTree(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = join(directory, entry.name)
      if (directory === src && ['_mobile-core', 'manifest.json'].includes(entry.name)) continue
      // Use the current package even if the last H5 build used another icon set.
      if (directory === join(src, 'static') && entry.name === generatedIcons &&
          existsSync(join(file, '.mobile-pro-generated'))) continue
      if (entry.isSymbolicLink())
        throw Error('Check symbolic link before staging application source: ' + file)
      if (entry.isDirectory()) copyTree(file)
      else if (entry.isFile()) emit(file)
    }
  }

  copyTree(src)
  prepareMobileIcons(project, recipe.sharedIcons)
  const links = recipe.nativeLinks ?? usesNativeLinks
  const stageLinks = platform.startsWith('app-') && (links === true || (Array.isArray(links) && links.includes(platform)))
  nativeFileClipboard = stageLinks && recipe.nativeFileClipboard === true && ['app-android', 'app-harmony'].includes(platform)
  for (const id of sharedFiles.keys()) {
    if (!nativeFileClipboard && ['native-file-clipboard.ts', 'native-clipboard.d.ts'].includes(id)) continue
    // Pure track dependencies are staged separately below.
    if (platform !== 'web') {
      if (/^(?:web-glass(?:-.*)?\.(?:ts|vue)|components\/WebGlass\w+\.vue)$/.test(id) &&
        !(['app-android', 'app-harmony'].includes(platform) && id === 'web-glass-examples.ts')) continue
      if (id.startsWith('vendor/liquid-glass/') &&
        (!platform.startsWith('app-') || !['vendor/liquid-glass/glass-wave-model.ts', 'vendor/liquid-glass/LICENSE'].includes(id))) continue
    }
    emit(join(sharedRoot, id))
  }
  if (platform.startsWith('app-')) emit(join(sharedRoot, 'vendor/liquid-glass/glass-tab-bar-motion.ts'))
  if (platform.startsWith('app-')) {
    for (const file of ['physics.ts', 'tokens.ts']) {
      emit(join(sharedRoot, 'vendor/liquid-glass/controls/glass', file))
    }
  }
  const nativeGlass = recipe.nativeGlass !== false
  if (platform === 'app-android' && nativeGlass) {
    const plugin = 'mobile-pro-glass'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), {
      recursive: true, errorOnExist: true, force: false
    })
    const lens = join(project, 'uni_modules', plugin, 'utssdk/app-android/GlassEffect.java')
    const java = readFileSync(lens, 'utf8')
    const engine = readFileSync(join(sharedRoot, 'vendor/liquid-glass/engine.ts'), 'utf8')
    const marker = '"/* MOBILE_PRO_TAB_FACE */"'
    if (!java.includes(marker)) throw Error('Missing Android dock shader entry point')
    writeFileSync(lens, java.replace(marker, () => JSON.stringify(prepareDockShader(engine))))
    writeFileSync(outputFor(join(sharedRoot, 'glass-bridge.ts')),
      "export { readSystemTop, releaseGlassSheetEditor, bindGlass, updateGlassWave, updateGlassDock, updateGlassWash, updateGlassCard, updateGlassCheck, updateGlassBadge, updateGlassInput, updateGlassRim, updateGlassDockShadow, readTabSlide, updateTabSlide } from '@/uni_modules/mobile-pro-glass'\n")
  }
  if (amapPlugin) cpSync(amapPlugin, join(project, 'uni_modules/uni-map-amap'), {
    recursive: true, force: false, errorOnExist: true
  })
  if (amapPlugin && platform === 'app-android') {
    registerAndroidMapProjection(project)
    writeFileSync(outputFor(join(sharedRoot, 'native-map-bridge.ts')),
      "export { projectMobileMap, setMobileMapPitch, fitMobileMapZoom, recenterMobileMap } from '@/uni_modules/uni-map-amap'\n")
    prepareAndroidAmapKey(join(project, 'uni_modules/uni-map-amap/utssdk/app-android/AndroidManifest.xml'), process.env.AMAP_ANDROID_API_KEY)
  }
  if (platform === 'app-harmony') {
    const nativeConfigs = join(root, 'harmony-configs')
    function stageNativeConfig(from, to) {
      const info = lstatSync(from)
      if (info.isSymbolicLink()) throw Error('Check symbolic link before staging Harmony configuration: ' + from)
      if (info.isDirectory()) {
        mkdirSync(to, { recursive: true })
        for (const name of readdirSync(from)) stageNativeConfig(join(from, name), join(to, name))
      } else if (info.isFile()) copyFileSync(from, to)
    }
    if (existsSync(nativeConfigs)) stageNativeConfig(nativeConfigs, join(project, 'harmony-configs'))
    if (mapProvider === 'amap') {
      prepareHarmonyAmapKey(join(project, 'harmony-configs/entry/src/main/module.json5'), process.env.AMAP_HARMONY_API_KEY)
    }
  }
  if (platform === 'app-harmony' && recipe.harmonyLocation) {
    const plugin = 'mobile-pro-location'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), {
      recursive: true,
      errorOnExist: true,
      force: false
    })
  }
  if (stageLinks) {
    const plugin = 'mobile-pro-links'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), {
      recursive: true,
      errorOnExist: true,
      force: false
    })
    if (nativeFileClipboard) registerFileClipboard(project, platform)
  }
  if (platform.startsWith('app-') && recipe.nativeCredentials) {
    const module = realpathSync(resolve(src, recipe.nativeCredentials.module))
    const implementation = realpathSync(resolve(root, recipe.nativeCredentials.implementation))
    if (!childrenOf(src, module) || !childrenOf(join(root, 'x'), implementation))
      throw Error('Invalid native credential module')
    const plugin = 'mobile-pro-credentials'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), {
      recursive: true,
      errorOnExist: true,
      force: false
    })
    const target = outputFor(module)
    writeFileSync(target, convert(module, target, readFileSync(implementation, 'utf8')))
  }
  const configuredManifest = makeManifest(readJson(join(src, 'manifest.json')), recipe, platform)
  const manifest = mapProvider === 'amap' ? withoutTencentMapModule(configuredManifest, platform) : configuredManifest
  if (testMiniProgram) {
    manifest['mp-weixin'].appid = 'touristappid'
    manifest.uniStatistics = { enable: false }
  }
  if (platform === 'app-harmony' && (nativeGlass || recipe.harmonyServices)) {
    if (nativeGlass) {
      writeFileSync(outputFor(join(sharedRoot, 'harmony-visual-bridge.ts')),
        "export { installHarmonyVisuals } from './harmony-services'\n" +
        "export { isHarmonyMotionReduced } from '@/uni_modules/mobile-pro-harmony'\n")
    }
    const plugin = 'mobile-pro-harmony'
    cpSync(join(sharedRoot, '../uni_modules', plugin), join(project, 'uni_modules', plugin), { recursive: true, force: false, errorOnExist: true })
    const sizes = {}
    let narrowWidth
    compileString("@use 'typography'; $_: collect-roles(typography.$roles, typography.$narrow-width);", {
      loadPaths: [join(project, '_mobile-core/styles')],
      functions: { 'collect-roles($roles, $width)': ([roles, width]) => {
        narrowWidth = width.assertNumber().value
        for (const [role, values] of roles.assertMap().contents) {
          sizes[role.assertString().text] = values.asList.slice(0, 2).map(size => size.assertNumber().value).toArray()
        }
        return sassNull
      } }
    })
    writeFileSync(join(project, '_mobile-core/harmony-type-roles.ts'),
      'export const harmonyTypeRoles: Readonly<Record<string, readonly [number, number]>> = ' + JSON.stringify(sizes, null, 2) + '\n' +
      'export const harmonyNarrowTextWidth = ' + narrowWidth + '\n')
  }
  if (platform === 'app-harmony' && recipe.harmonySystemText) {
    const scope = join(project, 'harmony-configs', 'AppScope')
    const appConfig = join(scope, 'app.json5')
    const profiles = join(scope, 'resources', 'base', 'profile')
    // Hosts that supply their own AppScope retain control of their app configuration.
    if (!existsSync(appConfig)) {
      const bundleName = manifest['app-harmony']?.distribute?.bundleName
      if (!bundleName) throw Error('Configure the Harmony bundle name before enabling system text scaling.')
      mkdirSync(profiles, { recursive: true })
      writeJson(appConfig, { app: {
        bundleName,
        versionName: manifest.versionName,
        versionCode: manifest.versionCode,
        icon: '$media:layered_image',
        label: '$string:app_name',
        configuration: '$profile:mobile_text'
      } })
      writeJson(join(profiles, 'mobile_text.json'), { configuration: { fontSizeScale: 'followSystem' } })
    }
  }
  writeJson(join(project, 'manifest.json'), manifest)
  // HBuilderX selects the Web Vapor compiler and its Vue runtime before loading Vite.
  if (platform === 'web') writeFileSync(join(project, '.vapor'), '')
  const html = readFileSync(join(root, 'index.html'), 'utf8')
  writeFileSync(
    join(project, 'index.html'),
    html.replace(/(["'])\/src\/(main\.(?:ts|js|uts))\1/, '$1/$2$1')
  )
  // Run each application's own Vite hooks, including its public environment checks and first paint.
  const hostConfig = slash(relative(project, join(root, 'vite.config.ts')))
  // Initialize before evaluating the host config, including configs exported as plain objects.
  writeFileSync(join(project, 'mobile-x-env.mjs'), 'process.env.MOBILE_X_PROJECT = import.meta.dirname\n')
  writeFileSync(
    join(project, 'vite.config.ts'),
    'import "./mobile-x-env.mjs"\n' +
      'export { default } from ' + JSON.stringify(hostConfig) + '\n'
  )
  const licenses = join(project, 'static', 'fonts')
  mkdirSync(licenses, { recursive: true })
  if (platform.startsWith('app-')) {
    copyFileSync(join(sharedRoot, '../assets/fonts/mobile-pro-icons.ttf'), join(licenses, 'mobile-pro-icons.ttf'))
  }
  const profile = nativeTextProfile(recipe, platform.replace(/^app-/, ''))
  for (const name of textFonts(profile))
    copyFileSync(join(sharedRoot, '../assets/fonts', name), join(licenses, name))
  for (const name of ['NotoSansSC-OFL.txt', 'BootstrapIcons-MIT.txt']) {
    copyFileSync(join(sharedRoot, '../assets/fonts', name), join(licenses, name))
  }
  const modules = realpathSync(join(root, 'node_modules'))
  symlinkSync(
    modules,
    join(project, 'node_modules'),
    process.platform === 'win32' ? 'junction' : 'dir'
  )
  prepareWotForX(project, root, platform, prepareNativeTemplate)
  return project
}
