/** Browser-only single-flight SDK loading. Hosts own provider config and readiness. */
export function createBrowserSdkLoader<T>(options: {
  url: () => string
  readSdk: () => T | undefined
  prepare?: () => void | Promise<void>
  ready?: (sdk: T) => void | Promise<void>
  loadError: () => Error
  timeoutError?: () => Error
  timeoutMs?: number
}): () => Promise<T> {
  let pending: Promise<T> | undefined
  return () => {
    if (pending) return pending
    pending = new Promise<T>((resolve, reject) => {
      let script: HTMLScriptElement | undefined
      let settled = false
      const fail = (error: unknown) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        script?.remove()
        reject(error)
      }
      const timer = setTimeout(() => fail((options.timeoutError || options.loadError)()), options.timeoutMs ?? 12000)
      const finish = async () => {
        if (settled) return
        const sdk = options.readSdk()
        if (!sdk) throw options.loadError()
        await options.ready?.(sdk)
        if (settled) return
        settled = true
        clearTimeout(timer)
        if (script) script.onload = script.onerror = null
        resolve(sdk)
      }
      Promise.resolve().then(async () => {
        if (options.readSdk()) return finish()
        await options.prepare?.()
        if (settled) return
        script = document.createElement('script')
        script.src = options.url()
        script.async = true
        script.onload = () => { void finish().catch(fail) }
        script.onerror = () => fail(options.loadError())
        document.head.appendChild(script)
      }).catch(fail)
    }).catch(error => {
      pending = undefined
      throw error
    })
    return pending
  }
}
