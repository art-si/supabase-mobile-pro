import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { preprocess } = require('@dcloudio/uni-cli-shared/lib/preprocess')
const { initScopedPreContext } = require('@dcloudio/uni-cli-shared/dist/preprocess/context')

// Uni evaluates expressions such as APP-HARMONY || APP-ANDROID by name.
// An absent flag aborts evaluation, whereas the compiler defines it as false.
export function glassScript(source, platform) {
  const android = platform === 'APP_ANDROID'
  const harmony = platform === 'APP_HARMONY'
  if (!android && !harmony && platform !== 'H5') throw new Error('Unknown glass platform ' + platform)
  const { preUVueContext, preVueContext } = initScopedPreContext(
    android ? 'app' : harmony ? 'app-harmony' : 'h5', undefined,
    android ? 'app-android' : undefined, android || harmony,
  )
  const flags = platform === 'H5' ? preVueContext : { ...preUVueContext, VUE3_VAPOR:true }
  return preprocess(source, flags, { type:'js' })
}
