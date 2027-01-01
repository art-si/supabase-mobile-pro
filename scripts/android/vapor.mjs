import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { verifyOutput } from '../mobile-x.mjs'
import { nativeTextProfile } from '../mobile-text.mjs'
import { proFontDigests, verifyBundledFonts } from '../check-native-fonts.mjs'
import { nativeMapProvider } from '../mobile-x-native-map.mjs'
import { stageAmap } from './amap.mjs'
import { activity, androidIdentity, androidManifest } from './manifest.mjs'

const read = file => readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
const json = file => JSON.parse(read(file))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
function write(file, data) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data, { flag: 'wx' })
}

const plugins = new Set(['mobile-pro-credentials', 'mobile-pro-links', 'mobile-pro-location', 'mobile-pro-glass', 'uni-map-amap'])
const modules = ('canvas-component canvas-dom2 fileSystemManager privacy keyboard base64ToArrayBuffer arrayBufferToBase64 websocket ' +
  'loading network clipboard form convert2AbsFullPath media chooseMedia previewImage openDocument getNetworkType ' +
  'modal actionSheet showLoading requestSystemPermission').split(' ')

// Only the modules referenced by the compiled service belong in addition to
// the simple host. AndroidX coordinates come from the 5.38 SDK's full app.
export function androidCapabilities(service, identity, names, links = '') {
  if (identity.authScheme) {
    const binding = links.match(/registerUTSMethod\(\s*"mobile-pro-links"[\s\S]*/)?.[0] ?? ''
    const hasLogin = text => /\bcreateAndroidPKCE\b/.test(text) && /\bopenDeviceLink\b/.test(text)
    if (!names.includes('mobile-pro-links') || !hasLogin(service) || !hasLogin(binding))
      throw Error('Android 登录回调缺少 mobile-pro-links、AndroidPkce.java 或原生授权方法，请重新导出。')
  }
  if (!identity.location && /\buni\.getLocation\s*\(/.test(service))
    throw Error('Android 已导出定位调用，请先核对本应用 androidDebug.location 配置。')
  const components = []
  const dependencies = []
  if (/\buni\.vibrate(?:Long|Short)\s*\(/.test(service)) components.push('vibrate')
  if (/\buni\.makePhoneCall\s*\(/.test(service)) components.push('makePhoneCall')
  if (/\buni\.openLocation\s*\(/.test(service)) components.push('openLocation')
  if (/\buni\.createWeb[Vv]iewContext\s*\(|\bresolveComponent\(\s*['"]web-view['"]/.test(service)) {
    components.push('web-view')
    dependencies.push('androidx.webkit:webkit:1.6.0')
  }
  if (/\buni\.createVideoContext\s*\(|\bresolveComponent\(\s*['"]video['"]/.test(service)) {
    components.push('video')
    dependencies.push('androidx.media3:media3-exoplayer:1.8.0', 'androidx.media3:media3-exoplayer-hls:1.8.0')
  }
  return { components, dependencies }
}

function appGradle(template, identity, names, amap, sdk, capabilities) {
  const { bundle, code, version, location } = identity
  const dependencies = names.map(name => "implementation project(':" + name + "')")
  for (const artifact of capabilities.dependencies) dependencies.push("implementation '" + artifact + "'")
  const extra = [...modules, ...capabilities.components, ...(location ? ['location', 'location-system', 'getProvider'] : [])]
    .map(name => 'uni-' + name + '-release.aar').filter(file => !template.includes("'" + file + "'"))
  const filters = amap ? "'arm64-v8a'" : "'arm64-v8a', 'x86_64'"
  let text = template.replaceAll('com.example.uni_appxvaporsimpledemo', bundle)
    .replace("implementation project(':uni-broadcast-demo')", dependencies.join('\n    '))
    .replace('android {', 'android {\n    buildFeatures { buildConfig true }')
    .replace('minSdk 23', 'minSdk 24\n        ndk { abiFilters ' + filters + ' }')
    .replace(/\bversionCode\s+1\b/, 'versionCode ' + code).replace('versionName "1.0"', 'versionName "' + version + '"')
    .replace("'app-common-release.aar',", "'app-common-release.aar',\n" + extra.map(file => "                    '" + file + "',").join('\n'))
  if (!text.includes('applicationId "' + bundle + '"') || !text.includes('abiFilters ' + filters) ||
      !text.includes('versionCode ' + code) || !text.includes('versionName "' + version + '"') ||
      !text.includes('io.dcloud.uts.auto-register') || /signingConfig|uni-broadcast-demo/.test(text) ||
      dependencies.some(dep => !text.includes(dep)) || extra.some(file => !text.includes(file)))
    throw Error('Unsupported Android Vapor SDK project template')
  for (const [, file] of text.matchAll(/['"]([\w.-]+\.aar)['"]/g))
    if (!existsSync(join(sdk, 'SDK/libs', file))) throw Error('Missing Android SDK component ' + file)
  if (location) text += '\nandroid.defaultConfig {\n' +
    "    def providers = [[name:'system', service:'location', 'class':'uts.sdk.modules.DCloudUniLocationSystem.UniLocationSystemProviderImpl']]\n" +
    "    buildConfigField 'String', 'UTSRegisterProviders', groovy.json.JsonOutput.toJson(groovy.json.JsonOutput.toJson(providers))\n}\n"
  return text + (amap?.app ?? '')
}

export function stageAndroid(app, report, host, sdk) {
  const { project, directory: compiled, nativePlugins: names } = report
  if (report.platform !== 'app-android' || report.compiler?.mode !== 'Vapor' || !names?.includes('mobile-pro-glass') ||
      names.some(name => !plugins.has(name)) || names.length !== new Set(names).size ||
      resolve(compiled) !== resolve(project, 'unpackage/dist/build/app-android') ||
      resolve(dirname(project)) !== resolve(app, 'dist/uni-app-x'))
    throw Error('Expected a local Android Vapor build with the native glass plugin')
  const config = json(join(app, 'mobile-x.json'))
  const textProfile = nativeTextProfile(config, 'android')
  const views = verifyOutput('app-android', compiled, names, textProfile)
  if (views.bundles !== report.views.bundles) throw Error('Vapor output changed since compilation')
  const fonts = textProfile ? proFontDigests(textProfile) : undefined
  for (const [name, digest] of Object.entries(fonts ?? {})) {
    if (sha(readFileSync(join(compiled, 'static/fonts', name))) !== digest)
      throw Error('Android export contains a stale font: ' + name)
  }
  if ((nativeMapProvider(config, 'app-android') === 'amap') !== names.includes('uni-map-amap'))
    throw Error('Android map configuration does not match this export. Rebuild with the current native plugin.')
  const manifest = json(join(compiled, 'manifest.json'))
  const identity = androidIdentity(config.androidDebug, manifest)
  const links = join(compiled, 'uni_modules/mobile-pro-links/utssdk/app-android/src')
  const capabilities = androidCapabilities(read(join(compiled, 'app-service.js')), identity, names,
    identity.authScheme && names.includes('mobile-pro-links') && existsSync(join(links, 'AndroidPkce.java'))
      ? read(join(links, 'index.kt')) : '')
  const source = json(join(project, 'manifest.json'))
  if ((source.appid || '') !== (manifest.id || '') || source.name !== identity.name ||
      Number(source.versionCode) !== identity.code || source.versionName !== identity.version)
    throw Error('Android application identity differs from the generated project')
  if (existsSync(host)) throw Error('Choose a new Android host directory')
  const program = join(sdk, 'xvnativeproject')
  const sdkPath = resolve(sdk).replaceAll('\\', '/')
  if (/['"$\r\n]/.test(sdkPath)) throw Error('Unsupported Android SDK path')
  const template = file => read(join(program, file)).replaceAll('../plugins/', sdkPath + '/plugins/')
    .replaceAll('../../SDK/libs', sdkPath + '/SDK/libs')
  const main = join(host, 'app/src/main')
  const www = join(main, 'assets/apps', identity.appId, 'www')
  cpSync(compiled, www, { recursive: true, filter(file) {
    const item = relative(compiled, file).replaceAll('\\', '/')
    if (item === 'uni_modules' || item === 'manifest.json') return false
    if (/(^|\/)\.env|[.](jks|p12|pem|key|keystore|pfx|apk|aab|p7b)$/i.test(item)) throw Error('Unexpected private file in export')
    return true
  } })
  write(join(www, 'manifest.json'), JSON.stringify({ ...manifest, id: identity.appId }))

  for (const file of ['gradle', 'gradlew', 'gradlew.bat', 'gradle.properties'])
    cpSync(join(program, file), join(host, file), { recursive: true })
  write(join(host, 'build.gradle'), template('build.gradle'))
  const settings = template('settings.gradle').split(/^rootProject\.name/m)[0]
  write(join(host, 'settings.gradle'), settings + "rootProject.name = 'MobileVapor'\n" +
    ['app', ...names].map(name => "include ':" + name + "'").join('\n') + '\n')

  let amap
  for (const name of names) {
    const plugin = join(host, name)
    const utssdk = join(compiled, 'uni_modules', name, 'utssdk/app-android')
    const namespace = 'uts.sdk.modules.' + name.replace(/-(\w)/g, (_, c) => c.toUpperCase())
    const uts = json(join(utssdk, 'config.json'))
    const index = read(join(utssdk, 'src/index.kt'))
    if (uts.utsMethodRegister !== namespace + '.UniUTSMethodRegister' || !index.includes('package ' + namespace) ||
        !index.includes('class UniUTSMethodRegister') || !index.includes('registerUTSMethod('))
      throw Error('Incomplete UTS binding ' + name)
    cpSync(join(utssdk, 'src'), join(plugin, 'src/main/java'), { recursive: true })
    write(join(plugin, 'src/main/AndroidManifest.xml'), '<manifest xmlns:android="http://schemas.android.com/apk/res/android"/>')
    let library = template('uni-broadcast-demo/build.gradle').replace(/namespace '[\w.]+'/g, "namespace '" + namespace + "'")
    if (!library.includes("namespace '" + namespace + "'") || !library.includes('io.dcloud.uts.auto-register'))
      throw Error('Unsupported UTS library template')
    if (name === 'uni-map-amap') {
      if (uts.components?.[0]?.delegateClass !== namespace + '.UniAmapElementRegister' ||
          !index.includes('registerElement("amap"') || !index.includes('@UTSAutoRegister') || /uniMapTencent/.test(index))
        throw Error('Missing or inconsistent AMap element registration')
      amap = stageAmap(host, project, plugin)
      library += amap.library
    }
    write(join(plugin, 'build.gradle'), library)
  }
  if (identity.icon) cpSync(join(app, identity.icon), join(main, 'res/drawable-nodpi/app_mark.png'))
  const label = identity.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll("'", "\\'")
  write(join(main, 'res/values/strings.xml'), '<resources><string name="app_name">' + label + '</string></resources>')
  write(join(main, 'AndroidManifest.xml'), androidManifest(identity, amap?.metadata))
  write(join(host, 'app/build.gradle'), appGradle(template('uni-appxvaporsimpledemo/build.gradle'), identity, names, amap, sdk, capabilities))
  const bytes = readdirSync(join(www, 'bytes'), { recursive: true }).filter(file => file.endsWith('.bytes')).length
  return { ...identity, plugins: names, bytes, fonts, renderer: 'Vapor', service: sha(readFileSync(join(www, 'app-service.js'))) }
}

export function androidSigningCertificate(output) {
  // Build Tools 37 labels the signer by signature scheme instead of number.
  const digests = output.split(/\r?\n/).filter(line => line.includes('certificate SHA-256 digest:'))
  const cert = digests[0]?.match(/^(?:Signer #1|V\d+(?:\.\d+)? Signer:) certificate SHA-256 digest:\s*([a-f\d]{64})\s*$/i)
  if (!/^Number of signers: 1$/m.test(output) || digests.length !== 1 || !cert)
    throw Error('Expected one verified APK signing certificate')
  return cert[1]
}

function checkAndroidPackage(file, metadata) {
  const home = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT
  if (!home || !process.env.JAVA_HOME) throw Error('请设置 ANDROID_HOME 和 JAVA_HOME。')
  const dir = join(home, 'build-tools')
  const exe = process.platform === 'win32' ? '.exe' : ''
  const version = readdirSync(dir).filter(name => /^\d+\.\d+\.\d+$/.test(name))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))
    .find(name => existsSync(join(dir, name, 'aapt' + exe)) && existsSync(join(dir, name, 'lib/apksigner.jar')))
  if (!version) throw Error('Android Build Tools requires aapt and apksigner')
  const tools = join(dir, version)
  const invoke = (program, args) => {
    const result = spawnSync(program, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 })
    if (result.status !== 0) throw Error('Android APK verification failed')
    return result.stdout
  }
  const badging = invoke(join(tools, 'aapt' + exe), ['dump', 'badging', file])
  const identity = "package: name='" + metadata.bundle + "' versionCode='" + metadata.code + "' versionName='" + metadata.version + "'"
  if (!badging.includes(identity) || !badging.includes("launchable-activity: name='" + activity + "'") ||
      !badging.includes('application-debuggable')) throw Error('Android package, activity or version mismatch')
  const signature = invoke(join(process.env.JAVA_HOME, 'bin/java' + exe),
    ['-jar', join(tools, 'lib/apksigner.jar'), 'verify', '--verbose', '--print-certs', file])
  return { packageName: metadata.bundle, activity, signed: true, debug: true, certificateSha256: androidSigningCertificate(signature) }
}

export function verifyApk(file, metadata) {
  const Zip = createRequire(import.meta.url)('adm-zip')
  const apk = new Zip(file)
  const files = apk.getEntries().map(e => e.entryName)
  const root = 'assets/apps/' + metadata.appId + '/www/'
  if (files.some(f => /^assets\/(public\/index\.html|capacitor[^/]*\.json)$/.test(f)) ||
      !apk.getEntry('AndroidManifest.xml') || !apk.getEntry('classes.dex') ||
      !files.some(f => /^lib\/arm64-v8a\/.+\.so$/.test(f))) throw Error('Expected native Android APK')
  const manifest = JSON.parse(apk.readAsText(root + 'manifest.json'))
  const count = files.filter(f => f.startsWith(root + 'bytes/') && f.endsWith('.bytes')).length
  if (!manifest['uni-app-x']?.vapor || manifest.id !== metadata.appId || Number(manifest.version.code) !== metadata.code ||
      !count || count !== metadata.bytes || sha(apk.readFile(root + 'app-service.js')) !== metadata.service)
    throw Error('Vapor assets differ from this build')
  if (metadata.plugins.includes('uni-map-amap') &&
      (!apk.getEntry('lib/arm64-v8a/libAMapSDK_MAP_v11_2_100.so') || !apk.getEntry('lib/arm64-v8a/libapssdk.so') ||
       !files.some(f => f.startsWith('assets/map_assets/')))) throw Error('Missing AMap native resources')
  if (metadata.fonts) verifyBundledFonts(apk, metadata.appId, metadata.fonts, 'android')
  return { ...checkAndroidPackage(file, metadata), sha256: sha(readFileSync(file)), bundledBytecode: count }
}
