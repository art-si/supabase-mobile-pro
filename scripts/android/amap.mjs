import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, dirname, join } from 'node:path'

// com.amap.api:3dmap-location-search:11.2.100_loc11.2.100_sea9.8.1
const expected = 'ac3ebaafa350784474178e9dfe0cc5083d4f616f52d410e223aed792ce9d6e52'
const libraries = ['libAMapSDK_MAP_v11_2_100.so', 'libapssdk.so']

// Recreate each local header and CRC. Reusing the vendor ZIP entries carries
// data-descriptor flags into a stream without descriptors, which breaks Jetifier.
export function classJar(Zip, source) {
  const target = new Zip()
  let classes = 0
  for (const entry of source.getEntries()) {
    const path = entry.entryName
    if (entry.isDirectory || /^(lib\/|assets\/|\.DS_Store$)/.test(path)) continue
    if (/^\/|[\\:]|(^|\/)\.\.?($|\/)/.test(path) || target.getEntry(path)) throw Error('Invalid AMap JAR entry')
    const bytes = entry.getData()
    if (bytes.length !== entry.header.size) throw Error('AMap JAR size mismatch')
    target.addFile(path, bytes)
    if (path.endsWith('.class')) classes++
  }
  if (!classes) throw Error('Missing AMap classes')
  return target.toBuffer()
}

export function stageAmap(host, project, plugin) {
  const file = process.env.AMAP_ANDROID_SDK_JAR
  if (!file || createHash('sha256').update(readFileSync(file)).digest('hex') !== expected)
    throw Error('AMAP_ANDROID_SDK_JAR 需要已核对的高德 11.2.100 地图、定位、搜索合包。')
  const Zip = createRequire(import.meta.url)('adm-zip')
  const jar = new Zip(file)
  const source = join(project, 'uni_modules/uni-map-amap/utssdk/app-android')
  const xml = readFileSync(join(source, 'AndroidManifest.xml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
  const key = xml.match(/android:name="com\.amap\.api\.v2\.apikey"\s+android:value="([a-f0-9]{32})"/i)?.[1]
  if (!key || key !== process.env.AMAP_ANDROID_API_KEY?.trim()) throw Error('高德插件未绑定本次 Android 调试配置。')
  const main = join(host, 'app/src/main')
  const libs = new Set(libraries)
  for (const entry of jar.getEntries()) {
    const path = entry.entryName
    const asset = path.startsWith('assets/')
    const elf = path === 'lib/arm64-v8a/' + basename(path) && libs.has(basename(path))
    if (entry.isDirectory || (!asset && !elf)) continue
    if (/[\\:]|(^|\/)\.\.?($|\/)/.test(path)) throw Error('Invalid AMap resource path')
    const dest = join(main, asset ? path : 'jniLibs/arm64-v8a/' + basename(path))
    mkdirSync(dirname(dest), { recursive: true })
    writeFileSync(dest, entry.getData(), { flag: 'wx' })
    if (elf) libs.delete(basename(path))
  }
  if (libs.size || !existsSync(join(main, 'assets/map_assets'))) throw Error('Incomplete AMap SDK')
  writeFileSync(join(host, 'amap-sdk.jar'), classJar(Zip, jar))
  const java = join(plugin, 'src/main/java')
  const files = new Set(readdirSync(java, { recursive: true }).map(f => basename(f)))
  for (const name of readdirSync(source, { recursive: true })) {
    if (name.endsWith('.kt') && !files.has(basename(name)))
      cpSync(join(source, name), join(java, name))
  }
  cpSync(join(source, 'res'), join(plugin, 'src/main/res'), { recursive: true })
  return {
    metadata: '<meta-data android:name="com.amap.api.v2.apikey" android:value="' + key + '"/>',
    library: "\ndependencies {\n    compileOnly files('../amap-sdk.jar')\n" +
      ['fresco', 'imagepipeline', 'drawee'].map(m => "    compileOnly 'com.facebook.fresco:" + m + ":3.4.0'").join('\n') + '\n}\n',
    app: "\ndependencies { implementation files('../amap-sdk.jar') }\n" +
      "android.packaging.jniLibs.keepDebugSymbols += ['**/libAMapSDK_MAP_v11_2_100.so', '**/libapssdk.so']\n"
  }
}
