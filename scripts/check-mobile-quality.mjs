import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, posix, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import { getApplications } from './modules.mjs'
import { isPrivateMobileEnv } from './mobile-runtime.mjs'
import { readMobilePages } from './mobile-pages.mjs'
import { mobileCoreFiles } from './mobile-core-source.mjs'

const root = resolve(import.meta.dirname, '..')
const excluded = new Set(['vendor', '_mobile-core', 'node_modules', 'uni_modules', 'unpackage'])
const code = /\.(?:[cm]?[jt]sx?|u?vue|uts|ets|java|kt|swift|json5?|s?css)$/i
const deployment = /https?:\/\/(?:[\w.-]+\.supabase\.(?:co|net|in)|[\w.-]+\.github\.io|localhost|\d{1,3}(?:\.\d{1,3}){3})\b|^:\d{4,5}(?:\/|$)/i
const credential = /\bsb_(?:secret|publishable)_[\w-]{12,}|\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/

const componentName = /^(?:index|[A-Z][A-Za-z0-9]*)\.u?vue$/
const componentEntry = /^components\/(?:[a-z][a-z0-9-]*\/)+[A-Z][A-Za-z0-9]*\/(?:index|modules\/(?:[a-z][a-z0-9-]*\/)*[A-Z][A-Za-z0-9]*)\.u?vue$/
const sourceRoots = new Set(['api', 'assets', 'components', 'composables', 'config', 'pages', 'static', 'stores', 'styles', 'types', 'utils', 'vendor', 'nativeResources', 'uni_modules'])
const sourceEntries = new Set(['App.vue', 'App.uvue', 'env.d.ts', 'main.ts', 'main.uts', 'manifest.json', 'pages.json', 'theme.json', 'uni.scss', 'Info.plist'])

export function inspectMobileLayout(file) {
  const path = file.replaceAll('\\', '/')
  if (path.startsWith('modules/supabase-mobile-note/')) return
  const name = posix.basename(path)
  if (/\.u?vue$/i.test(name) && !componentName.test(name)) return 'Vue 文件使用大驼峰或 index.vue'
  const match = /^(?:packages\/mobile-core|templates\/starter|modules\/supabase-mobile-[^/]+)\/src\/(.+)$/.exec(path)
  if (!match) return
  const local = match[1]
  if (path.startsWith('packages/mobile-core/src/') &&
      /^(?:pages\/|pages\.json$|App\.u?vue$|main\.u?ts$|manifest\.json$)/i.test(local)) {
    return '应用入口和页面路由由子仓维护，公共库只提供可复用能力'
  }
  if (/\.(?:java|kt|swift|ets)$/.test(name)) return '原生实现不能放入前端 src'
  if (!local.includes('/')) {
    if (!sourceEntries.has(name)) return 'src 根目录只保留应用入口和框架配置'
    return
  }
  const area = local.split('/')[0]
  if (!sourceRoots.has(area)) return '请按移动端目录规范归类源码'
  if (componentName.test(name) && area === 'components' && !componentEntry.test(local)) {
    return '组件放在 components/分类/组件名/index.vue，私有组件放在同级 modules/'
  }
  if (componentName.test(name) && area !== 'components' && area !== 'pages') return 'Vue 文件应放在 components 或 pages'
  if (area === 'pages' && componentName.test(name) && !/^pages\/(?:[a-z][a-z0-9-]*\/)+[^/]+$/.test(local)) {
    return '页面和私有子组件须放在小写分类目录下'
  }
  if (area === 'pages' && local.includes('/modules/') && /^index\.u?vue$/.test(name)) return '页面子组件使用大驼峰文件名'
}

// Match only spelling variants of registered local pages. Remote and dynamic
// destinations can legitimately belong to a different application.
const routeKey = path => path.toLowerCase().replaceAll('-', '')
export function pageLinkChecker(pages) {
  const routes = new Set(pages.map(page => page.route))
  const names = new Set([...routes].map(routeKey))
  return value => {
    const route = /^(?:#?\/)?(pages\/[\w/-]+)(?:[?#]|$)/.exec(value)?.[1]
    return !!route && !routes.has(route) && names.has(routeKey(route))
  }
}

export function inspectPageFiles(pages, files) {
  const routes = new Set()
  const issues = []
  for (const { route } of pages) {
    if (routes.has(route)) issues.push({ path: 'pages.json', rule: '重复页面 ' + route })
    routes.add(route)
    if (!files.has(route + '.vue') && !files.has(route + '.uvue')) {
      issues.push({ path: 'pages.json', rule: '页面路径或大小写不匹配 ' + route })
    }
    if (route.includes('/modules/')) issues.push({ path: 'pages.json', rule: '不能把私有组件注册为页面 ' + route })
  }
  for (const path of files) {
    if (!/\.u?vue$/.test(path)) continue
    if (path.startsWith('pages/') && !path.includes('/modules/') && !routes.has(path.replace(/\.u?vue$/, ''))) {
      issues.push({ path, rule: '未注册的页面组件应放到所属页面的 modules/' })
    }
    if (path.startsWith('components/') && path.includes('/modules/')) {
      const dir = path.slice(0, path.indexOf('/modules/'))
      if (!files.has(dir + '/index.vue') && !files.has(dir + '/index.uvue')) {
        issues.push({ path, rule: '私有组件缺少所属组件入口' })
      }
    }
  }
  return issues
}

function isModuleReference(node) {
  const parent = node.parent
  if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)) return parent.moduleSpecifier === node
  if (ts.isExternalModuleReference(parent)) return true
  if (ts.isLiteralTypeNode(parent) && ts.isImportTypeNode(parent.parent)) return parent.parent.argument === parent
  if (!ts.isCallExpression(parent) || parent.arguments[0] !== node) return false
  const callee = parent.expression
  return callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === 'require')
}

const sourceSuffixes = ['', '.ts', '.d.ts', '.js', '.mjs', '.uts', '.tsx', '.vue', '.uvue', '.json', '/index.ts', '/index.js', '/index.vue', '/index.uvue']

function resolveSource(files, path) {
  for (const suffix of sourceSuffixes) {
    if (files.has(path + suffix)) return path + suffix
  }
}

// Check the spelling recorded by the filesystem, even on Windows. Public IDs
// are aliases, not permission to import another component's private children.
function importIssue(file, specifier, coreFiles, sourceFiles) {
  const id = specifier.replaceAll('\\', '/').split(/[?#]/, 1)[0]
  const shared = file.startsWith('packages/mobile-core/')
  const src = file.match(/^.+?\/src\//)?.[0]
  let target
  if (id.startsWith('@mobile-core/')) {
    if (!coreFiles) return
    const key = resolveSource(coreFiles, id.slice('@mobile-core/'.length))
    if (!key) return '公共模块不存在或引用大小写不匹配'
    target = 'packages/mobile-core/src/' + coreFiles.get(key)
  } else if (id.startsWith('@/')) {
    const path = posix.normalize(id.slice(2))
    if (shared && !path.startsWith('uni_modules/')) return '公共代码引用子仓源码'
    if (!src) return
    target = posix.join(src, path)
  } else if (id.startsWith('.')) {
    target = posix.join(posix.dirname(file), id)
  } else return

  if (shared && target.startsWith('modules/')) return '公共代码引用子仓源码'
  if (src && !shared && (target.startsWith(src + '_mobile-core/') ||
      (target.startsWith('packages/mobile-core/src/') && !id.startsWith('@mobile-core/')))) {
    return '公共模块请通过 @mobile-core 引用，避免依赖生成目录或仓库物理路径'
  }
  const app = target.match(/^modules\/supabase-mobile-[^/]+\//)?.[0]
  if (app && !file.startsWith(app)) return '禁止直接引用其他子仓的源码'
  const owner = target.match(/^(.+?\/src\/(?:pages|components)\/.+?)\/modules\//)?.[1]
  if (owner && !file.startsWith(owner + '/')) return '跨目录引用私有组件，请提升到本仓 components'
  if (!src || !sourceFiles || !target.startsWith(src)) return
  const path = target.slice(src.length)
  if (excluded.has(path.split('/')[0])) return
  if (!resolveSource(sourceFiles, path)) return '本地模块不存在或引用大小写不匹配'
}

// Only locations and rule names leave this function. A finding may contain a real credential.
export function inspectMobileSource(file, text, stalePage, coreFiles, sourceFiles, appPageClasses) {
  const findings = []
  const projectFile = file.replaceAll('\\', '/')
  const checkAppClass = appPageClasses && projectFile.startsWith('packages/mobile-core/src/')
  const report = (line, rule) => findings.push({ file, line, rule })
  const layout = inspectMobileLayout(projectFile)
  if (layout) report(1, layout)
  const vue = /\.u?vue$/i.test(file)
  const typed = /\.(?:[cm]?[jt]sx?|u?vue|uts|ets)$/i.test(file)
  // Public project identifiers belong in deployment configuration. Credentials never do.
  const config = /\.json5?$/i.test(file)
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (/[\u0000\uFFFD]/.test(line)) report(index + 1, '源码包含空字符或解码替换字符，请检查 UTF-8 编码')
    if (checkAppClass && [...line.matchAll(/[.'"]([a-z][a-z0-9-]*-page)\b/g)].some(([, name]) => appPageClasses.has(name))) {
      report(index + 1, '公共层不能按子仓页面类名分支，请使用布局属性或由应用启用样式')
    }
    if (credential.test(line)) report(index + 1, '客户端内置密钥')
    if (line.match(/\bVITE_\w+/gi)?.some(isPrivateMobileEnv)) report(index + 1, '客户端读取服务端凭据')
    if (typed && /\/\/\s*@ts-(?:ignore|nocheck)\b/.test(line)) report(index + 1, '跳过类型检查')
    if (!typed && !config && deployment.test(line)) report(index + 1, '写死部署地址')
  }
  if (!typed) return findings
  // Source entries called index.vue lose the component name in Vue devtools
  // and on WeChat. Pro's staged entries already use ComponentName.vue.
  const entry = /^modules\/supabase-mobile-(?!note\/)[^/]+\/src\/components\/.+\/([A-Z][A-Za-z0-9]*)\/index\.u?vue$/.exec(projectFile)
  let declaredName
  function checkScript(source, offset) {
    const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind)
    function visit(node) {
      function issue(rule) {
        report(tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + offset, rule)
      }
      if (node.kind === ts.SyntaxKind.AnyKeyword) issue('显式 any')
      if (ts.isDebuggerStatement(node)) issue('遗留 debugger')
      if (entry && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'defineOptions') {
        const options = node.arguments[0]
        if (options && ts.isObjectLiteralExpression(options)) {
          const name = options.properties.find(property =>
            ts.isPropertyAssignment(property) && property.name.text === 'name')
          if (name && ts.isStringLiteralLike(name.initializer)) declaredName = name.initializer.text
        }
      }
      if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateTail(node) || ts.isTemplateMiddle(node)) {
        if (deployment.test(node.text)) issue('写死部署地址')
        if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) && stalePage?.(node.text)) issue('页面跳转与注册路径拼写不一致')
      }
      if (ts.isStringLiteralLike(node) && isModuleReference(node)) {
        const finding = importIssue(projectFile, node.text, coreFiles, sourceFiles)
        if (finding) issue(finding)
      }
      if (ts.isCallExpression(node) && /^console\.(log|debug)$/.test(node.expression.getText(tree))) issue('遗留调试日志')
      if (ts.isConditionalExpression(node) && (vue || ts.isReturnStatement(node.parent) ||
          ts.isArrowFunction(node.parent) || ts.isBinaryExpression(node.parent)) &&
          /\binstanceof\s+Error\b/.test(node.condition.getText(tree)) && /\.message\b/.test(node.whenTrue.getText(tree))) {
        issue('透出未分类异常')
      }
      ts.forEachChild(node, visit)
    }
    visit(tree)
  }
  if (vue) {
    const { descriptor } = parse(text, { filename: file, sourceMap: false })
    if (descriptor.template) {
      for (const [index, line] of descriptor.template.content.split(/\r?\n/).entries()) {
        if (deployment.test(line)) report(descriptor.template.loc.start.line + index, '写死部署地址')
        if (stalePage && [...line.matchAll(/['"](#?\/pages\/[^'"\s]+)['"]/g)].some(match => stalePage(match[1]))) {
          report(descriptor.template.loc.start.line + index, '页面跳转与注册路径拼写不一致')
        }
      }
    }
    for (const block of [descriptor.script, descriptor.scriptSetup]) {
      if (block) checkScript(block.content, block.loc.start.line)
    }
  } else checkScript(text, 1)
  if (entry && declaredName !== entry[1]) report(1, '组件通过 defineOptions 声明与目录一致的名称 ' + entry[1])
  return findings
}

function* sources(directory) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, item.name)
    if (item.isDirectory() && !excluded.has(item.name)) yield* sources(path)
    if (item.isFile()) yield path
  }
}

export function auditMobileSources() {
  const apps = [...getApplications().values()].filter(app => app.alias !== 'note' && (app.registered || app.present))
  const appPageClasses = new Set(apps.map(app => app.alias + '-page'))
  const roots = ['packages/mobile-core/src', 'packages/mobile-core/native', 'packages/mobile-core/uni_modules',
    'scripts/fixtures', 'examples/pages', 'templates/starter/src']
  const coreFiles = mobileCoreFiles() // Public module names must also be unique on case-insensitive filesystems.
  for (const app of apps) {
    if (!app.present) throw Error(app.name + ' 尚未初始化，无法完成全量审核')
    roots.push(join(app.cwd, 'src'))
    for (const dir of ['android/app/src/main/java', 'harmony/entry/src/main/ets']) {
      if (existsSync(join(app.cwd, dir))) roots.push(join(app.cwd, dir))
    }
  }
  let files = 0
  const findings = []
  for (const dir of roots) {
    const base = resolve(root, dir)
    const paths = [...sources(base)]
    const names = new Set(paths.map(path => relative(base, path).replaceAll('\\', '/')))
    const pages = existsSync(join(base, 'pages.json')) ? readMobilePages(base) : undefined
    const stalePage = pages && pageLinkChecker(pages)
    const localFiles = pages || dir === 'packages/mobile-core/src' ? names : undefined
    for (const path of paths) {
      // Asset imports need exact disk names too, without decoding binary files as text.
      if (!code.test(path)) continue
      const file = relative(root, path)
      findings.push(...inspectMobileSource(file, readFileSync(path, 'utf8'), stalePage, coreFiles, localFiles, appPageClasses))
      files++
    }
    if (localFiles) {
      for (const issue of inspectPageFiles(pages ?? [], names)) {
        findings.push({ file: relative(root, join(base, issue.path)), line: 1, rule: issue.rule })
      }
    }
  }
  return { apps: apps.length, files, findings }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const { apps, files, findings } = auditMobileSources()
  for (const { file, line, rule } of findings) console.error(file + ':' + line, rule)
  console.log('共享库、启动模板及 %d 个应用，共 %d 个源文件，%d 项问题', apps, files, findings.length)
  if (findings.length) process.exitCode = 1
}
