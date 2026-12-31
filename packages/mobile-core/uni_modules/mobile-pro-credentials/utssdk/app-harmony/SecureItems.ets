import { common } from '@kit.AbilityKit'
import { fileIo } from '@kit.CoreFileKit'
import { relationalStore } from '@kit.ArkData'
import { BusinessError } from '@kit.BasicServicesKit'
import { util } from '@kit.ArkTS'
import { cryptoFramework } from '@kit.CryptoArchitectureKit'
import { asset } from '@kit.AssetStoreKit'

export class SecureItems {
  private static store: relationalStore.RdbStore | undefined

  static async prepare(context: common.UIAbilityContext): Promise<boolean> {
    if (SecureItems.store) return true
    let step = 'asset'
    try {
      // The second alias is the durable cutover. A failed open must never revive
      // a session from the original database after an account change or logout.
      const nextName = 'mobile-pro-credentials-v2.db'
      const nextAlias = util.TextEncoder.create().encodeInto('mobile-pro-credentials-key-v2')
      const current = await SecureItems.findKey(nextAlias)
      let store: relationalStore.RdbStore
      if (current) {
        step = 'open-v2'
        store = await SecureItems.openStore(context, nextName, current)
      } else {
        // A missing Asset must not make an existing replacement look unused.
        try {
          await fileIo.stat(context.databaseDir + '/rdb/' + nextName)
          return false
        } catch (error) {
          if ((error as BusinessError).code !== 13900002) throw error as Error
        }
        const alias = util.TextEncoder.create().encodeInto('mobile-pro-credentials-key-v1')
        const original = await SecureItems.findKey(alias)
        const key = original ?? await SecureItems.newKey(alias)
        step = 'open'
        try {
          store = await SecureItems.openStore(context, 'mobile-pro-credentials.db', key)
        } catch (error) {
          // 14800011 is RDB corruption. Do not replace a store on a transient
          // lock, a permission error, a full disk, or a failed key lookup.
          if ((error as BusinessError).code !== 14800011) throw error as Error
          step = 'asset-v2'
          const fresh = await SecureItems.newKey(nextAlias)
          step = 'open-v2'
          store = await SecureItems.openStore(context, nextName, fresh)
        }
      }
      step = 'schema'
      await store.executeSql('CREATE TABLE IF NOT EXISTS credentials (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)')
      SecureItems.store = store
      return true
    } catch (error) {
      // Only a fixed stage and a numeric OS code. Never log credential data.
      console.warn('MobileCredentialStore', step, Number((error as BusinessError).code) || 0)
      return false
    }
  }

  private static async openStore(context: common.UIAbilityContext, name: string,
    key: Uint8Array): Promise<relationalStore.RdbStore> {
    try {
      const config: relationalStore.StoreConfig = {
        name: name,
        securityLevel: relationalStore.SecurityLevel.S4,
        encrypt: true,
        allowRebuild: false,
        cryptoParam: { encryptionKey: key }
      }
      return await relationalStore.getRdbStore(context, config)
    } finally {
      key.fill(0)
    }
  }

  private static async findKey(alias: Uint8Array): Promise<Uint8Array | undefined> {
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
      if (code !== asset.ErrorCode.NOT_FOUND) throw error as Error
    }
    return undefined
  }

  private static async newKey(alias: Uint8Array): Promise<Uint8Array> {
    const key = cryptoFramework.createRandom().generateRandomSync(32).data
    const attributes: asset.AssetMap = new Map()
    attributes.set(asset.Tag.ALIAS, alias)
    attributes.set(asset.Tag.SECRET, key)
    attributes.set(asset.Tag.CONFLICT_RESOLUTION, asset.ConflictResolution.THROW_ERROR)
    attributes.set(asset.Tag.ACCESSIBILITY, asset.Accessibility.DEVICE_FIRST_UNLOCKED)
    attributes.set(asset.Tag.SYNC_TYPE, asset.SyncType.NEVER)
    try {
      await asset.add(attributes)
      return key
    } catch (error) {
      key.fill(0)
      throw error as Error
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
    } catch (error) {
      console.warn('MobileCredentialStore', 'read', Number((error as BusinessError).code) || 0)
      return '{"ok":false,"value":null}'
    }
  }

  static async write(key: string, value: string): Promise<boolean> {
    try {
      const store = SecureItems.store
      if (!store) return false
      await store.executeSql('INSERT OR REPLACE INTO credentials (key, value) VALUES (?, ?)', [key, value])
      return true
    } catch (error) {
      console.warn('MobileCredentialStore', 'write', Number((error as BusinessError).code) || 0)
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
