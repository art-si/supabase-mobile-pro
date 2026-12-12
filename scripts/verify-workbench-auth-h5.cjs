const assert = require('node:assert/strict')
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

async function main() {
  fs.mkdirSync(output, {recursive:true})
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'msedge'})
  const reports = {}
  try {
    for (const t of tests) {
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
    if (!process.env.BASELINE) for(const app of ['workspace','platform']) for(const scheme of ['light','dark']) {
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
    if (!process.env.BASELINE) for(const app of ['workspace','platform']) {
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
  } finally {
    fs.writeFileSync(path.join(output,'metrics.json'),JSON.stringify(reports,null,2))
    await browser.close()
  }
}
main().catch(e=>{ console.error(e);process.exitCode=1 })
