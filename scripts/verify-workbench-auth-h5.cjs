const assert = require('node:assert/strict')
const checkWorkbenchSegments = require('./check-workbench-segments.cjs')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')

const [workspace, platform, output] = process.argv.slice(2)
if (!workspace || !platform || !output) throw new Error('Pass isolated Workspace/Platform H5 builds and a screenshot output directory')
const base = { workspace: path.resolve(workspace), platform: path.resolve(platform) }
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const channels = ['微信','钉钉','企业微信','飞书'].map((label, i) => {
  const key = ['wechat','dingtalk','wecom','feishu'][i]
  return { key, label, provider: 'custom:' + key, icon: 'ri:' + ['wechat-fill','dingding-fill','wechat-2-fill','building-2-line'][i], enabled: true }
})
const title = { workspace: '账号登录', platform: '平台登录' }
const tests = [
  { name: '320', width: 320, height: 680, preset: 'indigo' },
  { name: '375', width: 375, height: 812, preset: 'forest' },
  { name: '440', width: 440, height: 900, preset: 'ocean' },
  { name: 'provider-disabled', width: 375, height: 812, preset: 'indigo', providersDisabled: true },
  { name: 'dark', width: 375, height: 812, preset: 'indigo', colorScheme: 'dark' },
  { name: 'dark-ocean', width: 375, height: 812, preset: 'ocean', colorScheme: 'dark' },
  { name: 'dark-forest', width: 375, height: 812, preset: 'forest', colorScheme: 'dark' },
  { name: 'landscape', width: 812, height: 375, preset: 'forest' },
  { name: 'desktop', width: 1024, height: 770, preset: 'indigo' },
  { name: 'desktop-dark', width: 1024, height: 770, preset: 'indigo', colorScheme: 'dark' },
  { name: 'large-type', width: 320, height: 640, preset: 'ocean', zoom: true },
  { name: 'forced-colors', width: 375, height: 812, preset: 'indigo', forcedColors: 'active' },
]
const inspect = {
  title: '.login-page__title', name: '.login-page__name', field: '.login-form__field', input: 'input[name=username]',
  label: '.login-form__label', recover: '.login-form__recover-label', remember: '.login-form__remember-label',
  login: '.login-form__workbench-submit', loginText: '.login-form__workbench-submit-label', clearOrEye: '.login-form__affordance',
  register: '.mobile-workbench-auth__register', provider: '.mobile-auth-providers__choice',
  providerGlyph: '.provider-glyph--mask', providerTile: '.provider-icon', providerLabel: '.provider-label', providerTitle: '.providers-title', art: '.login-page__backdrop', stage: '.login-page',
}
async function pageFor(browser, app, fixture) {
  const view = { width: fixture.width, height: fixture.height }
  const page = await browser.newPage({ viewport: view, isMobile: fixture.width < 500, deviceScaleFactor: 1, hasTouch: fixture.width < 500, colorScheme: fixture.colorScheme || 'light', forcedColors: fixture.forcedColors || 'none', reducedMotion: 'reduce' })
  page.setDefaultTimeout(10000)
  const origin = 'https://' + app + (fixture.providersDisabled ? '-disabled' : '-mobile') + '.example.test'
  let credentialRequests = 0
  const actor = { id:'12345678-abcd-4567-89ab-123456789abc', email:'material-qa@example.test' }
  const authToken = 'fixture.' + Buffer.from(JSON.stringify({sub:actor.id,exp:Math.floor(Date.now()/1000)+900})).toString('base64url') + '.signature'
  let releaseAuth
  const authPending = new Promise(resolve=>{ releaseAuth=resolve })
  await page.addInitScript(({ app, fixture }) => {
    if (fixture.preset) localStorage.setItem('supabase-mobile-' + app + '.theme', fixture.preset)
  }, { app, fixture })
  await page.route('**/*', async route => {
    const req = route.request()
    const u = new URL(req.url())
    if (u.origin === origin) {
      const file = path.resolve(base[app], '.' + (u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname)))
      if (!file.startsWith(base[app] + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return route.fulfill({ status: 404 })
      return route.fulfill({ path: file, contentType: mime[path.extname(file)] || 'application/octet-stream' })
    }
    if (u.hostname !== app + '-qa.invalid') return route.abort()
    const headers = {
      'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'apikey,authorization,content-type',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({status: 204, headers})
    if (u.pathname === '/rest/v1/sys_param') {
      const siteName = fixture.long ? '亿企工场企业运营协作一体化测试组织部门' : '亿企工场'
      const policy = { siteName, registerEnabled: true, captchaEnabled: false, authChannels: channels }
      return route.fulfill({headers,json:u.searchParams.get('param_key') === 'eq.website.config' ? [{param_value:policy}] : [{param_key:'security.password.min_length',param_value:'8'}]})
    }
    if (fixture.signedFlow) {
      const path = u.pathname.split('/').pop()
      const reply = json => route.fulfill({headers,json})
      if(path === 'check_user_status') return reply({allowed:true})
      if(path === 'token' && u.searchParams.get('grant_type') === 'password') return reply({access_token:authToken,refresh_token:'material-fixture-refresh',expires_in:900,user:actor})
      assert.equal(req.headers().authorization,'Bearer '+authToken)
      if(path === 'user' && u.pathname.startsWith('/auth/')) {
        const preference = fixture.preference
        if (req.method() === 'PUT') {
          assert(preference, 'appearance updates only in the appearance test')
          const data = req.postDataJSON()
          const value = data?.data?.mobile_appearance_v1
          assert(['auto','light','dark'].includes(value))
          assert.deepEqual(data,{data:{mobile_appearance_v1:value}})
          preference.saved = value
          preference.writes.push({app,value})
        }
        return reply({...actor,user_metadata:preference?.saved ? {mobile_appearance_v1:preference.saved} : {}})
      }
      if(path === 'sys_user') return reply([{id:actor.id,auth_user_id:actor.id,user_name:'验收人员',nick_name:'验收人员'}])
      if(path === 'get_accessible_applications') return reply([
        ["platform","平台管理","平台","building-4-line",true],
        ["mdm","主数据管理","平台","database-2-line",false],
        ["fms","财务管理","管理","bank-card-line",false],
        ["hr","人力资源管理","管理","team-line",false],
        ["smis","安全生产管理","管理","shield-check-line",false],
        ["tms","运输管理","业务","apps-2-line",true],
        ["vms","车辆管理","业务","truck-line",true],
        ["wms","仓储管理","业务","store-3-line",false],
        ["mes","生产管理","业务","tools-line",false],
        ["scm","供应链管理","业务","links-line",false],
        ["pmis","设备管理","业务","settings-5-line",false],
      ].map(([code,name,categoryName,glyph,available], sort)=>({
        code,name,categoryName,shortName:code.toUpperCase(),icon:'ri:'+glyph,
        visible:true,available,sort,baseUrl:available?'https://'+code+'-mobile.example.test/':undefined
      })))
      if(path === 'get_menus_for_current_applications') return reply({platform:
        ['organization','user','tenant','role','menu','field-permission','system-param','notification-reminder']
          .map(id=>({path:'/system/'+id,type:'menu'}))})
      if(path === 'get_current_user_button_permissions') return reply([])
      throw new Error('Unexpected material fixture request: '+path)
    }
    credentialRequests++
    if(fixture.holdAuth) await authPending
    return route.fulfill({status: 503, headers, json: {message: 'isolated test failure'}})
  })
  await page.goto(origin + '/')
  await page.getByRole('heading', { name: title[app] }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  if (fixture.zoom) await page.addStyleTag({content:`
    .mobile-workbench-auth.mobile-page.mobile-workspace {
      --mobile-auth-title-size:41.6px;--mobile-type-title:28.8px;--mobile-type-name:22.4px;
      --mobile-type-body:25.6px;--mobile-type-input:25.6px;--mobile-type-label:20.8px;
    }`})
  return { page, credentialRequests: () => credentialRequests, releaseAuth }
}
async function metrics(page) {
  return page.evaluate(inspect => Object.fromEntries(Object.entries(inspect).map(([key, selector]) => {
    const el = document.querySelector(selector)
    if (!el) return [key, null]
    const c = getComputedStyle(el), r = el.getBoundingClientRect()
    return [key, { x:r.x, y:r.y, w:r.width, h:r.height, size:parseFloat(c.fontSize), fg:c.color, bg:c.backgroundColor, line:c.borderTopColor, radius:parseFloat(c.borderTopLeftRadius), controlRadius:parseFloat(c.getPropertyValue('--mobile-control-radius')) }]
  })), inspect)
}
function same(a,b,label) { assert(Math.abs(a-b) <= 1, label + ': ' + a + ' vs ' + b) }
function contrast(c1,c2) {
  const l = c => c.match(/[\d.]+/g).slice(0,3).map(v => {
    const n = Number(v)/255
    return n <= .04045 ? n / 12.92 : ((n+.055)/1.055)**2.4
  }).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0)
  const a=l(c1),b=l(c2)
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
}

async function inspectMaterial(browser) {
  const modes = [
    { name:'320-light', width:320, height:700, colorScheme:'light', motion:'no-preference' },
    { name:'375-light', width:375, height:812, colorScheme:'light', motion:'no-preference' },
    { name:'440-light', width:440, height:900, colorScheme:'light', motion:'no-preference' },
    { name:'393-light', width:393, height:852, colorScheme:'light', motion:'no-preference' },
    { name:'393-dark', width:393, height:852, colorScheme:'dark', motion:'no-preference' },
    { name:'812-landscape', width:812, height:375, colorScheme:'light', motion:'no-preference' },
    { name:'393-reduced', width:393, height:852, colorScheme:'dark', motion:'reduce', reduceTransparency:true },
    { name:'393-increased', width:393, height:852, colorScheme:'light', motion:'no-preference', moreContrast:true },
    { name:'393-forced', width:393, height:852, colorScheme:'light', motion:'reduce', forcedColors:'active' },
  ]
  const toRgba = color => color.match(/[\d.]+/g).map(Number)
  const solid = color => toRgba(color).length === 3 || toRgba(color)[3] === 1
  const measurements = []
  for (const app of ['workspace','platform']) for (const mode of modes) {
    const {page} = await pageFor(browser,app,{...mode,signedFlow:true,preset:'forest'})
    try {
      await page.emulateMedia({colorScheme:mode.colorScheme,reducedMotion:mode.motion,forcedColors:mode.forcedColors || 'none'})
      const cdp=await page.context().newCDPSession(page)
      await cdp.send('Emulation.setEmulatedMedia',{features:[
        {name:'prefers-color-scheme',value:mode.colorScheme},
        {name:'prefers-reduced-motion',value:mode.motion},
        {name:'prefers-reduced-transparency',value:mode.reduceTransparency?'reduce':'no-preference'},
        {name:'prefers-contrast',value:mode.moreContrast?'more':'no-preference'},
        {name:'forced-colors',value:mode.forcedColors || 'none'},
      ]})
      assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-transparency: reduce)').matches),!!mode.reduceTransparency)
      await page.getByRole('textbox',{name:'平台账号',exact:true}).fill('material-qa@example.test')
      await page.locator('input[name=password]').fill('OnlySynthetic5!x')
      await page.getByRole('button',{name:'登录',exact:true}).click()
      const nav = page.getByRole('navigation',{name:'主导航',exact:true})
      const mine = nav.getByRole('link',{name:'我的',exact:true})
      await mine.waitFor()
      await page.evaluate(()=>document.fonts.ready)
      const rail = await nav.evaluate(el=>{
        const css=getComputedStyle(el), r=el.getBoundingClientRect()
        return {fill:css.backgroundColor,blur:css.backdropFilter,x:r.x,w:r.width,h:r.height,bottom:innerHeight-r.bottom,border:css.borderTopColor}
      })
      assert(rail.w>=240 && rail.w<=289 && rail.x>=8, JSON.stringify(rail))
      for(const node of await nav.getByRole('link').all()){
        const r = await node.boundingBox(); assert(r.width>=44 && r.height>=44,JSON.stringify(r))
      }
      const fallback = mode.forcedColors || mode.reduceTransparency || mode.moreContrast
      if(fallback){assert.equal(rail.blur,'none'); assert(solid(rail.fill))}
      else {assert.match(rail.blur,/blur/); assert(!solid(rail.fill))}
      assert(rail.bottom>=8, JSON.stringify(rail))
      const entries=page.locator('.tiles .tile.mobile-action')
      assert.equal(await entries.count(),app==='workspace'?11:8)
      await checkWorkbenchSegments(page)
      if (!mode.forcedColors) {
        const grid=await page.locator('.tiles').evaluate(el=>{
          const panel=el.getBoundingClientRect()
          const bounds=[...el.querySelectorAll('.tile.mobile-action')].map(node=>node.getBoundingClientRect())
          return {cols:bounds.filter(r=>r.top===bounds[0].top).length,
            touch:bounds.every(r=>r.width>=44 && r.height>=44 && r.left>=panel.left && r.right<=panel.right)}
        })
        assert.deepEqual(grid,{cols:mode.width===320?3:4,touch:true})
      }
      if(app==='workspace' && !mode.forcedColors) {
        const disabledEntries=page.locator('.mobile-workbench-entry--unavailable')
        assert.equal(await disabledEntries.count(),8)
        const disabled=disabledEntries.first()
        assert(await disabled.isDisabled())
        const tone=await disabled.evaluate(el=>{
          const canvas=el.closest('.tiles')
          const read=(node, key)=>getComputedStyle(node)[key]
          const enabled=el.parentElement.querySelector('.tile:not(.mobile-workbench-entry--unavailable)')
          return {disabled:read(el.querySelector('.tile-icon'),'backgroundColor'),opacity:read(el,'opacity'),
            active:read(enabled.querySelector('.tile-icon'),'backgroundColor'),
            ink:read(el.querySelector('.tile-label'),'color'),canvas:read(canvas,'backgroundColor'),
            border:read(el.querySelector('.tile-icon'),'borderTopWidth')}
        })
        assert.equal(tone.disabled,tone.canvas)
        assert.notEqual(tone.active,tone.canvas)
        assert.equal(tone.opacity,'1')
        assert.equal(tone.border,'0px')
        assert(contrast(tone.ink,tone.canvas)>=4.5)
      }
      await page.screenshot({path:path.join(output,app+'-material-home-'+mode.name+'.png')})
      if (mode.name==='393-light') {
        const tabs = page.locator('.tabs .tab.mobile-action')
        assert.equal(await tabs.count(),4)
        await tabs.last().click()
        assert.equal(await tabs.last().getAttribute('aria-pressed'),'true')
        assert.equal(await entries.count(),app==='workspace'?6:2)
        await tabs.first().click()
        const search = page.locator('.search-section input')
        await search.fill(app==='workspace'?'TMS':'用户')
        await page.waitForFunction(()=>document.querySelectorAll('.tiles .tile.mobile-action').length===1)
        await search.fill('')
        await entries.nth(app==='workspace'?10:7).waitFor()
      }
      const target=await mine.boundingBox()
      await page.mouse.move(target.x+target.width/2,target.y+target.height/2)
      await page.mouse.down()
      try {
        if(mode.motion==='reduce') {
          assert.equal(await mine.locator('.bottom-nav__icon-box').evaluate(el=>getComputedStyle(el).scale),'none')
        } else {
          await page.waitForFunction(()=>document.querySelector('.bottom-nav__item:active .bottom-nav__icon-box')
            && parseFloat(getComputedStyle(document.querySelector('.bottom-nav__item:active .bottom-nav__icon-box')).scale)<.99)
        }
      } finally {await page.mouse.up()}

      await page.waitForFunction(()=>document.querySelector('.bottom-nav__item[aria-current=page]')?.getAttribute('aria-label')==='我的')
      const logout=page.getByRole('button',{name:'退出登录',exact:true})
      await logout.click()
      const dialog=page.getByRole('alertdialog')
      await dialog.waitFor()
      const overlay=await dialog.evaluate(el=>{const c=getComputedStyle(el);return {blur:c.backdropFilter,fill:c.backgroundColor}})
      if(fallback){assert.equal(overlay.blur,'none'); assert(solid(overlay.fill))}
      else {assert.match(overlay.blur,/blur/); assert(!solid(overlay.fill))}
      await page.locator('.wd-popup--center:has(> .mobile-confirm)').evaluate(async el=>{ await Promise.allSettled(el.getAnimations().map(animation=>animation.finished)) })
      await page.screenshot({path:path.join(output,app+'-material-dialog-'+mode.name+'.png')})
      await dialog.getByRole('button',{name:'取消',exact:true}).click()
      await dialog.waitFor({state:'hidden'})
      assert.equal(await mine.getAttribute('aria-current'),'page')
      if(app==='platform' && mode.name==='393-light') {
        await nav.getByRole('link',{name:'工作台',exact:true}).click()
        await page.getByRole('button',{name:'切换业务平台',exact:true}).click()
        const inactive=page.locator('.app-row--unavailable')
        await inactive.first().waitFor()
        assert(await inactive.first().isDisabled())
        assert.equal(await inactive.first().evaluate(el=>getComputedStyle(el).opacity),'1')
        const fill=await inactive.first().evaluate(el=>getComputedStyle(el.querySelector('.app-row__icon')).backgroundColor)
        const active=await page.locator('.app-row--active').first().evaluate(el=>getComputedStyle(el.querySelector('.app-row__icon')).backgroundColor)
        assert.notEqual(fill,active)
        await page.screenshot({path:path.join(output,'platform-material-chooser-393-light.png')})
      }
      measurements.push({app,mode:mode.name,rail,overlay})
      console.log('checked material, disambiguation and cancel:',app,mode.name)
    } finally {await page.close()}
  }
  fs.writeFileSync(path.join(output,'materials.json'),JSON.stringify(measurements,null,2))
}

async function inspectAppearance(browser) {
  const preference = {saved:undefined,writes:[]}
  const init = (app, colorScheme) => pageFor(browser, app, {
    width:393,height:852,colorScheme,preset:'forest',signedFlow:true,preference
  })
  async function signIn(page) {
    await page.getByRole('textbox',{name:'平台账号',exact:true}).fill('material-qa@example.test')
    await page.locator('input[name=password]').fill('OnlySynthetic5!x')
    await page.getByRole('button',{name:'登录',exact:true}).click()
    await page.getByRole('navigation',{name:'主导航',exact:true}).waitFor()
  }
  async function settings(page) {
    await page.getByRole('link',{name:'我的',exact:true}).click()
    await page.getByRole('button',{name:/主题配色/}).click()
    await page.getByRole('group',{name:'显示模式'}).waitFor()
    const choices = await page.locator('.mobile-appearance-mode__item').evaluateAll(nodes=>nodes.map(el=>{
      const b=el.getBoundingClientRect(), t=el.querySelector('.mobile-appearance-mode__label').getBoundingClientRect()
      return [b.height,(t.left+t.right-b.left-b.right)/2,(t.top+t.bottom-b.top-b.bottom)/2]
    }))
    assert.equal(choices.length,3)
    assert(choices.every(([height,x,y])=>height>=44 && Math.abs(x)<1 && Math.abs(y)<1),JSON.stringify(choices))
  }
  async function settled(page, effective, selected) {
    await page.waitForFunction(({effective,selected})=>{
      const pageRoot=document.querySelector('.mobile-page.mobile-appearance-'+effective)
      const choice=document.querySelector('.mobile-appearance-mode__item[aria-pressed="true"]')
      const expected=effective==='dark'?'rgb(28, 28, 30)':'rgb(242, 242, 247)'
      return pageRoot && choice?.textContent.trim()===selected
        && getComputedStyle(document.documentElement).colorScheme===effective
        && getComputedStyle(pageRoot).backgroundColor===expected
    }, {effective,selected})
  }
  const first = await init('workspace','light')
  let second
  const workspace = first.page
  try {
    assert.equal(preference.writes.length,0)
    await signIn(workspace)
    await settings(workspace)
    await settled(workspace,'light','跟随系统')
    await workspace.getByRole('button',{name:'暗色',exact:true}).click()
    await settled(workspace,'dark','暗色')
    await workspace.waitForFunction(()=>document.querySelector('.mobile-appearance-mode')?.getAttribute('aria-busy')==='false')
    assert.deepEqual(preference.writes,[{app:'workspace',value:'dark'}])
    await workspace.screenshot({path:path.join(output,'workspace-shared-appearance-dark.png')})
    second = await init('platform','light')
    await signIn(second.page)
    await settings(second.page)
    await settled(second.page,'dark','暗色')
    await second.page.screenshot({path:path.join(output,'platform-shared-appearance-dark.png')})
    await second.page.emulateMedia({colorScheme:'dark'})
    await second.page.getByRole('button',{name:'亮色',exact:true}).click()
    await settled(second.page,'light','亮色')
    await second.page.waitForFunction(()=>document.querySelector('.mobile-appearance-mode')?.getAttribute('aria-busy')==='false')
    assert.equal(preference.saved,'light')
    await workspace.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await settled(workspace,'light','亮色')
    await workspace.getByRole('button',{name:'跟随系统',exact:true}).click()
    await workspace.waitForFunction(()=>document.querySelector('.mobile-appearance-mode')?.getAttribute('aria-busy')==='false')
    assert.equal(preference.saved,'auto')
    await workspace.emulateMedia({colorScheme:'dark'})
    await settled(workspace,'dark','跟随系统')
    await workspace.emulateMedia({colorScheme:'light'})
    await settled(workspace,'light','跟随系统')
    assert.deepEqual(preference.writes,[
      {app:'workspace',value:'dark'}, {app:'platform',value:'light'}, {app:'workspace',value:'auto'}
    ])
    console.log('checked Workspace ⇄ Platform appearance across origins; manual light/dark + follow system')
  } finally { await workspace.close(); await second?.page.close() }
}

async function main() {
  fs.mkdirSync(output, {recursive:true})
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge'})
  const reports = {}
  try {
    if (process.env.APPEARANCE_ONLY) { await inspectAppearance(browser); return }
    for (const t of (process.env.MATERIAL_ONLY ? [] : tests)) {
      reports[t.name] = {}
      for (const app of ['workspace','platform']) {
        const {page} = await pageFor(browser, app, t)
        const m = reports[t.name][app] = await metrics(page)
        if (!process.env.BASELINE) {
          assert(await page.evaluate(()=>document.documentElement.scrollWidth <= document.documentElement.clientWidth),'no page horizontal overflow')
          assert.equal(await page.locator('.login-page').evaluate((el,p)=>el.classList.contains('login-page--'+p),t.preset),true,'selected preset applied')
          const options = page.getByRole('button',{name:'使用微信登录'})
          assert.equal(await options.isEnabled(),!t.providersDisabled,'provider state reflects actual callback availability')
          same(m.art.y,m.stage.y,app+' art top')
          same(m.art.x+m.art.w,m.stage.x+m.stage.w,app+' art right')
          if(t.name==='desktop-dark') {
            const shells=await page.evaluate(()=>[document.documentElement,document.body,document.querySelector('uni-page-body')]
              .filter(Boolean).map(el=>getComputedStyle(el).backgroundColor))
            for(const color of shells) assert(/^rgb\(/.test(color) && Math.max(...color.match(/\d+/g).slice(0,3).map(Number))<=40, 'wide dark gutter: '+color)
          }
          assert.equal(await page.locator('.login-page__backdrop').evaluate(el=>!!el.querySelector('img')?.complete && el.querySelector('img').naturalWidth>0), true)
          for(const key of ['login','clearOrEye','provider']) { assert(m[key].w>=44 && m[key].h>=44, app+' touch target '+key) }
          assert(m.login.h>=50 && m.field.h>=50, app+' field and CTA sizes')
          same(m.providerTile.radius,m.providerTile.controlRadius,app+' shared provider radius')
          assert(m.providerTile.radius < m.providerTile.w / 2, app+' provider tile must not be circular')
          if(t.forcedColors !== 'active') {
            assert(contrast(m.title.fg,m.stage.bg)>=4.5,'heading contrast')
            assert(contrast(m.label.fg,m.stage.bg)>=4.5,'label contrast')
            assert(contrast(m.input.fg,m.field.bg)>=4.5,'input contrast on raised surface')
            assert(contrast(m.recover.fg,m.stage.bg)>=4.5,'recovery link contrast')
            assert(contrast(m.loginText.fg,m.login.bg)>=4.5,'CTA contrast')
            assert(contrast(m.providerGlyph.bg,m.providerTile.bg)>=4.5,'provider tint contrast')
            assert(contrast(m.field.line,m.stage.bg)>=3,'field boundary contrast')
          }
        }
        await page.screenshot({path:path.join(output,app+'-'+t.name+'.png'),fullPage:t.zoom || t.name==='landscape'})
        await page.close()
      }
      if (!process.env.BASELINE) {
        const a=reports[t.name].workspace,b=reports[t.name].platform
        for(const key of ['title','field','label','remember','recover','login','loginText','register','provider','providerLabel','providerTitle']) {
          for(const prop of ['y','h','size']) same(a[key][prop],b[key][prop],t.name+' '+key+' '+prop)
        }
      }
      console.log('checked',t.name)
    }
    if (!process.env.BASELINE && !process.env.MATERIAL_ONLY) for(const app of ['workspace','platform']) for(const scheme of ['light','dark']) {
      const {page,releaseAuth,credentialRequests}=await pageFor(browser,app,{width:393,height:852,preset:'forest',colorScheme:scheme,holdAuth:true})
      const account=page.getByRole('textbox',{name:'平台账号',exact:true})
      const secret=page.locator('input[name=password]')
      await account.fill('visual-test@example.test')
      await secret.fill('OnlyASyntheticValue5!')
      await page.getByRole('button',{name:'显示密码'}).click()
      assert.equal(await secret.getAttribute('type'),'text')
      await page.getByRole('button',{name:'登录',exact:true}).click()
      const busy=page.getByRole('button',{name:'登录中…',exact:true})
      await busy.waitFor()
      assert.equal(await secret.getAttribute('type'),'password','hide revealed password as soon as submit starts')
      assert.equal(await busy.getAttribute('aria-busy'),'true')
      assert.equal(await busy.isEnabled(),false)
      const style=await busy.evaluate(el=>{
        const css=getComputedStyle(el), label=getComputedStyle(el.querySelector('.login-form__workbench-submit-label'))
        return {opacity:css.opacity,fill:css.backgroundColor,ink:label.color}
      })
      assert.equal(style.opacity,'1')
      if(scheme==='light' || scheme==='dark') assert(contrast(style.ink,style.fill)>=4.5,'loading CTA retains readable contrast')
      for(const control of ['记住账号','忘记密码？','立即注册']) {
        const item=page.getByRole(control==='记住账号'?'checkbox':'button',{name:control,exact:true})
        assert.equal(await item.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)',control+' disability does not add a block')
      }
      await page.screenshot({path:path.join(output,app+'-busy-'+scheme+'.png')})
      releaseAuth()
      await page.getByRole('button',{name:'登录',exact:true}).waitFor()
      assert.equal(credentialRequests(),1)
      assert.equal(await secret.getAttribute('type'),'password','failed requests must not reveal a password')
      await page.close()
      console.log('checked loading privacy, secondary controls and contrast:',app,scheme)
    }
    if (!process.env.BASELINE && !process.env.MATERIAL_ONLY) for(const app of ['workspace','platform']) {
      const {page,credentialRequests}=await pageFor(browser,app,{width:320,height:640,preset:'indigo',long:true,zoom:true})
      await page.screenshot({path:path.join(output,app+'-long-brand.png'),fullPage:true})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320)
      const user=page.getByRole('textbox',{name:'平台账号',exact:true})
      const secret=page.locator('input[name=password]')
      await page.getByRole('button',{name:'登录',exact:true}).click()
      await page.getByText('请输入平台账号',{exact:true}).waitFor()
      assert.equal(credentialRequests(),0)
      await user.fill('isolated-login@example.test')
      await page.getByRole('button',{name:'清除账号'}).click()
      await page.waitForFunction(() => document.querySelector('input[name=username]').value === '')
      await secret.fill('OnlyAnIsolatedFixture!9')
      const reveal=page.getByRole('button',{name:'显示密码'})
      await reveal.focus()
      await page.keyboard.press('Space')
      assert.equal(await secret.getAttribute('type'),'text')
      await page.getByRole('button',{name:'隐藏密码'}).press('Enter')
      assert.equal(await secret.getAttribute('type'),'password')
      assert.equal(credentialRequests(),0)
      await page.getByRole('button',{name:'忘记密码？'}).click()
      await page.getByRole('heading',{name:/找回密码/}).waitFor()
      await page.screenshot({path:path.join(output,app+'-recovery.png'),fullPage:true})
      await page.getByRole('button',{name:'返回登录'}).click()
      await page.getByRole('heading',{name:title[app]}).waitFor()
      await page.getByRole('button',{name:'立即注册'}).click()
      await page.getByRole('heading',{name:/注册/}).waitFor()
      await page.screenshot({path:path.join(output,app+'-registration.png'),fullPage:true})
      await page.getByRole('button',{name:'返回登录'}).click()
      await page.getByRole('heading',{name:title[app]}).waitFor()
      assert.equal(credentialRequests(),0)
      console.log('checked keyboard, validation, cleared account, long brand, recovery and registration:',app)
      await page.close()
    }
    if (!process.env.BASELINE) await inspectMaterial(browser)
  } finally {
    fs.writeFileSync(path.join(output,'metrics.json'),JSON.stringify(reports,null,2))
    await browser.close()
  }
}
main().catch(e=>{ console.error(e);process.exitCode=1 })
