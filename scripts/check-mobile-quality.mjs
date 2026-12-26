import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse } from '@vue/compiler-sfc'
import ts from 'typescript'
import { getApplications } from './modules.mjs'
import { isPrivateMobileEnv } from './mobile-runtime.mjs'

const root = resolve(import.meta.dirname, '..')
const excluded = new Set(['vendor', '_mobile-core', 'node_modules', 'uni_modules', 'unpackage'])
const code = /\.(?:[cm]?[jt]sx?|u?vue|uts|ets|java|kt|swift|json5?)$/i
const deployment = /https?:\/\/(?:[\w.-]+\.supabase\.(?:co|net|in)|[\w.-]+\.github\.io|localhost|\d{1,3}(?:\.\d{1,3}){3})\b|^:\d{4,5}(?:\/|$)/i
const credential = /\bsb_(?:secret|publishable)_[\w-]{12,}|\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/

// Only locations and rule names leave this function. A finding may contain a real credential.
export function inspectMobileSource(file, text) {
  const findings = []
  const report = (line, rule) => findings.push({ file, line, rule })
  const vue = /\.u?vue$/i.test(file)
  const typed = /\.(?:[cm]?[jt]sx?|u?vue|uts|ets)$/i.test(file)
  // Public project identifiers belong in deployment configuration. Credentials never do.
  const config = /\.json5?$/i.test(file)
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    if (credential.test(line)) report(index + 1, '客户端内置密钥')
    if (line.match(/\bVITE_\w+/gi)?.some(isPrivateMobileEnv)) report(index + 1, '客户端读取服务端凭据')
    if (typed && /\/\/\s*@ts-(?:ignore|nocheck)\b/.test(line)) report(index + 1, '跳过类型检查')
    if (!typed && !config && deployment.test(line)) report(index + 1, '写死部署地址')
  }
  if (!typed) return findings
  function checkScript(source, offset) {
    const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind)
    function visit(node) {
      function issue(rule) {
        report(tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + offset, rule)
      }
      if (node.kind === ts.SyntaxKind.AnyKeyword) issue('显式 any')
      if (ts.isDebuggerStatement(node)) issue('遗留 debugger')
      if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateTail(node) || ts.isTemplateMiddle(node)) {
        if (deployment.test(node.text)) issue('写死部署地址')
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
      }
    }
    for (const block of [descriptor.script, descriptor.scriptSetup]) {
      if (block) checkScript(block.content, block.loc.start.line)
    }
  } else checkScript(text, 1)
  return findings
}

function* sources(directory) {
  for (const item of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, item.name)
    if (item.isDirectory() && !excluded.has(item.name)) yield* sources(path)
    if (item.isFile() && code.test(item.name)) yield path
  }
}

export function auditMobileSources() {
  const apps = [...getApplications().values()].filter(app => app.registered || app.present)
  const roots = ['packages/mobile-core/src', 'packages/mobile-core/uni_modules', 'templates/starter/src']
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
    for (const path of sources(resolve(root, dir))) {
      findings.push(...inspectMobileSource(relative(root, path), readFileSync(path, 'utf8')))
      files++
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
