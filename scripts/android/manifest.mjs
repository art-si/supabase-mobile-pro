import { createHash } from 'node:crypto'

const bundlePattern = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/
const denied = [
  'ACCESS_BACKGROUND_LOCATION', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_LOCATION',
  'WRITE_EXTERNAL_STORAGE', 'READ_EXTERNAL_STORAGE', 'CAMERA', 'RECORD_AUDIO',
  'READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_VISUAL_USER_SELECTED',
  'READ_PHONE_STATE', 'WRITE_SETTINGS', 'MANAGE_EXTERNAL_STORAGE', 'ACCESS_WIFI_STATE',
  'CHANGE_WIFI_STATE', 'READ_MEDIA_AUDIO'
]

export function androidIdentity(config, manifest) {
  const { bundle, authScheme, moduleEntry, location = false, icon } = config ?? {}
  if (moduleEntry !== undefined && !['staff', 'query'].includes(moduleEntry))
    throw Error('Invalid Android module entry')
  if (typeof bundle !== 'string' || !bundlePattern.test(bundle) || (authScheme && !bundlePattern.test(authScheme)))
    throw Error('请在本应用 mobile-x.json 中配置 androidDebug.bundle 与有效的回调 scheme。')
  if (icon && !/^(?:src\/static|harmony-configs)\/[\w/-]+\.png$/.test(icon)) throw Error('Invalid application icon path')
  if (typeof location !== 'boolean') throw Error('Invalid Android location setting')
  // Local debug only. Never ship a blank ID, a demo ID or an ID from another app.
  const localId = !manifest.id
  const appId = manifest.id || '__UNI__LOCAL_' + createHash('sha256').update(bundle).digest('hex').slice(0, 12).toUpperCase()
  const { name, version } = manifest
  const code = Number(version?.code)
  if (!/^__UNI__[\w-]+$/.test(appId) || !name || !Number.isInteger(code) || code < 1 || code > 2100000000 ||
      typeof version?.name !== 'string' || !/^[\w.-]+$/.test(version.name)) throw Error('Invalid Android application identity')
  return { appId, localId, name, bundle, authScheme, moduleEntry, location, icon, code, version: version.name }
}

export const activity = 'io.dcloud.uniappxv.UniAppActivity'
export const linkActivity = 'io.dcloud.uniappxv.UniLaunchProxyActivity'

export function androidManifest({ appId, authScheme, moduleEntry, icon, location }, metadata = '') {
  if (metadata && !location) throw Error('AMap requires a location-enabled Android profile')
  const permission = (name, remove = false) =>
    '    <uses-permission android:name="android.permission.' + name + '"' + (remove ? ' tools:node="remove"' : '') + '/>'
  const callback = authScheme ? [
    '            <intent-filter>',
    '                <action android:name="android.intent.action.VIEW"/>',
    '                <category android:name="android.intent.category.DEFAULT"/>',
    '                <category android:name="android.intent.category.BROWSABLE"/>',
    '                <data android:scheme="' + authScheme + '" android:host="auth" android:path="/callback"/>',
    '            </intent-filter>'
  ] : []
  const entry = moduleEntry ? [
    '            <intent-filter>',
    '                <action android:name="android.intent.action.VIEW"/>',
    '                <category android:name="android.intent.category.DEFAULT"/>',
    '                <data android:scheme="mobilepro" android:host="module" android:pathPrefix="/' + moduleEntry + '/"/>',
    '            </intent-filter>'
  ] : []
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">',
    permission('INTERNET'), permission('ACCESS_NETWORK_STATE'),
    permission('ACCESS_COARSE_LOCATION', !location), permission('ACCESS_FINE_LOCATION', !location),
    ...denied.map(name => permission(name, true)),
    '    <application android:name="io.dcloud.uniappxv.UniApplication" android:usesCleartextTraffic="false"',
    '        android:allowBackup="false" android:label="@string/app_name" android:supportsRtl="true"',
    ...(icon ? ['        android:icon="@drawable/app_mark"'] : []),
    '        android:theme="@style/Theme.AppCompat.DayNight" tools:replace="android:allowBackup">',
    '        <service android:name="uts.sdk.modules.DcloudUniGetBackgroundLocation.UniSystemLocationService" tools:node="remove"/>',
    '        <meta-data android:name="DCLOUD_UNI_APPID" android:value="' + appId + '"/>',
    ...(metadata ? ['        ' + metadata] : []),
    '        <activity android:name="' + activity + '" android:exported="true" android:label="@string/app_name"',
    '            android:configChanges="orientation|keyboardHidden|screenSize|mcc|mnc|fontScale|keyboard|smallestScreenSize|screenLayout|uiMode"',
    '            android:theme="@style/Theme.AppCompat.DayNight.NoActionBar" android:windowSoftInputMode="adjustResize"',
    '            tools:replace="android:label,android:exported,android:theme,android:configChanges,android:windowSoftInputMode">',
    '            <intent-filter>',
    '                <action android:name="android.intent.action.MAIN"/>',
    '                <category android:name="android.intent.category.LAUNCHER"/>',
    '            </intent-filter>',
    '        </activity>',
    // Vapor keeps each page in a separate activity. A singleTask launcher
    // would clear those pages when returning from the Android home screen.
    // Use the SDK's scheme proxy for both warm and cold link deliveries.
    ...(authScheme || moduleEntry ? [
      '        <activity android:name="' + linkActivity + '" android:exported="true">',
      ...callback,
      ...entry,
      '        </activity>'
    ] : []),
    '    </application>',
    '</manifest>', ''
  ].join('\n')
}
