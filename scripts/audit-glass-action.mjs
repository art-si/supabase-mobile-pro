// Start the paired demo and the Pro H5 preview. All actions are local fixtures.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
const output = process.env.GLASS_AUDIT_DIR || join(import.meta.dirname, '../artifacts/glass-controls')
mkdirSync(output,{recursive:true})
const browser = await chromium.launch(process.env.GLASS_CHROME ? {channel:'chrome'} : {})
const results = []
const accessibility = []

// A retained focus at the end alone could hide a blur followed by refocusing.
// Keep the original live region as well: replacing it can lose an announcement.
async function focusAction(action, label) {
  await action.focus()
  await action.evaluate((el,label)=>{
    el.actionAudit = { label, blurs:0, inertBlurs:0, status:el.querySelector('[role=status]') }
    el.addEventListener('blur',()=>{
      el.actionAudit.blurs++
      if (el.inert) el.actionAudit.inertBlurs++
    })
  },label)
}

async function inspectAction(frame, action, context, label, phase, message, retainFocus = true) {
  const state = phase === 'failed' || phase === 'reset' ? 'idle' : phase
  const pending = state === 'pending'
  const data = await action.evaluate(el=>{
    const audit = el.actionAudit
    const nodes = el.querySelectorAll('[role=status]')
    const status = nodes[0]
    const style = status && getComputedStyle(status)
    const exposed = !!status && !status.closest('[hidden],[aria-hidden=true]') &&
      style.display !== 'none' && style.visibility === 'visible'
    return {
      state:el.dataset.state,
      focused:el.ownerDocument.activeElement === el,
      bodyFocused:el.ownerDocument.activeElement === el.ownerDocument.body,
      inert:el.inert,
      blurs:audit?.blurs,
      inertBlurs:audit?.inertBlurs,
      tabIndex:el.tabIndex,
      disabled:el.matches(':disabled,[disabled]'),
      ariaDisabled:el.getAttribute('aria-disabled') === 'true',
      busy:el.getAttribute('aria-busy') === 'true',
      ariaLabel:el.getAttribute('aria-label'),
      status:status?.textContent.trim(),
      live:status?.getAttribute('aria-live') ?? 'polite',
      retained:!!status && nodes.length === 1 && status === audit?.status,
      exposed:exposed && !status.closest('[inert]'),
      blockedBySweep:exposed && status.closest('[inert]') === el && !el.parentElement.closest('[inert]'),
    }
  })
  const record = {...context,label,phase,...data}
  accessibility.push(record)
  const tag = [context.theme,context.side,label,phase].join(' ')
  // React places two sr-only spans inside a native button. Some accessibility
  // trees include the status in the name. The H5 button names itself explicitly.
  const names = [label]
  if (context.side === 'left' && message) names.push(label+' '+message, label+message)
  for (const name of names) {
    const matches = frame.getByRole('button',{name,exact:true})
    if (await matches.count() === 1 && await matches.evaluate((el,label)=>el.actionAudit?.label === label,label)) {
      record.name = name
      break
    }
  }
  if (!record.name) assert.fail(tag+' missing accessible name: '+await action.ariaSnapshot())
  if (context.side === 'right') assert.equal(data.ariaLabel,label,tag+' stable name')
  assert.equal(data.state,state,tag)
  assert.equal(data.disabled,false,tag+' native disabled')
  assert.equal(data.ariaDisabled,pending || state === 'success',tag+' aria-disabled')
  assert.equal(data.busy,pending,tag+' aria-busy')
  assert.equal(data.tabIndex,0,tag+' tab stop')
  // glass-sweep.ts temporarily makes the initiating button inert, moving
  // focus to body until giveBack(). Ordinary cart and retry actions never do.
  const sweep = context.demo === 'action-button' || context.demo === 'sweep'
  const locked = sweep && pending && data.inert
  assert.equal(data.inert,locked,tag+' unexpected inert button')
  if (sweep && pending && context.side === 'right') {
    const reference = accessibility.find(row => row.theme === context.theme && row.demo === context.demo &&
      row.side === 'left' && row.phase === 'pending')
    assert.equal(locked,reference.inert,tag+' pending sweep lock differs from React')
  }
  assert.ok(data.retained,tag+' live region missing or replaced')
  assert.equal(data.blockedBySweep,locked,tag+' unexpected live region lock')
  assert.equal(data.exposed,!locked,tag+' live region hidden outside sweep')
  assert.equal(data.live,'polite',tag+' live mode')
  assert.equal(data.status,message,tag+' announcement')
  if (retainFocus) {
    const paused = sweep && accessibility.some(row => row.theme === context.theme && row.demo === context.demo &&
      row.side === context.side && row.phase === 'pending' && row.inert)
    assert.equal(data.focused,!locked,tag+' focus')
    if (locked) assert.ok(data.bodyFocused,tag+' sweep redirected focus to a different control')
    assert.equal(data.inertBlurs,Number(paused),tag+' sweep should blur once and restore focus')
    assert.equal(data.blurs,data.inertBlurs,tag+' lost focus outside the sweep')
  }
}

// Only delay the mock requests. Capture the cart's 2400ms automatic reset
// separately so a slow renderer cannot skip the success or pending checks.
async function holdRequest(action, requestMs) {
  await action.evaluate((el,ms)=>{
    const win = el.ownerDocument.defaultView
    const timeout = win.setTimeout
    const pending = []
    win.setTimeout = function(fn,delay,...args) {
      if (delay !== ms) return timeout.call(win,fn,delay,...args)
      pending.push(() => fn(...args))
      return -pending.length
    }
    el.finishMock = nextMs => {
      if (nextMs) ms = nextMs
      else win.setTimeout = timeout
      const callbacks = pending.splice(0)
      callbacks.forEach(f=>f())
      return callbacks.length
    }
  },requestMs)
}

async function checkResetDemo(page, theme) {
  const demo = 'glass-action-button-reset'
  await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/?demo='+demo+'#action-button',{waitUntil:'domcontentloaded'})
  await page.frameLocator('#right').locator('.paired.'+demo).waitFor()
  for (const side of ['left','right']) {
    const frame = page.frameLocator('#'+side)
    const actions = frame.locator(side==='left' ? 'button[data-state]' : '.glass-action')
    await actions.nth(1).waitFor()
    for (const fail of [false,true]) {
      const action = actions.nth(fail ? 1 : 0)
      const label = fail ? 'Send (fails)' : 'Add to cart'
      const check = async (phase,message) => {
        await action.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
        await inspectAction(frame,action,{demo,theme,side},label,phase,message)
      }
      await focusAction(action,label)
      await check('idle','')
      // Retry without calling focus again. The failure remains in the same
      // idle button until the next request replaces it with "Sending".
      for (const key of fail ? ['Enter','Space'] : ['Space']) {
        await holdRequest(action,900)
        await page.keyboard.press(key)
        await check('pending',fail ? 'Sending' : 'Adding')
        await page.keyboard.press('Enter')
        await page.keyboard.press('Space')
        assert.equal(await action.evaluate((el,fail)=>el.finishMock(fail ? 0 : 2400),fail),1,label+' duplicate request')
        if (fail) {
          await check('failed','Not sent, retry')
        } else {
          await check('success','Added')
          await page.keyboard.press('Enter')
          await check('success','Added')
          assert.equal(await action.evaluate(el=>el.finishMock()),1,'Expected exactly one automatic reset')
          await check('reset','')
        }
      }
    }
    console.log('PASS',theme,demo,side,'pending, success, auto reset, rejection and keyboard retry')
  }
}

try {
  for (const theme of ['light','dark']) {
    const page = await browser.newPage({ viewport:{ width:1040,height:980 },hasTouch:true,colorScheme:theme })
    const errors = []
    page.on('pageerror', e=>errors.push(e.message))
    page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 45000)
    for (const demo of ['action-button','sweep']) {
      await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/?demo=glass-'+demo+'-basic#'+demo,{waitUntil:'domcontentloaded'})
      await page.frameLocator('#right').locator('.paired.glass-'+demo+'-basic').waitFor()
      await page.frameLocator('#left').locator('[data-state="idle"]').first().waitFor()
      await page.waitForTimeout(1250)
      for (const side of ['left','right']) {
        const frame = page.frameLocator('#'+side)
        const action = frame.locator(side==='left' ? 'button[data-state]' : '.glass-action').first()
        const label = demo==='sweep' ? 'Pay now' : 'Deploy to production'
        const messages = demo==='sweep' ? {pending:'Paying',success:'Paid'} : {pending:'Deploying',success:'Deployed'}
        const panel = await page.locator('#'+side).boundingBox()
        const trace = []
        // Both renderers publish the intrinsic label width via ResizeObserver.
        // A blocked GPU can leave a new state on the previous frame's width.
        const settled = state => action.evaluate(async (el,state) => {
          const deadline = performance.now()+60000
          let stable=0, last=0, target=0, measured=0
          while (performance.now()<deadline) {
            await new Promise(requestAnimationFrame)
            const sizer=el.querySelector('.glass-action__sizer,span.invisible.absolute')
            if (!sizer) throw Error('Missing intrinsic action label')
            const label=sizer.parentElement
            target=sizer.offsetWidth
            measured=parseFloat(getComputedStyle(label).width)
            const width=el.offsetWidth
            const moving=el.getAnimations({subtree:true}).some(a=>
              ['width','margin-right','padding-right'].includes(a.transitionProperty) && a.playState!=='finished')
            stable=el.dataset.state===state && (state!=='success' || !el.inert) && target>0 && Math.abs(measured-target)<.5 &&
              !moving && width===last ? stable+1 : 0
            last=width
            if (stable>=6) return
          }
          throw Error('Action '+state+' did not settle '+JSON.stringify({target,measured,last,stable}))
        },state)
        const shot = async (state) => {
          const data = await action.evaluate(el=>({
            state:el.dataset.state, width:el.offsetWidth, height:el.offsetHeight,
            labelWidth:el.querySelector('.glass-action__sizer,span.invisible.absolute').offsetWidth,
            overflow:el.ownerDocument.documentElement.scrollWidth-el.ownerDocument.documentElement.clientWidth,
            busy:el.getAttribute('aria-busy')==='true',
            spinner:!!el.querySelector('[data-glass-spin],.glass-action__spin'),
            check:!!el.querySelector('[data-glass-draw],.glass-action__draw'),
            bend:getComputedStyle(el).getPropertyValue('--glass-bend'),
          }))
          trace.push(data)
          assert.equal(data.state,state==='reset'?'idle':state)
          assert.equal(data.height,48)
          // The reference Sweep's absolute 520px decorative grid extends past its 393px frame.
          if (side==='right' || demo!=='sweep') assert.equal(data.overflow,0)
          assert.equal(data.spinner,state==='pending')
          assert.equal(data.busy,state==='pending')
          assert.equal(data.check,state==='success')
          const clip = {x:panel.x+1,y:panel.y+(demo==='sweep'?120:64),width:393,height:280}
          await page.screenshot({clip,path:join(output,[demo,theme,side,state].join('-')+'.png')})
          // Leave the original idle screenshot unfocused. The separate reset
          // control deliberately takes focus when the user activates it.
          if (state==='idle') await focusAction(action,label)
          await inspectAction(frame,action,{demo,theme,side},label,state,messages[state] ?? '',state!=='reset')
        }
        await settled('idle')
        await shot('idle')
        await holdRequest(action,demo==='sweep'?600:1400)
        await action.evaluate(el=>{
          const changes=[]
          new MutationObserver(() => changes.push(el.dataset.state)).observe(el,{attributes:true,attributeFilter:['data-state']})
          el.recordStates=changes
        })
        await action.tap()
        {
          await frame.locator('[data-state="pending"]').first().waitFor()
          await settled('pending')
          await shot('pending')
          assert.notEqual(trace[1].width,trace[0].width)
          const count = await action.evaluate(async el=>{
            el.click()
            await new Promise(requestAnimationFrame)
            el.click()
            await new Promise(requestAnimationFrame)
            return el.finishMock()
          })
          assert.equal(count,1,'Repeated activation must start only one mock request')
          trace.at(-1).requests=count
        }
        await frame.locator('[data-state="success"]').first().waitFor()
        await page.waitForTimeout(3150)
        await settled('success')
        await shot('success')
        const states = await action.evaluate(el=>el.recordStates)
        assert.deepEqual(states,['pending','success'])
        const reset = frame.getByText(demo==='sweep'?'Back to the order':/Start over/).first()
        if(side==='right'){
          const target = await reset.evaluate(label => {
            const link=label.closest('.mobile-action--link')
            if(!link)return false
            const {width,height,left,top}=link.getBoundingClientRect()
            const style=getComputedStyle(link)
            return height>=44 && width>=44 && style.backgroundColor==='rgba(0, 0, 0, 0)' &&
              style.backgroundImage==='none' && style.boxShadow==='none' && style.borderTopWidth==='0px' &&
              !link.matches('[data-material],[data-glass-host]') &&
              [2,height/2,height-2].every(y=>link.contains(document.elementFromPoint(left+width/2,top+y)))
          })
          assert.ok(target,'Reset link needs a plain 44px touch target')
        }
        await reset.tap()
        await settled('idle')
        await shot('reset')
        assert.equal(trace[0].width, trace.at(-1).width)
        if(side==='right'){
          const reference=results.find(row=>row.theme===theme && row.demo===demo && row.side==='left')
          const width = x => x.width
          assert.deepEqual(trace.map(width), reference.trace.map(width), 'Action widths at rest')
          if (demo === 'sweep') assert.deepEqual(trace.map(x=>x.labelWidth), reference.trace.map(x=>x.labelWidth), 'Sweep label widths at rest')
        }
        console.log('PASS',theme,demo,side,trace.map(x=>x.width),states)
        results.push({theme,demo,side,trace})
      }
    }
    await checkResetDemo(page,theme)
    assert.deepEqual(errors,[])
    await page.close()
  }
} finally {
  await browser.close()
  writeFileSync(join(output,'action-frames.json'),JSON.stringify(results,null,2))
  writeFileSync(join(output,'action-accessibility.json'),JSON.stringify(accessibility,null,2))
}
