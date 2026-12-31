import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync
} from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

// Wot 2.6 emits both CDN URLs and a relative TTF through Sass @use. Replace
// the two faces after Sass, before Vite collects URLs, without editing Wot.
export function embedWebWotIcons(applicationRoot) {
  let src
  return {
    postcssPlugin: 'mobile-pro-web-wot-icons',
    Once(root) {
      let embedded = false
      root.walkAtRules('font-face', face => {
        const family = face.nodes?.find(node => node.prop === 'font-family')?.value
        if (!/^['"]?wd-icons['"]?$/.test(family)) return
        const sources = face.nodes.filter(node => node.prop === 'src')
        if (!sources.some(node => /at\.alicdn\.com\/t\/c\/font_5024693_|\biconfont\.ttf\b/.test(node.value))) return
        if (embedded) return face.remove()
        if (!src) {
          const local = join(applicationRoot, 'node_modules/@wot-ui/ui/components/wd-icon/iconfont.ttf')
          const file = existsSync(local) ? local : createRequire(import.meta.url).resolve('@wot-ui/ui/components/wd-icon/iconfont.ttf')
          src = "url('data:font/ttf;base64," + readFileSync(file).toString('base64') + "') format('truetype')"
        }
        sources[0].value = src
        for (const duplicate of sources.slice(1)) duplicate.remove()
        embedded = true
      })
    }
  }
}

// Web Vapor does not emit the resolveComponent call that HBuilderX's easycom pass looks for.
// Bind each Wot tag in the template so the compiler renders its component, including nested popups.
export function importWebWotComponents(source, filename, parse) {
  if (!source.includes('<wd-')) return source
  const { descriptor } = parse(source, { filename })
  const template = descriptor.template
  if (!template) return source
  const names = new Map()
  const content = template.content.replace(/<!--[\s\S]*?-->|(<\/?)(wd-[\w-]+)(?=[\s/>])/g, (tag, prefix, name) => {
    if (!name) return tag
    const local = 'MobilePro' + name.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('')
    names.set(name, local)
    return prefix + local
  })
  if (!names.size) return source
  const imports = [...names].map(([name, local]) =>
    'import ' + local + " from '@wot-ui/ui/components/" + name + '/' + name + ".vue'"
  ).join('\n') + '\n'
  const start = template.loc.start.offset
  const edited = source.slice(0, start) + content + source.slice(template.loc.end.offset)
  if (!descriptor.scriptSetup) {
    const language = descriptor.script?.lang
    const tag = language ? '<script setup lang="' + language + '">' : '<script setup>'
    return tag + '\n' + imports + '</script>\n' + edited
  }
  return edited.replace(/<script\b[^>]*\bsetup\b[^>]*>/, tag => tag + '\n' + imports)
}

// Wot 2.x keeps static WeChat component metadata in a second script block.
// Vapor accepts that same metadata through defineOptions in the setup block.
function adaptComponent(source, filename, { parse, babelParse, extractIdentifiers }, propsAt) {
  // Vue's SFC reader does not preprocess uni's conditional renderjs/WXS modules.
  // Mask them at equal offsets for this parse. The original remains available to HBuilderX.
  const parsable = source.replace(/<script\b[^>]*\bmodule\s*=[^>]*>[\s\S]*?<\/script>/gi, (block) =>
    block.replace(/[^\r\n]/g, ' ')
  )
  const { descriptor } = parse(parsable, { filename })
  const { script, scriptSetup } = descriptor
  if (!script || !scriptSetup) return source
  const { program } = babelParse(script.content, { sourceType: 'module', plugins: ['typescript'] })
  if (program.body.length !== 1) return source
  const declaration = program.body[0]
  if (
    declaration.type !== 'ExportDefaultDeclaration' ||
    declaration.declaration.type !== 'ObjectExpression'
  )
    return source
  const options = declaration.declaration
  if (
    !options.properties.every(
      (p) =>
        p.type === 'ObjectProperty' &&
        !p.computed &&
        ['name', 'options', 'externalClasses'].includes(p.key.name)
    )
  )
    return source
  const optionSource = script.content
    .slice(options.start, options.end)
    .replace(/^\{/, "{styleIsolation: 'app-and-page',")
  const removeStart = source.lastIndexOf('<script', script.loc.start.offset)
  const removeEnd = source.indexOf('>', script.loc.end.offset) + 1
  const edits = [
    { start: removeStart, end: removeEnd, value: '' },
    {
      start: scriptSetup.loc.start.offset,
      end: scriptSetup.loc.start.offset,
      value: '\ndefineOptions(' + optionSource + ')\n'
    }
  ]
  if (propsAt) {
    // Vapor 5.34 cannot resolve names implicit in an imported runtime props object.
    // Expose only referenced props, retaining Vue reactivity and the original validation.
    const call = /\bconst\s+(\w+)\s*=\s*defineProps\((\w+)\)/.exec(scriptSetup.content)
    if (call && descriptor.template) {
      const local = new Set()
      const setup = babelParse(scriptSetup.content, {
        sourceType: 'module',
        plugins: ['typescript'],
        errorRecovery: true
      })
      for (const declaration of setup.program.body) {
        if (declaration.id?.name) local.add(declaration.id.name)
        for (const item of declaration.specifiers ?? [])
          if (item.local?.name) local.add(item.local.name)
        for (const item of declaration.declarations ?? []) {
          for (const id of extractIdentifiers(item.id)) local.add(id.name)
        }
      }
      const names = propsAt(filename, call[2]).filter(
        (name) =>
          /^[$A-Z_a-z][$\w]*$/.test(name) &&
          !local.has(name) &&
          new RegExp('\\b' + name + '\\b').test(descriptor.template.content)
      )
      if (names.length) {
        const index = scriptSetup.loc.start.offset + call.index + call[0].length
        edits.push({
          start: index,
          end: index,
          value:
            '\nimport { toRefs as mobileXToRefs } from "vue"\nconst { ' +
            names.join(', ') +
            ' } = mobileXToRefs(' +
            call[1] +
            ')\n'
        })
      }
    }
  }
  for (const edit of edits.sort((a, b) => b.start - a.start)) {
    source = source.slice(0, edit.start) + edit.value + source.slice(edit.end)
  }
  return source
}

function runtimePropNames(root, ts) {
  const components = join(root, 'components')
  const files = readdirSync(components)
    .map((name) => join(components, name, 'types.ts'))
    .filter(existsSync)
  const program = ts.createProgram(files, {
    skipLibCheck: true,
    types: [],
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler
  })
  const checker = program.getTypeChecker()
  return (component, name) => {
    const file = program.getSourceFile(join(dirname(component), 'types.ts'))
    if (!file) return []
    const module = checker.getSymbolAtLocation(file)
    const symbol = module && checker.getExportsOfModule(module).find((item) => item.name === name)
    if (!symbol?.valueDeclaration) return []
    return checker
      .getTypeOfSymbolAtLocation(symbol, symbol.valueDeclaration)
      .getProperties()
      .map((property) => property.name)
  }
}

// Vapor has no ::before. Derive the text and font from the same pinned Wot
// package, so updates never leave hand-maintained codepoints out of sync.
function stageIconFont(root, project, destination) {
  const source = join(root, 'components/wd-icon')
  const sheet = readFileSync(join(source, 'iconfont.scss'), 'utf8')
  const glyphs = {}
  for (const [, name, code] of sheet.matchAll(/\.wd-icon-([\w-]+)::?before\s*\{\s*content:\s*["']\\([\da-fA-F]+)["']/g)) {
    glyphs[name] = String.fromCodePoint(parseInt(code, 16))
  }
  if (!Object.keys(glyphs).length || Object.keys(glyphs).length !== (sheet.match(/\.wd-icon-[\w-]+::?before\s*\{/g) ?? []).length)
    throw Error('Cannot map the installed Wot icon font to native text. Check wd-icon/iconfont.scss.')
  writeFileSync(join(destination, 'components/wd-icon/glyphs.ts'),
    'export const glyphs: Record<string, string> = ' + JSON.stringify(glyphs) + '\n')
  copyFileSync(join(source, 'iconfont.ttf'), join(project, 'static/fonts/wd-icons.ttf'))
  copyFileSync(join(root, 'LICENSE'), join(project, 'static/fonts/Wot-LICENSE.txt'))
}

export function prepareWotForX(project, applicationRoot, platform, nativeTemplate) {
  const native = platform?.startsWith('app-')
  if (native && typeof nativeTemplate !== 'function')
    throw Error('Native Wot components require the shared Vapor template adapter.')
  const require = createRequire(join(applicationRoot, 'package.json'))
  const compiler = require('@vue/compiler-sfc')
  const root = realpathSync(join(applicationRoot, 'node_modules/@wot-ui/ui'))
  const destination = join(project, '_wot')
  const propsAt = platform === 'web' || platform?.startsWith('app-')
    ? runtimePropNames(root, require('typescript'))
    : undefined

  const adapters = new Map(['Icon', 'Loading'].map(part => {
    const tag = 'wd-' + part.toLowerCase()
    return [join(root, 'components', tag, tag + '.vue'), new URL('../packages/mobile-core/native/wot/Wd' + part + '.vue', import.meta.url)]
  }))

  function copyDirectory(from, to) {
    mkdirSync(to, { recursive: true })
    for (const entry of readdirSync(from, { withFileTypes: true })) {
      const file = join(from, entry.name)
      const target = join(to, entry.name)
      if (entry.isDirectory()) copyDirectory(file, target)
      else if (entry.isFile() && entry.name.endsWith('.vue')) {
        // Wot's web spinner animations use masks and structural selectors that
        // Vapor rejects. Native shows Pro's circular indicator for every type.
        const replacement = native && adapters.get(file)
        let source = replacement
          ? readFileSync(replacement, 'utf8')
          : adaptComponent(readFileSync(file, 'utf8'), file, compiler, propsAt)
        if (platform === 'web') source = importWebWotComponents(source, file, compiler.parse)
        // Dependency templates also contain truthy strings, slot functions and optional props.
        // Native Vapor requires a real boolean for every dynamic condition.
        if (native) source = nativeTemplate(source, file)
        writeFileSync(target, source)
      } else if (entry.isFile()) copyFileSync(file, target)
      else throw Error('Unexpected Wot package entry: ' + file)
    }
  }

  for (const name of ['common', 'components', 'composables', 'locale', 'styles'])
    copyDirectory(join(root, name), join(destination, name))
  if (native) stageIconFont(root, project, destination)
  for (const name of ['LICENSE', 'package.json', 'index.ts'])
    copyFileSync(join(root, name), join(destination, name))
  const pages = join(project, 'pages.json')
  const source = readFileSync(pages, 'utf8')
  writeFileSync(pages, source.replaceAll('"@wot-ui/ui/components/', '"@/_wot/components/'))
}
