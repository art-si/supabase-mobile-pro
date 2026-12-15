export function staticAsset(name: string) {
  // #ifdef H5
  return (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/') + 'static/' + name
  // #endif
  // #ifndef H5
  return '/static/' + name
  // #endif
}

export function brandAsset(name: string) {
  return staticAsset('brand/' + name)
}
