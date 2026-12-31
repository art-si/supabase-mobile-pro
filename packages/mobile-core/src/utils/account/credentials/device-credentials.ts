import { createCredentialStore } from '../../../stores/session/credential-store'

interface DeviceAdapter {
  prepareDeviceCredentials(prefix: string, installKey: string): Promise<boolean>
  readDeviceCredential(key: string): string | Promise<string>
  writeDeviceCredential(key: string, value: string): boolean | Promise<boolean>
  removeDeviceCredential(key: string): boolean | Promise<boolean>
}

export function createDeviceCredentials(
  adapter: DeviceAdapter,
  prefix: string,
  installKey: string
) {
  let prepared: Promise<void> | undefined
  function prepare() {
    return (prepared ??= Promise.resolve()
      .then(async () => {
        if (!(await adapter.prepareDeviceCredentials(prefix, installKey)))
          throw new Error('Device credential store unavailable')
      })
      .catch((error) => {
        prepared = undefined
        throw error
      }))
  }

  function store(name: string) {
    const key = prefix + name
    return createCredentialStore({
      async read() {
        await prepare()
        const result = JSON.parse(await adapter.readDeviceCredential(key))
        if (result?.ok !== true || (result.value !== null && typeof result.value !== 'string')) {
          throw new Error('Device credential read failed')
        }
        return result.value as string | null
      },
      async write(value) {
        await prepare()
        if (!(await adapter.writeDeviceCredential(key, value)))
          throw new Error('Device credential write failed')
      },
      async remove() {
        await prepare()
        if (!(await adapter.removeDeviceCredential(key)))
          throw new Error('Device credential removal failed')
      }
    })
  }

  return { session: store('session'), password: store('password-login') }
}
