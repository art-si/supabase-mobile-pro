import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import Zip from 'adm-zip'
import { nativeTextProfile, textFonts } from './mobile-text.mjs'

const root = resolve(import.meta.dirname, '..')
const digest = data => createHash('sha256').update(data).digest('hex')

export function proFontDigests(profile) {
  if (!['tms-sc', 'android', 'harmony'].includes(profile)) throw Error('Expected a Pro native typography profile')
  const names = ['mobile-pro-icons.ttf', 'wd-icons.ttf', ...textFonts(profile)]
  return Object.fromEntries(names.map(name => {
    const file = name === 'wd-icons.ttf'
      ? createRequire(import.meta.url).resolve('@wot-ui/ui/components/wd-icon/iconfont.ttf')
      : join(root, 'packages/mobile-core/assets/fonts', name)
    return [name, digest(readFileSync(file))]
  }))
}

// Inspect the fonts beside the running app-service. An unrelated plugin's
// assets, another app's www directory or duplicate entries cannot satisfy it.
export function verifyBundledFonts(zip, appId, expected, platform) {
  if (!appId || /[/\\]/.test(appId) || !Object.keys(expected).length)
    throw Error('Expected an app ID and font hashes')
  const files = zip.getEntries()
  const entries = files.filter(e => e.entryName.endsWith('/apps/' + appId + '/www/app-service.js'))
  const host = platform === 'android' ? 'assets' : platform === 'harmony' ? 'resources/resfile/uni-app-x' : undefined
  if (!host || entries.length !== 1 || entries[0].entryName !== host + '/apps/' + appId + '/www/app-service.js')
    throw Error('Expected one native app-service entry in the application runtime directory')
  const prefix = entries[0].entryName.slice(0, -'app-service.js'.length) + 'static/fonts/'
  for (const [name, sha256] of Object.entries(expected)) {
    const matches = files.filter(e => e.entryName === prefix + name)
    if (matches.length !== 1 || digest(matches[0].getData()) !== sha256)
      throw Error('Missing, duplicate or stale native font: ' + name)
  }
  return expected
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [app, file, appId] = process.argv.slice(2)
  const platform = file?.endsWith('.apk') ? 'android' : file?.endsWith('.hap') ? 'harmony' : undefined
  if (!app || !platform || !appId)
    throw Error('Usage: node scripts/check-native-fonts.mjs <app directory> <apk or hap> <native app ID>')
  const recipe = JSON.parse(readFileSync(join(app, 'mobile-x.json'), 'utf8').replace(/^\uFEFF/, ''))
  const expected = proFontDigests(nativeTextProfile(recipe, platform))
  const data = readFileSync(file)
  const fonts = verifyBundledFonts(new Zip(data), appId, expected, platform)
  console.log(JSON.stringify({ platform, appId, packageSha256: digest(data), fonts, deviceVerified: false }, null, 2))
}
