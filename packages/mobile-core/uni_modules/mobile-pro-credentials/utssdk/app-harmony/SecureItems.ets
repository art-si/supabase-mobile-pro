import { common } from '@kit.AbilityKit'
import { relationalStore } from '@kit.ArkData'
import { BusinessError } from '@kit.BasicServicesKit'
import { util } from '@kit.ArkTS'
import { cryptoFramework } from '@kit.CryptoArchitectureKit'
import { asset } from '@kit.AssetStoreKit'

export class SecureItems {
  private static store: relationalStore.RdbStore | undefined

  static async prepare(context: common.UIAbilityContext): Promise<boolean> {
    if (SecureItems.store) return true
    try {
      // Keep the encryption key in the system store, without backup or device sync.
      const key = await SecureItems.loadKey()
      const config: relationalStore.StoreConfig = {
        name: 'mobile-pro-credentials.db',
        securityLevel: relationalStore.SecurityLevel.S4,
        encrypt: true,
        cryptoParam: { encryptionKey: key }
      }
      try {
        const store = await relationalStore.getRdbStore(context, config)
        await store.executeSql('CREATE TABLE IF NOT EXISTS credentials (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)')
        SecureItems.store = store
        return true
      } finally {
        key.fill(0)
      }
    } catch (_error) {
      return false
    }
  }

  private static async loadKey(): Promise<Uint8Array> {
    const alias = util.TextEncoder.create().encodeInto('mobile-pro-credentials-key-v1')
    const query: asset.AssetMap = new Map()
    query.set(asset.Tag.ALIAS, alias)
    query.set(asset.Tag.RETURN_TYPE, asset.ReturnType.ALL)
    try {
      const rows = await asset.query(query)
      const key = rows[0]?.get(asset.Tag.SECRET) as Uint8Array | undefined
      if (!(key instanceof Uint8Array) || key.length !== 32) throw new Error('Invalid database key')
      return key
    } catch (error) {
      const code = (error as BusinessError).code
      if (code !== asset.ErrorCode.NOT_FOUND) throw new Error('Could not load the database key')
    }
    const key = cryptoFramework.createRandom().generateRandomSync(32).data
    const attributes: asset.AssetMap = new Map()
    attributes.set(asset.Tag.ALIAS, alias)
    attributes.set(asset.Tag.SECRET, key)
    attributes.set(asset.Tag.ACCESSIBILITY, asset.Accessibility.DEVICE_FIRST_UNLOCKED)
    attributes.set(asset.Tag.SYNC_TYPE, asset.SyncType.NEVER)
    try {
      await asset.add(attributes)
      return key
    } catch (_error) {
      key.fill(0)
      throw new Error('Could not store the database key')
    }
  }

  static async read(key: string): Promise<string> {
    try {
      const store = SecureItems.store
      if (!store) return '{"ok":false,"value":null}'
      const result = await store.querySql('SELECT value FROM credentials WHERE key = ?', [key])
      try {
        const value = result.goToFirstRow() ? result.getString(0) : null
        return '{"ok":true,"value":' + JSON.stringify(value) + '}'
      } finally {
        result.close()
      }
    } catch (_error) {
      return '{"ok":false,"value":null}'
    }
  }

  static async write(key: string, value: string): Promise<boolean> {
    try {
      const store = SecureItems.store
      if (!store) return false
      await store.executeSql('INSERT OR REPLACE INTO credentials (key, value) VALUES (?, ?)', [key, value])
      return true
    } catch (_error) {
      return false
    }
  }

  static async remove(key: string): Promise<boolean> {
    try {
      const store = SecureItems.store
      if (!store) return false
      await store.executeSql('DELETE FROM credentials WHERE key = ?', [key])
      return true
    } catch (_error) {
      return false
    }
  }
}
