export function staticAsset(name: string) {
  // #ifdef H5
  return (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/') + 'static/' + name
  // #endif
  // #ifndef H5
  return '/static/' + name
  // #endif
}

/** The uncolored directory mask and the three offline palettes share one icon set. */
export function appIconRoot(preset?: string) {
  const folder = preset === 'indigo' || preset === 'ocean' || preset === 'forest' ? preset + '/' : ''
  const root = staticAsset('mobile-core/app-icons/' + folder)
  // #ifdef H5
  return new URL(root, document.baseURI).href
  // #endif
  // #ifndef H5
  return root
  // #endif
}

export function brandAsset(name: string) {
  return staticAsset('brand/' + name)
}
