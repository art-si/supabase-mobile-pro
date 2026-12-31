import type { InjectionKey } from 'vue'
import { asciiBase64 } from '../../utils/glass/native/native-glass-glyph'

type DirectoryPaths = Readonly<Record<string, string>>
export const nativeDirectoryPathsKey: InjectionKey<DirectoryPaths> = Symbol('mobile-directory-paths')

/** Host-supplied, offline 24-unit geometry only. Metadata selects a name, never SVG markup. */
export function nativeDirectoryGlyph(paths: DirectoryPaths, name: string, color: string) {
  if (!Object.prototype.hasOwnProperty.call(paths, name) || !/^#[0-9a-f]{6}$/i.test(color)) return ''
  const d = paths[name]
  if (typeof d !== 'string' || d.length > 4096 || !/^[Mm][MLHVCSQTAZmlhvcsqtaz0-9+.,e -]+$/.test(d)) return ''
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24">'
    + '<path fill="' + color + '" d="' + d + '"/></svg>'
  return 'data:image/svg+xml;base64,' + asciiBase64(svg)
}

export function applicationGlyphInk(selectable: boolean, themeColor: string, palette?: Record<string,string>) {
  if (selectable) return themeColor || palette?.['--mobile-workspace-accent'] || ''
  // H5 applies grayscale(1) to the muted glyph. The row still supplies its opacity.
  const muted = palette?.['--mobile-workspace-muted'] || ''
  if (!/^#[0-9a-f]{6}$/i.test(muted)) return ''
  const rgb = parseInt(muted.slice(1),16)
  const gray = Math.round(.2126 * (rgb >> 16) + .7152 * ((rgb >> 8) & 255) + .0722 * (rgb & 255))
  return '#' + gray.toString(16).padStart(2, '0').repeat(3)
}
