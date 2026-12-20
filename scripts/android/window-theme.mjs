import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export function installWindowTheme(main, namespace) {
  const source = resolve(import.meta.dirname, '../../packages/mobile-core/src/android')
  const java = join(main, 'java', ...namespace.split('.'))
  const activity = join(java, 'MainActivity.java')
  const code = readFileSync(activity, 'utf8')
  const register = 'registerPlugin(MobileWindowTheme.class);'
  if (!code.includes(register)) {
    const next = code.includes('super.onCreate(')
      ? code.replace('super.onCreate(', register + '\n        super.onCreate(')
      : code.replace(/extends BridgeActivity\s*\{\s*\}/, `extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle state) {
        ${register}
        super.onCreate(state);
    }
}`)
    if (next === code) throw new Error('无法注册系统栏主题，请检查 Android 主页面。')
    writeFileSync(activity, next)
  }
  const plugin = readFileSync(join(source, 'MobileWindowTheme.java'), 'utf8')
  writeFileSync(join(java, 'MobileWindowTheme.java'), plugin.replace('package com.artsi.mobile.core;', `package ${namespace};`))
  copyFileSync(join(source, 'window_themes.xml'), join(main, 'res', 'values', 'window_themes.xml'))
}
