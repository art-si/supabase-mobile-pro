import assert from 'node:assert/strict'
import { textFonts } from './mobile-text.mjs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const temp = mkdtempSync(join(tmpdir(), 'mobile-pro-packed-'))
const packOnly = process.argv.includes('--pack-only')
const env = { ...process.env }
delete env.MOBILE_PRO_ROOT

function run(command, args, cwd = temp, capture = false) {
  return execFileSync(command, args, {
    cwd, env, stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8',
    shell: process.platform === 'win32' && ['npm', 'pnpm'].includes(command)
  })
}

try {
  // npm invokes no package lifecycle hooks. Test the shipped file list, not a linked source tree.
  const [packed] = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination',
    process.platform === 'win32' ? `"${temp}"` : temp], root, true))
  assert.ok(!packed.files.some(file => file.path.startsWith('scripts/fixtures/')), '控件对照数据不能进入 Pro 安装包')
  const archive = packed.filename
  const unpack = join(temp, 'unpacked')
  mkdirSync(unpack)
  run('tar', ['-xf', join(temp, archive), '-C', unpack])
  const pkg = join(unpack, 'package')
  const expected = [
    '.agents/skills/mobile-platform/SKILL.md', '.agents/skills/mobile-platform/sources.json',
    '.agents/skills/uni-app-x-compatibility/SKILL.md', '.agents/skills/uni-app-x-compatibility/agents/openai.yaml',
    '.agents/skills/uni-app-x-compatibility/references/targets.md', '.agents/skills/uni-app-x-compatibility/references/sources.json',
    '.agents/skills/uni-app-x-compatibility/scripts/compare-controls.mjs',
    'scripts/mobile-weixin-view.mjs', 'scripts/mobile-weixin-packages.mjs', 'scripts/mobile-weixin-audit.mjs',
    'scripts/mobile-page-back.mjs', 'scripts/workspace-local-preview.mjs',
    'scripts/mobile-core-source.mjs', 'scripts/mobile-core-sync.mjs', 'scripts/mobile-pages.mjs', 'docs/mobile-source-layout.md',
    'scripts/workspace-clients.mjs',
    'packages/mobile-core/src/static/auth-icons/github-fill.png',
    'packages/mobile-core/src/static/app-icons/forest/apps-2-line.png',
    'packages/mobile-core/src/static/RemixIcon-LICENSE.txt',
    'packages/mobile-core/src/assets/icons/auth/auth-icons.json',
    'packages/mobile-core/src/composables/navigation/back/root-back.ts', 'packages/mobile-core/src/composables/navigation/back/app-back.ts',
    'packages/mobile-core/src/composables/layout/native-motion.ts', 'packages/mobile-core/src/utils/platform/native/interaction/native-scroll-position.ts',
    'packages/mobile-core/src/composables/navigation/web-tab-transition.ts', 'packages/mobile-core/src/styles/layout/tab-transition.scss',
    'packages/mobile-core/src/utils/platform/harmony-visual-bridge.ts', 'packages/mobile-core/src/utils/platform/harmony-services.ts',
    'packages/mobile-core/native/harmony-dock/DockNative.ets', 'packages/mobile-core/native/harmony-dock/cpp/DockModule.cpp',
    'packages/mobile-core/uni_modules/mobile-pro-harmony/utssdk/app-harmony/HarmonyDock.ets',
    'packages/mobile-core/uni_modules/mobile-pro-glass/utssdk/app-android/GlassEffect.java',
    '.agents/skills/mobile-keyboard/SKILL.md', '.agents/skills/mobile-keyboard/agents/openai.yaml',
    '.agents/skills/mobile-liquid-glass/SKILL.md', '.agents/skills/mobile-liquid-glass/agents/openai.yaml',
    '.agents/skills/mobile-liquid-glass/references/materials.md', '.agents/skills/mobile-liquid-glass/references/motion.md',
    '.agents/skills/mobile-liquid-glass/references/review.md', '.agents/skills/mobile-liquid-glass/references/sources.md',
    '.agents/skills/mobile-liquid-glass/assets/lab.html', '.agents/skills/mobile-liquid-glass/assets/lab.css',
    '.agents/skills/mobile-liquid-glass/assets/lab.js', '.agents/skills/mobile-platform/references/liquid-glass.md',
    '.agents/skills/apple-design/references/hig/typography.md',
    '.agents/skills/impeccable/SKILL.md', '.agents/skills/impeccable/reference/operate.md', '.agents/skills/impeccable/LICENSE',
    '.agents/skills/mobile-native/SKILL.md', '.agents/skills/mobile-native/UPSTREAM.md', '.agents/skills/mobile-native/OUTDOOR.md',
    '.agents/skills/break-ui/SKILL.md', '.agents/skills/break-ui/CATALOG.md',
    '.agents/skills/uniapp/SKILL.md', '.agents/skills/uniapp/references/pages-layout.md', 'skills-lock.json',
    '.agents/references/apple-mobile-visual.md', 'docs/mobile-consumer.md',
    'scripts/mobile-runtime.mjs', 'scripts/mobile-dev-port.mjs', 'scripts/mobile-scaffold.mjs', 'scripts/mobile-x.mjs', 'scripts/mobile-x-project.mjs',
    'scripts/mobile-x-wot.mjs', 'templates/starter/mobile-x.json', 'templates/starter/src/pages/home/index.vue',
    'packages/mobile-core/src/utils/data/latest-request.ts', 'packages/mobile-core/assets/fonts/NotoSansSC-OFL.txt',
    'scripts/mobile-text.mjs', 'packages/mobile-core/assets/fonts/mobile-pro-icons.ttf',
    'packages/mobile-core/uni_modules/mobile-pro-links/utssdk/app-android/AndroidPkce.java'
  ]
  for (const file of expected) assert.ok(existsSync(join(pkg, file)), `缺少包内文件：${file}`)
  for (const name of [...textFonts('harmony'), ...textFonts('tms-sc')])
    assert.ok(existsSync(join(pkg, 'packages/mobile-core/assets/fonts', name)), '缺少原生文字字体 ' + name)
  const skillLock = JSON.parse(readFileSync(join(pkg, 'skills-lock.json'), 'utf8'))
  assert.equal(skillLock.entryHashNormalization, 'LF')
  for (const [name, entry] of Object.entries(skillLock.skills)) {
    const source = readFileSync(join(pkg, '.agents/skills', name, 'SKILL.md'), 'utf8').replaceAll('\r\n', '\n')
    assert.equal(createHash('sha256').update(source).digest('hex'), entry.entrySha256, `技能内容与锁定摘要不符：${name}`)
  }
  const cli = join(pkg, 'scripts/mobile-cli.mjs')
  const app = join(temp, 'standalone-app')
  run(process.execPath, [cli, 'init', app, '--pro', `file:../${archive}`])
  const recipe = JSON.parse(readFileSync(join(app, 'mobile-x.json'), 'utf8'))
  const scripts = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).scripts
  assert.equal(recipe.manifest['uni-app-x'].vapor, true)
  assert.match(recipe.androidDebug.bundle, /^dev\.mobileworkspace\.app_[a-z0-9_]+\.debug$/)
  assert.equal(scripts.postinstall, 'mobile-pro design --link')
  assert.equal(scripts['check:scaffold'], 'mobile-pro check-scaffold')
  run(process.execPath, [cli, 'check-scaffold'], app)
  assert.equal(scripts['build:h5'], 'mobile-pro uni build -p h5 --outDir docs')
  for (const target of ['android', 'harmony']) {
    assert.ok(recipe.platforms.includes('app-' + target))
    assert.equal(scripts['build:native:' + target], 'mobile-pro x build app-' + target)
    assert.equal(scripts['build:' + target], scripts['build:native:' + target])
  }
  for (const target of recipe.platforms) assert.equal(scripts['build:x:' + target], 'mobile-pro x build ' + target)
  const design = run(process.execPath, [cli, 'design'], app, true)
  assert.equal(design.split(/\r?\n/)[0], join(pkg, '.agents/skills/mobile-platform/SKILL.md'))
  run(process.execPath, [cli, 'design', '--link'], app)
  assert.equal(readFileSync(join(app, '.agents/skills/break-ui/CATALOG.md'), 'utf8'),
    readFileSync(join(pkg, '.agents/skills/break-ui/CATALOG.md'), 'utf8'))
  // Read and run inside the unpacked artifact, not the repository.
  const { prepareMobileCore: preparePacked } = await import(pathToFileURL(join(pkg, 'scripts/mobile-runtime.mjs')).href)
  const core = preparePacked(app)
  assert.ok(existsSync(join(core, 'assets/boot/h5-boot.html')))
  assert.ok(existsSync(join(core, 'components/MobileAction.vue')))
  assert.ok(!existsSync(join(core, 'android')))
  assert.ok(!existsSync(join(core, '.agents')))
  if (!packOnly) {
    run('pnpm', ['install', '--no-frozen-lockfile'], app)
    run('pnpm', ['install', '--frozen-lockfile'], app)
    run('pnpm', ['exec', 'mobile-pro', 'design'], app)
    for (const script of ['typecheck', 'build:h5', 'build:mp-weixin']) run('pnpm', ['run', script], app)
    for (const artifact of ['docs/index.html', 'docs/.nojekyll', 'dist/build/mp-weixin/app.json']) {
      assert.ok(existsSync(join(app, artifact)), artifact)
    }
    assert.match(readFileSync(join(app, 'dist/build/mp-weixin/app.json'), 'utf8'), /pages\/home\/index/)
  }
  console.log(packOnly ? 'Pro pack, CLI, starter and generated runtime passed.' : 'Standalone Pro package built for H5 and WeChat.')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
