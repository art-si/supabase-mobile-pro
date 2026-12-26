import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { readCompilerMode, readNativeCssDiagnostics, verifyCompilerDiagnostics } from './mobile-x.mjs'

function check(name, log) {
  if (!/uni-app x/.test(log) || !/Build complete|编译完成/.test(log))
    throw Error('Expected a completed uni-app x build in ' + name)
  const engine = readCompilerMode(log, 'app-android')
  if (engine.mode !== 'Vapor' || !/app-(android|harmony)|script runtime: (?:arkts|kotlin)/i.test(log))
    throw Error('Expected a native Vapor log in ' + name)
  verifyCompilerDiagnostics(log)
  const issues = readNativeCssDiagnostics(log)
  for (const { location, message } of issues) console.error(location, message)
  console.log(name, engine.version, 'native CSS diagnostics', issues.length)
  if (issues.length) process.exitCode = 1
}

const renderArgs = process.argv.slice(2).filter(arg => ['--sequential', '--android-first'].includes(arg))
const logs = process.argv.slice(2).filter(arg => !renderArgs.includes(arg))
if (logs.length) {
  for (const path of logs) check(path, readFileSync(path, 'utf8'))
} else {
  let reference
  function verifyPreview(script, ...args) {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, script), ...args], { stdio: 'inherit' })
    if (result.error) throw result.error
    if (result.status !== 0) process.exitCode = 1
  }
  // Always use fresh projects. A stale green last-build.json is not evidence
  // for pending changes to shared styles.
  for (const platform of ['h5', 'mp-weixin', 'web', 'app-android', 'app-harmony']) {
    const build = spawnSync(process.execPath, [join(import.meta.dirname, 'preview-mobile-controls.mjs'), platform],
      { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
    if (build.error) throw build.error
    if (build.status !== 0) {
      console.error(build.stdout, build.stderr)
      console.error('Preview build failed for ' + platform)
      process.exitCode = 1
      continue
    }
    const lastLine = build.stdout.trim().split(/\r?\n/).at(-1)
    const report = lastLine.startsWith('Preview output: ')
      ? { platform, directory: lastLine.slice('Preview output: '.length) }
      : JSON.parse(lastLine)
    if (report.platform !== platform) throw Error('Unexpected build target')
    console.log(platform, report.directory)
    if (platform.startsWith('app-')) check(report.log, readFileSync(report.log, 'utf8'))
    else if (platform === 'mp-weixin') {
      if (process.env.WEIXIN_WXSS_COMPILER) verifyPreview('check-weixin-wxss.mjs', report.directory)
      else console.warn('WXSS validation skipped. Set WEIXIN_WXSS_COMPILER to the local wcsc executable.')
    } else {
      const output = join(report.directory, '..', 'evidence')
      verifyPreview('check-mobile-controls.mjs', report.directory, output, ...(reference ? [reference] : []))
      if (platform === 'h5') reference = join(output, 'geometry.json')
    }
  }
  // A clean compiler log cannot establish that a Vapor page painted.
  verifyPreview('check-native-render.mjs', ...renderArgs)
}
