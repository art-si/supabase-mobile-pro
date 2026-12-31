import bundledIcons from '../../../assets/icons/auth/auth-icons.json'
import { staticAsset } from '../../layout/static-asset'

/** Custom registries continue to resolve the application's own icons. */
export function providerIcon(name: string, custom?: Readonly<Record<string, string>>) {
  const icons: Readonly<Record<string, string>> = custom ?? bundledIcons
  if (!Object.prototype.hasOwnProperty.call(icons, name)) return ''
  const glyph = icons[name]
  if (!/^[a-z0-9-]+$/.test(glyph)) return ''
  const path = staticAsset((custom ? '' : 'mobile-core/') + 'auth-icons/' + glyph + '.png')
  // #ifdef H5
  return new URL(path, document.baseURI).href
  // #endif
  // #ifndef H5
  return path
  // #endif
}
