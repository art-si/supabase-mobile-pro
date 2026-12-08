/** The picker can return an Android content URI, a Harmony file URI, or a sandbox path. */
export function isLocalMediaFile(path: string) {
  return /^(?:wxfile:|file:|content:\/\/[\w.-]+\/[^\s]|unifile:\/\/(?:cache|usr|sandbox)\/[^/]|https?:\/\/(?:tmp|usr)\/|\/(?!\/)|_doc\/)/.test(path)
}

export function nativeMediaCachePath(root: string, filename: string) {
  return `${root.replace(/\/+$/, '')}/${filename}`
}

export function readLocalMediaSize(
  platform: Pick<typeof uni, 'getFileSystemManager' | 'getFileInfo'>,
  path: string,
  success: (size: number) => void,
  fail: (error: unknown) => void
) {
  const options = { filePath: path, success: (result: { size: number }) => success(result.size), fail }
  const files = platform.getFileSystemManager?.()
  if (typeof files?.getFileInfo === 'function') files.getFileInfo(options)
  else platform.getFileInfo(options)
}
