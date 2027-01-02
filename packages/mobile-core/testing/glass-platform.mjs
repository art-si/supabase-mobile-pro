import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { preprocess } = require('@dcloudio/uni-cli-shared/lib/preprocess')
const { initScopedPreContext } = require('@dcloudio/uni-cli-shared/dist/preprocess/context')

// Uni evaluates expressions such as APP-HARMONY || APP-ANDROID by name.
// An absent flag aborts evaluation, whereas the compiler defines it as false.
export function glassScript(source, platform) {
  const android = platform === 'APP_ANDROID'
  const harmony = platform === 'APP_HARMONY'
  const ios = platform === 'APP_IOS'
  if (!android && !harmony && !ios && platform !== 'H5') throw new Error('Unknown glass platform ' + platform)
  const { preUVueContext, preVueContext } = initScopedPreContext(
    android || ios ? 'app' : harmony ? 'app-harmony' : 'h5', undefined,
    android ? 'app-android' : ios ? 'app-ios' : undefined, android || ios || harmony,
  )
  const flags = platform === 'H5' ? preVueContext : { ...preUVueContext, VUE3_VAPOR:true }
  return preprocess(source, flags, { type:'js' })
}
