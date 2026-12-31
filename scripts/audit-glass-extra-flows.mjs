// Run with the same paired preview servers as audit-glass-demo-flows.mjs.
// node scripts/audit-glass-extra-flows.mjs [light|dark] [glass-slide-to-confirm-compact ...]
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const base = process.env.GLASS_PAIRS_URL || 'http://127.0.0.1:' + (process.env.GLASS_REFERENCE_PORT || 18780) + '/'
const out = join(process.env.GLASS_AUDIT_DIR || join(import.meta.dirname,'../artifacts/glass-controls'),'extra-flows')
const flows = {
  'glass-slide-to-confirm-compact': slideKeys,
  'glass-toast-custom': replyToEarlierMessage,
}
const args = process.argv.slice(2)
const themes = ['light','dark'].includes(args[0]) ? [args.shift()] : ['light','dark']
const demos = args.length ? args : Object.keys(flows)
for (const demo of demos) assert.ok(Object.hasOwn(flows,demo),'Unknown flow ' + demo)

async function slideKeys({ frame, local, shot, observations }) {
  const track = frame.locator('[data-glass-value][data-state]').first()
  const control = local ? track : track.locator('input[type=range]')
  await track.waitFor()
  // 4.0.5 keeps the CSS animation alive while invisible, but stops advancing it.
  // Wait for the actual painted value and opacity, allowing for the spring on each side.
  const sample = async (action, state, value, label) => {
    const reading = await track.evaluate(async (root, {state, value}) => {
      const wrap = root.querySelector('[data-glass-slide="spinner"]')
      const svg = wrap.querySelector('svg')
      const status = root.querySelector('[data-glass-slide="status"]')
      const deadline = performance.now() + 8000
      let current
      do {
        await new Promise(requestAnimationFrame)
        const animation = svg.getAnimations().find(a => a.effect.getTiming().iterations === Infinity)
        current = {
          state:root.dataset.state,
          value:Number(root.dataset.glassValue),
          label:state === 'idle' ? '' : status.textContent.trim(),
          rate:animation?.playbackRate,
          duration:animation?.effect.getTiming().duration,
          opacity:Number(getComputedStyle(wrap).opacity),
        }
        const visible = state === 'pending'
        if (current.state === state && current.value === value && current.rate === Number(visible)
          && (visible ? current.opacity > .95 : current.opacity < .01)) break
      } while (performance.now() < deadline)
      return current
    },{state,value})
    observations.push({action,...reading})
    const { opacity, ...actual } = reading
    assert.deepEqual(actual,{state,value,label:label ?? '',rate:Number(state === 'pending'),duration:800},action)
    assert.ok(state === 'pending' ? opacity > .95 : opacity < .01,action + ' spinner opacity')
  }
  await sample('rest','idle',0)
  for (const [key,value] of [
    ['ArrowRight',10], ['PageUp',30], ['PageDown',10],
    ['Shift+ArrowUp',30], ['Shift+ArrowLeft',10], ['Home',0],
    ['ArrowUp',10], ['Tab',0],
  ]) {
    await control.press(key)
    await sample(key,'idle',value)
    if (key === 'Shift+ArrowUp') await shot('shift')
  }
  await control.press('End')
  // Capturing a full iframe can outlast the success hold on a busy host.
  // Read each transient state before doing any more screenshot I/O.
  await sample('End','pending',100,'Sending')
  await sample('resolved','success',100,'Sent')
  await sample('reset','idle',0)
  await shot('reset')
  await control.press('ArrowRight')
  await sample('after reset','idle',10)
  await control.press('Home')
  await sample('home','idle',0)
}

async function replyToEarlierMessage({ page, frame, local, scene, shot, observations }) {
  const senders = [
    ['Hollis Grant','HG','rgb(37, 99, 235)','Can you review the draft before noon?'],
    ['Inès Moreau','IM','rgb(219, 39, 119)','The invoice went out this morning.'],
    ['Tomás Rey','TR','rgb(5, 150, 105)','Lunch at one? The usual place.'],
  ]
  const card = local ? '.glass-toast:not(.notice-leave-active)' : '[data-glass-toast]:not([data-ending-style])'
  const cards = frame.locator(card)
  const front = frame.locator(card+'[data-front]').first()
  const text = (root,label) => root.getByText(label,{exact:true}).filter({visible:true}).first()
  for (const [name] of senders) {
    await text(scene,'New message').tap()
    await page.clock.runFor(480)
    await front.filter({hasText:name}).waitFor()
  }
  await text(front,senders[2][0]).tap()
  await page.clock.runFor(700)
  await frame.locator('[data-listed]').first().waitFor()
  assert.equal(await cards.count(),3)
  for (const [name,initials,color,body] of senders) {
    const message = cards.filter({hasText:name})
    await text(message,body).waitFor()
    const background = await text(message,initials).evaluate(node => getComputedStyle(node).backgroundColor)
    observations.push({name,initials,background,body})
    assert.equal(background,color,name)
  }
  await shot('expanded')
  const oldest = cards.filter({hasText:senders[0][0]})
  await text(oldest,'Reply').tap()
  await page.clock.runFor(900)
  await text(scene,'Replying to ' + senders[0][0]).waitFor()
  await oldest.waitFor({state:'detached'})
  assert.equal(await cards.count(),2)
  await cards.filter({hasText:senders[1][0]}).waitFor()
  await front.filter({hasText:senders[2][0]}).waitFor()
  await shot('replied')
}

mkdirSync(out,{recursive:true})
const browser = await chromium.launch({
  ...(process.env.GLASS_CHROME ? {channel:'chrome'} : {}),
  args:process.env.GLASS_FALLBACK ? ['--disable-webgl'] : [],
})
try {
  for (const colorScheme of themes) {
    const page = await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme})
    page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT || 25000))
    const report = []
    const errors = []
    page.on('pageerror',error => errors.push(error.message))
    try {
      for (const demo of demos) {
        const url = new URL(base)
        url.searchParams.set('demo',demo)
        url.hash = demo.slice(6,demo.lastIndexOf('-'))
        // Keep both 8-second toasters on the same input timeline. Browser
        // startup, accessibility queries and writing PNGs are not user pauses.
        const timed = demo==='glass-toast-custom'
        if (timed) await page.clock.install()
        await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:Number(process.env.GLASS_TIMEOUT || 120000)})
        if (timed) {
          for (const id of ['left','right']) await page.frameLocator('#'+id).getByText('New message',{exact:true}).first().waitFor()
          await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+2000))
          await page.clock.runFor(500)
        }
        for (const side of ['left','right']) {
          const local = side === 'right'
          const frame = page.frameLocator('#'+side)
          const scene = frame.locator(local ? '.paired.'+demo : '#root')
          const shot = state => page.locator('#'+side).screenshot({path:join(out,[colorScheme,demo,side,state].join('-')+'.png')})
          const row = {demo,side,observations:[]}
          try {
            await flows[demo]({page,frame,scene,local,shot,observations:row.observations})
            assert.deepEqual(errors,[])
            row.passed = true
            console.log('PASS',colorScheme,demo,side)
          } catch (error) {
            Object.assign(row,{passed:false,error:error.message,pageErrors:[...errors]})
            process.exitCode = 1
            console.error('FAIL',colorScheme,demo,side,error.message)
            await shot('error').catch(() => {})
          } finally {
            report.push(row)
            errors.length = 0
            writeFileSync(join(out,colorScheme+'.json'),JSON.stringify(report,null,2))
          }
        }
        if (timed) await page.clock.resume()
      }
    } finally { await page.close() }
  }
} finally { await browser.close() }
