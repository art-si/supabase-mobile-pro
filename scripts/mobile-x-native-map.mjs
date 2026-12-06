import { existsSync, lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import JSON5 from 'json5'

export function nativeMapProvider(recipe, platform) {
  const configuration = recipe.nativeMap
  if (configuration && typeof configuration === 'object') {
    for (const [target, provider] of Object.entries(configuration)) {
      if (!['app-android', 'app-ios', 'app-harmony'].includes(target)) {
        throw Error('Unsupported native map target: ' + target)
      }
      verifyProvider(provider)
    }
  } else if (configuration !== undefined) {
    verifyProvider(configuration)
  }
  if (!platform.startsWith('app-')) return undefined
  return typeof configuration === 'string' ? configuration : configuration?.[platform] ?? 'tencent'
}

function verifyProvider(provider) {
  if (!['tencent', 'amap'].includes(provider)) throw Error('Unsupported native map provider: ' + provider)
}

export function withoutTencentMapModule(manifest, platform) {
  const app = manifest[platform]
  const modules = app?.distribute?.modules
  if (!modules?.['uni-map']?.tencent) return manifest
  const { tencent: _tencent, ...otherMaps } = modules['uni-map']
  const { 'uni-map': _maps, ...otherModules } = modules
  if (Object.keys(otherMaps).length) otherModules['uni-map'] = otherMaps
  return { ...manifest, [platform]: { ...app, distribute: { ...app.distribute, modules: otherModules } } }
}

export function verifyAmapPlugin(directory, platform) {
  const file = join(directory, 'package.json')
  if (!existsSync(file)) throw Error('AMAP_NATIVE_PLUGIN_REQUIRED: install the official uni-map-amap 1.5.1 source in ' + directory)
  if (lstatSync(directory).isSymbolicLink()) throw Error('Check symbolic link before staging the AMap SDK: ' + directory)
  const pkg = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  if (pkg.id !== 'uni-map-amap' || pkg.version !== '1.5.1')
    throw Error('AMAP_NATIVE_PLUGIN_VERSION: expected the reviewed official uni-map-amap 1.5.1 source')
  const native = join(directory, 'utssdk', platform)
  if (!existsSync(native) || !readdirSync(native).length)
    throw Error('AMAP_NATIVE_PLATFORM_REQUIRED: SDK source is missing for ' + platform)
  return directory
}

export function prepareHarmonyAmapKey(file, apiKey) {
  if (!existsSync(file))
    throw Error('AMAP_HARMONY_CONFIG_REQUIRED: provide harmony-configs/entry/src/main/module.json5')
  let config
  try {
    config = JSON5.parse(readFileSync(file, 'utf8'))
  } catch {
    throw Error('AMAP_HARMONY_CONFIG_INVALID: entry/src/main/module.json5 must be valid JSON5')
  }
  const module = config?.module
  if (!module || typeof module !== 'object' || Array.isArray(module) ||
      (module.metadata !== undefined && !Array.isArray(module.metadata)))
    throw Error('AMAP_HARMONY_CONFIG_INVALID: expected a module object and optional metadata array')

  const name = 'AMAP_API_KEY'
  const metadata = module.metadata ?? []
  const localKey = apiKey?.trim()
  if (!localKey) {
    const entries = metadata.filter(entry => entry?.name === name)
    if (entries.length !== 1 || typeof entries[0].value !== 'string' || !entries[0].value.trim())
      throw Error('AMAP_HARMONY_API_KEY_REQUIRED: set the Harmony SDK Key for this app signature')
    return
  }
  module.metadata = [...metadata.filter(entry => entry?.name !== name), { name, value: localKey }]
  writeFileSync(file, JSON.stringify(config, null, 2) + '\n')
}

// Both providers implement the same public Pro component contract. Select the
// actual native component while staging, so H5/WeChat keep their own map engine.
export function prepareNativeMapProvider(source, provider) {
  if (provider !== 'amap') return source
  if (!source.includes('uni.createMapContext(props.mapId, scope)') || !/<map\s/.test(source))
    throw Error('Native map provider adapter no longer matches the shared component')
  return source
    .replace(/(<\/?)(map)(?=[\s>])/g, '$1amap')
    .replace(':polyline="polylines"', ':polylines="polylines"')
    .replace('uni.createMapContext(props.mapId, scope)', 'uni.createAmapContext(props.mapId, scope)')
}

export function prepareNativeMapRuntimeProvider(source, provider) {
  if (provider !== 'amap') return source
  const declaration = "export const configuredNativeMapProvider = 'tencent' as NativeMapProvider"
  if (!source.includes(declaration)) throw Error('Native map provider declaration is missing')
  return source.replace(declaration, "export const configuredNativeMapProvider = 'amap' as NativeMapProvider")
}
