import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('../../packages/mobile-core/uni_modules/mobile-pro-links/utssdk/app-harmony/index.uts', import.meta.url), 'utf8')
const script = stripTypeScriptTypes(source.replace(/^import .*$/gm, '').replace(/^export /gm, ''))

function harmony({ privacy = [], context = {}, reject = false } = {}) {
  const calls = []
  const request = (type, target) => {
    calls.push({ type, target })
    if (reject) throw new Error('Service unavailable')
  }
  const api = runInNewContext(script + '\n;({openHarmonyMapDestination, getHarmonyPrivacyStatement, openHarmonyHostedPrivacyPolicy})', {
    UTSHarmony: { getUIAbilityContext: () => context && {
      abilityInfo: { bundleName: 'com.example.driver' },
      openLink: (url, options) => request(options.appLinkingOnly ? 'installed' : 'link', url)
    } },
    isAllowedDeviceLink: url => url.startsWith('https://'),
    privacyManager: {
      AppPrivacyLinkType: { PRIVACY_STATEMENT_LINK: 2 },
      getAppPrivacyMgmtInfo: () => {
        if (reject) throw new Error('No store entry')
        return { privacyInfo: privacy }
      }
    }
  })
  return { ...api, calls }
}

test('route planning receives the destination in GCJ-02 without a fabricated origin or automatic navigation', async () => {
  const h = harmony()
  for (const [lat, lon, name] of [[30.61, 114.18, '武汉东西湖物流中心'], [30.31, 120.47, '杭州钱塘仓配中心 & A#3']]) {
    assert.equal(await h.openHarmonyMapDestination(lat, lon, name, true), true)
    const { type, target } = h.calls.pop()
    assert.equal(type, 'installed')
    const url = new URL(target)
    assert.equal(url.origin + url.pathname, 'https://www.petalmaps.com/routes/')
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      type: 'drive', daddr: lat + ',' + lon + '(' + name + ')', coordinateType: '1', utm_source: 'com.example.driver'
    })
  }
})

test('an expense opens a point instead of starting navigation', async () => {
  const h = harmony()
  assert.equal(await h.openHarmonyMapDestination(30, 120, '费用发生位置', false), true)
  assert.equal(h.calls[0].type, 'installed')
  const url = new URL(h.calls[0].target)
  assert.equal(url.origin + url.pathname, 'https://www.petalmaps.com/place/')
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    z: '16', marker: '30,120', coordinateType: '1', utm_source: 'com.example.driver'
  })
})

test('invalid coordinates, missing ability or map service do not invoke a web browser', async () => {
  const h = harmony()
  for (const [lat, lon] of [[NaN, 120], [30, Infinity], [-91, 120], [31, 190]]) {
    assert.equal(await h.openHarmonyMapDestination(lat, lon, '目的地', true), false)
  }
  assert.equal(h.calls.length, 0)
  for (const args of [{ context: null }, { reject: true }]) {
    const missing = harmony(args)
    assert.equal(await missing.openHarmonyMapDestination(30, 120, '目的地', true), false)
    assert.ok(!missing.calls.some(c => c.type === 'link'))
  }
})

test('unpublished apps do not offer a broken or insecure policy link', async () => {
  for (const args of [{ reject: true }, {}, { privacy: [{ type: 1, url: 'https://other.invalid' }, { type: 2, url: 'http://invalid.test' }] }]) {
    const h = harmony(args)
    assert.equal(h.getHarmonyPrivacyStatement(), '')
    assert.equal(await h.openHarmonyHostedPrivacyPolicy(), false)
    assert.equal(h.calls.length, 0)
  }
})

test('the published privacy statement is queried without opening it automatically', async () => {
  const url = 'https://driver.invalid/privacy'
  const h = harmony({ privacy: [{ type: 2, url }] })
  assert.equal(h.getHarmonyPrivacyStatement(), url)
  assert.equal(h.calls.length, 0)
  assert.equal(await h.openHarmonyHostedPrivacyPolicy(), true)
  assert.deepEqual(h.calls, [{ type: 'link', target: url }])
})
