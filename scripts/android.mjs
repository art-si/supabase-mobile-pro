import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { getApplications } from './modules.mjs'
import { runMobileX } from './mobile-x.mjs'
import { stageAndroid, verifyApk } from './android/vapor.mjs'

const root = resolve(import.meta.dirname, '..')
const windows = process.platform === 'win32'

function assemble(host) {
  const gradle = process.env.GRADLE_HOME
    ? resolve(process.env.GRADLE_HOME, 'bin', windows ? 'gradle.bat' : 'gradle')
    : join(host, windows ? 'gradlew.bat' : 'gradlew')
  if (!existsSync(gradle)) throw Error('请配置与 Vapor SDK 匹配的 GRADLE_HOME。')
  const task = ':app:assembleDebug'
  const offline = process.env.MOBILE_PRO_GRADLE_OFFLINE === '1' ? ['--offline'] : []
  const command = windows ? process.env.ComSpec || 'cmd.exe' : gradle
  const args = windows ? ['/d', '/s', '/c', '""%MOBILE_PRO_GRADLE%" ' + [task, ...offline].join(' ') + '"']
    : [task, ...offline]
  const env = { ...process.env, MOBILE_PRO_GRADLE: gradle }
  delete env.AMAP_ANDROID_API_KEY
  delete env.AMAP_HARMONY_API_KEY
  const result = spawnSync(command, args, { cwd: host, env, stdio: 'inherit', windowsVerbatimArguments: windows })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('Android Vapor 调试包构建失败。')
}

export async function android([operation, alias, ...rest]) {
  if (!['sync', 'build'].includes(operation) || rest.length || alias === 'note') {
    throw Error('请运行 pnpm android:sync <应用> 或 pnpm build:android <应用>。Note 保留独立流程。')
  }
  const sdk = process.env.UNI_APP_X_ANDROID_SDK
  if (!sdk || !existsSync(join(sdk, 'xvnativeproject/uni-appxvaporsimpledemo/build.gradle'))) {
    throw Error('请将 UNI_APP_X_ANDROID_SDK 指向匹配 HBuilderX 的 Android uni-app x Vapor 离线 SDK 根目录。')
  }
  const applications = getApplications()
  for (const name of alias ? [alias] : ['driver', 'shipper']) {
    const app = applications.get(name)
    if (!app?.present || !existsSync(join(app.cwd, 'mobile-x.json'))) throw Error('未找到原生应用 ' + name)
    const parent = join(root, 'artifacts/android', name)
    mkdirSync(parent, { recursive: true })
    const output = mkdtempSync(join(parent, 'vapor-'))
    const host = join(output, 'host')
    // Consume this invocation's verified export. A concurrent build may change the last-build pointer.
    const report = await runMobileX(app.cwd, ['build', 'app-android'])
    const metadata = stageAndroid(app.cwd, report, host, resolve(sdk))
    console.log('[' + name + '] Android Studio · Vapor ' + host)
    if (operation === 'sync') continue
    assemble(host)
    const source = join(host, 'app/build/outputs/apk/debug/app-debug.apk')
    const verified = verifyApk(source, metadata)
    const apk = join(output, name + '-' + metadata.code + '-debug.apk')
    copyFileSync(source, apk)
    writeFileSync(join(output, 'verified.json'), JSON.stringify({ ...metadata, ...verified, apk,
      compiler: report.compiler, views: report.views, directory: report.directory, deviceVerified: false }, null, 2))
    console.log('[' + name + '] Vapor APK ' + apk)
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  android(process.argv.slice(2)).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
