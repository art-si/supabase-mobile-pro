// Local paired H5 preview. The same clock drives the official React and Vue wheels.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const dir=join(import.meta.dirname,'../artifacts/glass-controls/reel-motion')
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch(process.env.GLASS_CHROME?{channel:'chrome'}:{})
async function exercise(colorScheme,reducedMotion,date){
  const page=await browser.newPage({viewport:{width:1040,height:1000},hasTouch:true,colorScheme,reducedMotion,locale:'zh-CN',timezoneId:'Asia/Shanghai'})
  const record=[]
  try{
  const name=colorScheme+'-'+reducedMotion
  page.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT)||35000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const start=Date.parse(date+'T14:20:00+08:00')
  await page.clock.install({time:new Date(start)})
  await page.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT||18780)+'/#date-reel',{waitUntil:'domcontentloaded'})
  const frames=['#left','#right'].map(id=>page.frameLocator(id))
  const each=async fn=>Promise.all(frames.map(fn))
  await each(f=>f.locator('[data-reel]').first().waitFor())
  await page.waitForTimeout(360)
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now())+30000))
  const tick=ms=>page.clock.runFor(ms)
  await tick(3700)
  const cdp=await page.context().newCDPSession(page)
  const point=(type,xy)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:xy?[{...xy,id:19}]:[]})
  const hit=async loc=>{
    const r=await loc.boundingBox()
    assert.ok(r&&r.width>0)
    await point('touchStart',{x:r.x+r.width/2,y:r.y+r.height/2})
    await point('touchEnd')
  }
  const values=()=>each(f=>f.locator('[role=spinbutton]').evaluateAll(es=>es.map(e=>Number(e.getAttribute('aria-valuenow')))))
  const visible=()=>each(f=>f.locator('[data-reel]').evaluateAll(es=>es.map(e=>{
    const nodes=Array.from(e.querySelectorAll('[data-reel-window] > *, [data-window] > *'))
    const pos=n=>new DOMMatrix(n.style.transform).m42
    const active=nodes.filter(n=>n.style.opacity==='1').sort((a,b)=>Math.abs(pos(a))-Math.abs(pos(b)))[0]
    return [Number.parseInt(active.textContent,10),pos(active)]
  })))
  const preset=async text=>{
    for(const f of frames)await hit(f.getByText(text,{exact:true}).first())
  }
  const capture=async phase=>{
    const [ref,pro]=await visible()
    record.push({phase,ref,pro})
    console.log(phase,JSON.stringify(ref),JSON.stringify(pro))
  }
  const verify=async phase=>{
    const [ref,pro]=await values()
    await capture(phase)
    assert.equal(ref.length,5)
    assert.deepEqual(pro,ref,phase+' model')
    for(const sample of [record.at(-1).ref,record.at(-1).pro]){
      assert.deepEqual(sample.map(([v])=>v),ref,phase+' rendered values')
      assert.ok(sample.every(([,y])=>Math.abs(y)<.1),phase+' center')
    }
  }
    await verify('initial')
    await preset('In an hour')
    let cursor=0
    for(const ms of [32,80,128,176,256,400,768,1600]){
      await tick(ms-cursor)
      cursor=ms
      await capture(ms)
    }
    await verify('hour')
    const key=async (index,value)=>{
      for (const f of frames) {
        await f.locator('[role=spinbutton]').nth(index).focus()
        await page.keyboard.press(value)
      }
    }
    const spin=async (index,move)=>{
      for(const f of frames){
        const box=await f.locator('[data-reel]').nth(index).boundingBox()
        const x=box.x+box.width/2, y=box.y+box.height/2
        await point('touchStart',{x,y:move?y:y+41})
        if(move){
          await point('touchMove',{x,y:y-21})
          await point('touchMove',{x,y:y-42})
          await tick(96)
        }
        await point('touchEnd')
      }
    }
    const snapshots=async stage=>{
      const box=await page.locator('#left').boundingBox(),end=await page.locator('#right').boundingBox()
      await page.screenshot({path:join(dir,name+'-'+stage+'.png'),clip:{x:box.x,y:box.y+65,width:end.x+end.width-box.x,height:425}})
      const meta=await each(f=>f.locator('[data-reel]').first().evaluate(e=>{
        const message=e.ownerDocument.querySelector('[aria-live="polite"]')
        return [e.ownerDocument.documentElement.lang,message?.textContent]
      }))
      assert.ok(meta[0][1])
      assert.equal(meta[0][1],meta[1][1],stage+' formatted label')
      console.log(stage,JSON.stringify(meta))
    }
    await snapshots('hour')
    await preset('Monday, 9:00')
    await tick(96)
    await preset('Tomorrow, 9:00')
    await tick(1750)
    await verify('interrupt')
    await snapshots('tomorrow')
    if(date==='2028-02-28'){
      await key(0,'ArrowUp')
      await tick(950)
      await verify('leap-day')
    }
    await key(4,'ArrowDown')
    await tick(1000)
    await verify('minute-wrap')
    await spin(4,false)
    await tick(1200)
    await verify('minute-tap')
    await spin(3,true)
    await tick(1200)
    await verify('hour-drag')
    await key(0,'Home')
    await tick(1800)
    await verify('min-year')
    await key(0,'ArrowDown')
    await tick(1200)
    await verify('min-stop')
    await key(0,'End')
    await tick(2000)
    await verify('max-year')
    await spin(0,true)
    await tick(1400)
    await verify('stretch')
    await preset('Monday, 9:00')
    await tick(2350)
    await verify('monday')
    await snapshots('monday')
    assert.deepEqual(errors,[])
    for(const item of record){
      assert.deepEqual(item.pro,item.ref,'motion at '+item.phase)
    }
    console.log('PASS',name,record.length)

  }finally{
    writeFileSync(join(dir,colorScheme+'-'+reducedMotion+'.json'),JSON.stringify(record,null,2))
    await page.close()
  }
}
try{
  for(const args of [['light','no-preference','2027-12-31'],['dark','no-preference','2028-02-28'],['dark','reduce','2027-12-31']]){
    try { await exercise(...args) } catch(e) {console.error('FAIL',args,e);process.exitCode=1}
  }
}finally{await browser.close()}
