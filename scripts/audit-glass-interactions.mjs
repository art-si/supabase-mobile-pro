// Requires the H5 preview and scripts/preview-glass-reference.mjs. Neither
// iframe loads business data. Capture both states before inspecting motion.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const dir=process.env.GLASS_AUDIT_DIR || join(import.meta.dirname,'../artifacts/glass-controls')
mkdirSync(dir,{recursive:true})
const report={}
const browser=await chromium.launch({channel:process.env.GLASS_CHROME ? 'chrome' : undefined,timeout:Number(process.env.GLASS_TIMEOUT) || 120000})
async function run(colorScheme){
  const p=await browser.newPage({viewport:{width:1040,height:980},hasTouch:true,colorScheme})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(Number(process.env.GLASS_TIMEOUT) || 120000)
  const left=p.frameLocator('#left'),right=p.frameLocator('#right')
  const entry=report[colorScheme]={}
  const failed=[]
  const snap=async name=>{
    await p.waitForTimeout(850)
    const box=await p.locator('#left').boundingBox()
    await p.screenshot({path:join(dir,colorScheme+'-pair-'+name+'.png'),clip:{x:box.x,y:box.y,width:846,height:555}})
  }
  for(const name of (process.argv.length>2?process.argv.slice(2):["button-group","slide-to-confirm","menu","dialog","accordion","toast","carousel","sweep"])){
    const id='glass-'+name+(name==='slide-to-confirm'?'-compact':'-basic')
    if(name==='toast')await p.clock.install()
    // Navigate both frames from a fresh pair to avoid a stale uni-app page
    // when the previous example is still disposing its renderer.
    await p.goto('http://127.0.0.1:'+(process.env.GLASS_REFERENCE_PORT || 18780)+'/?demo='+id+'#'+name,{waitUntil:'domcontentloaded'})
    await right.locator('.paired.'+id).waitFor()
    const upstream=await (await p.locator('#left').elementHandle()).contentFrame()
    await upstream.waitForURL(url=>url.hash==='#'+id,{waitUntil:'domcontentloaded'})
    await left.locator('#root > *').first().waitFor()
    await p.waitForTimeout(1250)
    const labels=()=>Promise.all([left,right].map(f=>f.locator('button,uni-button,[role=button]').evaluateAll(es=>es.filter(e=>e.offsetWidth).slice(0,12).map(e=>[e.getAttribute('aria-label')||e.innerText.slice(0,17),e.offsetWidth,e.offsetHeight]))))
    await snap(name)
    console.log(name,JSON.stringify(await labels()))
    entry[name]=await labels()
    const frames=[left,right]
    const both=async fn=>{ for(const [i,f] of frames.entries())await fn(f,i) }
    const byText=(f,word)=>f.getByText(word,{exact:true}).filter({visible:true}).first()
    const hit=async el=>el.tap({timeout:Number(process.env.GLASS_TIMEOUT) || 15000})
    const wait=ms=>p.waitForTimeout(ms)
    try{
      if(name==='button-group'||name==='menu'){
        if(name==='button-group'){
          assert.deepEqual(entry[name][1],entry[name][0], 'toolbar dimensions')
          const widths=[]
          await both(async(f,i)=>{
            const back=f.locator('[aria-label="Back"]').last()
            const width=()=>back.evaluate(el=>el.offsetWidth)
            assert.equal(await width(),32)
            // Sample from pointerdown, not Playwright's return time. On a
            // loaded device its actionability wait can outlast the reveal.
            await back.evaluate(el=>el.addEventListener('pointerdown',()=>{
              el.revealSample=new Promise(resolve=>{
                const start=performance.now()
                let peak=0, frames=0
                function sample(){
                  ++frames
                  peak=Math.max(peak,el.offsetWidth)
                  if(frames<25 || performance.now()-start<1900)requestAnimationFrame(sample)
                  else resolve(peak)
                }
                sample()
              })
            },{capture:true,once:true}))
            await hit(back)
            widths.push(await back.evaluate(el=>el.revealSample))
            console.log('Back peak',i,widths[i])
            assert.ok(widths[i]>32,'tap should reveal the label')
            assert.equal(await width(),32,'touch label did not retract')
          })
          assert.ok(Math.abs(widths[0]-widths[1])<=1,'expanded label widths')
          for(const btn of ['Archive','Report','Snooze'])await both(f=>hit(f.locator('[aria-label="'+btn+'"]').last()))
        }
        for(const [i,f] of frames.entries()){
          const side=i?'pro':'official'
          await hit(f.locator('[aria-label="More"]').last())
          await wait(600)
          await snap(name+'-'+side)
          if(name==='menu'){
            await hit(f.getByText('Move to',{exact:false}).filter({visible:true}).first())
            await wait(580)
            await snap(name+'-'+side+'-sub')
          }
          const item=byText(f,name==='menu'?'Archive':'Mute thread')
          await hit(item)
          await item.waitFor({state:'hidden',timeout:4500})
        }
      }else if(name==='dialog'){
        await both(f=>hit(byText(f,'Spring launch')))
        await wait(600)
        await both(async f=>{
          await byText(f,'Rename Board').waitFor()
          await byText(f,'Everyone on the team will see the new name.').waitFor()
          assert.equal(await f.locator('input:visible').last().inputValue(),'Spring launch')
        })
        await snap(name+'-open')
        await both(f=>f.locator('input:visible').last().fill('Autumn launch',{timeout:5000}))
        await both(f=>hit(byText(f,'Save')))
        await both((f,i)=>(i?f.locator('.kit-open').filter({hasText:'Autumn launch'}):byText(f,'Autumn launch')).waitFor({timeout:6000}))
      }else if(name==='toast'){
        await p.clock.pauseAt(new Date(await p.evaluate(()=>Date.now())+2000))
        await both((f,i)=>hit(i?f.locator('.kit-open'):byText(f,'Notify')))
        await p.clock.runFor(850)
        await snap(name+'-open')
        await both(f=>hit(byText(f,'Undo')))
        await p.clock.runFor(700)
        await both((f,i)=>f.locator(i?'.glass-toast':'[data-glass-toast]').first().waitFor({state:'hidden'}))
      }else if(name==='carousel'){
        await both((f,i)=>hit(f.locator(i?'.glass-carousel__step':'[aria-label^="Slide "]').nth(3)))
        await wait(750)
        await snap(name+'-fourth')
        await both((f,i)=>hit(f.locator(i?'.glass-carousel__play':'button').first()))
        await wait(750)
        await both((f,i)=>hit(f.locator(i?'.glass-carousel__play':'button').first()))
      }else if(name==='accordion'){
        await both(f=>hit(byText(f,'Shahada')))
        await wait(550)
        await snap(name+'-open')
        await both((f,i)=>hit(f.locator(i?'[aria-label="下一项"]':'[aria-label="Next pillar"]')))
        await wait(650)
        await both((f,i)=>hit(f.locator(i?'[aria-label="收起面板"]':'[aria-label="Close"]')))
      }else if(name==='sweep'){
        await both(async f=>{
          await byText(f,'$48.00').waitFor()
          await byText(f,'Two tickets, Friday at 20:00').waitFor()
          await hit(f.locator('button,uni-button').first())
        })
        await both(f=>byText(f,'Back to the order').waitFor({timeout:Number(process.env.GLASS_TIMEOUT) || 16000}))
        await snap(name+'-paid')
        await both(async f=>{
          await byText(f,'Paid').waitFor()
          await hit(byText(f,'Back to the order'))
          await byText(f,'$48.00').waitFor()
          await byText(f,'Two tickets, Friday at 20:00').waitFor()
        })
      }else{
        const cdp=await p.context().newCDPSession(p)
        for(const [index,id] of ['#left','#right'].entries()){
          const rect=await p.locator(id).boundingBox()
          const drag=async end=>{
            const touch=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:rect.x+117+dx,y:rect.y+280}]})
            await touch('touchStart',0)
            for(let j=1;j<=9;j++){await touch('touchMove',end*j/9);await wait(24)}
            await touch('touchEnd',end)
          }
          await drag(32)
          await wait(480)
          await drag(163)
          await frames[index].getByText('Sending',{exact:true}).first().waitFor({state:'attached',timeout:2000})
          await snap(name+(index?'-pro':'-official'))
          await wait(1150)
          await snap(name+(index?'-pro-ok':'-official-ok'))
        }
        await cdp.detach()
      }
      console.log('OK',colorScheme,name)
    }catch(err){await snap(name+'-error');console.log('FAIL',colorScheme,name,err.message.slice(0,360));failed.push(name);process.exitCode=1}
    finally{if(name==='toast')await p.clock.resume()}

  }
  assert.deepEqual(errors,[])
  await p.close()
  if(!failed.length)console.log('PASS',colorScheme)
}
try{for(const theme of ['light','dark'])await run(theme)}
finally{
  writeFileSync(join(dir,process.argv.length>2?'paired-subset.json':'paired-other.json'),JSON.stringify(report,null,2))
  await browser.close()
}
