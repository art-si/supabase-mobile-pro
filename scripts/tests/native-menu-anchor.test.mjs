import { coreSource } from '../mobile-core-source.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
import * as vue from 'vue'
import { glassScript } from './glass-platform.mjs'

const script = name => coreSource('components/' + name + '.vue')
  .split('<script setup lang="ts">')[1].split('</script>')[0]
const sheet = script('MobileBottomSheet')
const typeahead = coreSource('select-typeahead.ts')
const anchor = sheet.slice(sheet.indexOf('type NativeMenuBox'), sheet.indexOf('function animateMenu('))
function compile(source, platform, expose, params) {
  const program = glassScript(source, platform) + '\nexport { ' + expose + ' }'
  const compilerOptions = { module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022 }
  const { outputText } = ts.transpileModule(program, { compilerOptions })
  const setup = Function('exports', ...params, outputText)
  return env => {
    const api = {}
    setup(api, ...params.map(key => env[key]))
    return api
  }
}

for (const platform of ['APP_ANDROID','APP_HARMONY']) {
  const optionReload = compile(coreSource('option-reload.ts'), platform, 'useOptionReload', ['require'])({require:() => vue})
  const selectSearch = compile(typeahead, platform, 'glassSelectResults', [])({})
  const locate = compile(anchor, platform, 'nativeAnchor,bridgeStyle,nativePanelFill', [
    'computed','ref','uni','systemInsets','props','equalColumnGap','popupGap','nativeVisible',
    'controlGlass','getCurrentInstance','animateSheet','bridgeHeight','bridgeTop',
  ])
  const mount = compile(script('MobileGlassMenu'), platform,
    'open,layers,placement,compact,sheetSurface,menuHeight,choose,closeLayer,afterLeave,grouped,groupAnchor,groupStyle,rowStyle', [
      'require','defineProps','defineEmits','defineModel',
    ])
  const city = compile(script('MobileSelect'), platform,
    'open,anchoredSearch,anchorMenu,searchDrawer,optionHeight,filterQuery,keyboardHeight,choices,sheetTrigger,fitSearchKeyboard', [
      'require','defineProps','defineEmits','defineModel','defineOptions','withDefaults',
    ])
  function panel({ rect = {}, props = {}, menu, tokens = {}, screen = {}, glass = true, motion = true } = {}) {
    const trigger = { left:40, top:120, width:160, height:48, ...rect }
    return locate({
      computed:vue.computed, ref:vue.ref, nativeVisible:vue.ref(true), controlGlass:vue.ref(glass),
      animateSheet:vue.ref(motion), systemInsets:vue.ref(tokens), getCurrentInstance:() => ({ uid:7 }),
      props:{ anchored:true, triggerId:'box', opening:menu ? 'grow' : 'stretch', bodyHeight:132,
        menuPlacement:menu && { width:176, inset:6, ...menu }, ...props },
      equalColumnGap:() => 12, popupGap:6, bridgeHeight:34, bridgeTop:(top, size, above, gap) => above ? top + size + gap - 24 : top - gap - 10,
      uni:{
        getElementById:id => id === 'gone' ? null : { getBoundingClientRect() {
          if (id === 'detached') throw new Error('unmounted')
          return trigger
        } },
        getWindowInfo:() => ({ windowWidth:393, windowHeight:800, ...screen }),
      },
    })
  }
  const box = options => panel(options).nativeAnchor.value

  test(platform + ' short selects retain field width, flip vertically and respect both safe edges', () => {
    const below = panel()
    assert.equal(below.nativeAnchor.value.left, 40)
    assert.equal(below.nativeAnchor.value.width, 160)
    assert.equal(below.nativeAnchor.value.top, 174)
    assert.equal(below.bridgeStyle.value.width, '168px')
    assert.equal(below.nativePanelFill.value, '#ffffff')
    const above = panel({ rect:{ top:580, left:220 }, screen:{ safeAreaInsets:{ bottom:60, right:24 } },
      tokens:{ '--mobile-glass-track':'#34353b' } })
    assert.equal(above.nativeAnchor.value.above, true)
    assert.equal(above.nativeAnchor.value.top, 438)
    assert.equal(above.nativeAnchor.value.left, 201)
    assert.equal(above.bridgeStyle.value, undefined)
    assert.equal(above.nativePanelFill.value, '#333333')
    assert.equal(panel({ motion:false }).bridgeStyle.value, undefined)
    assert.equal(box({ rect:{ left:4 }, tokens:{ '--mobile-safe-left':'32px' } }).left, 40)
    const second = box({ props:{ anchorTouch:{ x:350, y:240 } } })
    assert.equal(second.left, 202.5)
    assert.equal(second.top, 278)
    assert.equal(box({ props:{ anchorTouch:{ x:195, y:138 } } }).left, 40)
  })

  test(platform + ' short native selects fit codes and group headings before the first measurement', t => {
    const scope = vue.effectScope()
    t.after(() => scope.stop())
    const settings = vue.reactive({ anchored:true, compactRows:false, clearable:false,
      options:Array.from({length:3}, (_,i) => ({ id:String(i), name:'项目 ' + i, secondaryLabel:'PJ-' + i })) })
    const select = scope.run(() => city({
      require:name => name === 'vue' ? { ...vue, getCurrentInstance:() => ({ uid:25 }) } :
        name === '../display-settings' ? { useControlGlass:() => vue.ref(true) } :
        name === '../option-reload' ? optionReload :
        name === '../select-typeahead' ? selectSearch :
        name === '../search-terms' ? { searchTerms:() => undefined } : {},
      defineProps:() => settings, defineEmits:() => () => {}, defineModel:() => vue.ref(''),
      defineOptions(){}, withDefaults:value => value,
    }))
    assert.equal(select.anchorMenu.value, true)
    assert.equal(select.optionHeight.value, 180)
    settings.options[0].secondaryLabel = ''
    assert.equal(select.optionHeight.value, 168)
    settings.compactRows = true
    assert.equal(select.optionHeight.value, 164)
    settings.options.forEach(row => { row.group = '分摊项目' })
    assert.equal(select.optionHeight.value, 200)
    settings.options = Array.from({length:8}, (_,i) => ({ id:String(i), name:'部门', secondaryLabel:String(i) }))
    assert.equal(select.optionHeight.value, 364)
  })

  test(platform + ' unsafe or unavailable geometry leaves the ordinary sheet in charge', () => {
    for (const props of [
      { triggerId:'gone' }, { triggerId:'detached' }, { anchored:false }, { keyboardHeight:285 },
      { material:'solid' }, { picker:true }, { fullscreen:true }, { tall:true }, { opening:'grow' },
    ]) assert.equal(box({ props }), null, JSON.stringify(props))
    for (const rect of [{ top:NaN }, { height:0 }, { width:43 }, { width:385 }, { top:804 }])
      assert.equal(box({ rect }), null, JSON.stringify(rect))
    assert.equal(box({ glass:false }), null)
    assert.equal(box({ tokens:{ '--mobile-type-input':'20px' } }), null)
    assert.equal(box({ tokens:{ '--mobile-window-height':'800px' }, screen:{ windowHeight:520 } }), null)
    assert.equal(box({ rect:{ top:140 }, screen:{ windowHeight:344 } }), null)
    assert.equal(box({ menu:{}, props:{ keyboardHeight:200 } }), null)
    assert.equal(box({ menu:{}, props:{ bodyHeight:732 } }), null)
    assert.equal(box({ menu:{ branch:true }, screen:{ windowWidth:280 } }), null)
  })

  test(platform + ' city list reserves its toolbar, flips only when it fits, and yields to the on-screen keyboard', t => {
    t.mock.timers.enable({ apis:['setTimeout'] })
    const props = { anchoredSearch:true, bodyHeight:364 }
    const rect = { left:68, width:256, top:248 }
    const menu = box({props,rect})
    assert.equal(menu.top,308)
    assert.equal(menu.gap,12)
    assert.equal(panel({props,rect}).bridgeStyle.value.top,'286px')
    assert.equal(menu.searchHeight,294)
    assert.equal(menu.size,347)
    assert.equal(box({props,rect:{...rect,top:620}}).top,261)
    const empty = box({props:{ ...props, bodyHeight:74 },rect:{...rect,top:620}})
    assert.equal(empty.top,261)
    assert.equal(empty.searchHeight,74)
    assert.equal(box({props,rect:{...rect,top:369}}).top,429)
    assert.equal(box({props,rect:{...rect,top:370}}),null)
    assert.equal(box({props,rect:{...rect,width:152}}),null)
    assert.equal(box({props,rect,screen:{windowHeight:690,safeAreaInsets:{bottom:27}}}).top,308)
    assert.equal(box({props,rect,screen:{windowHeight:690,safeAreaInsets:{bottom:28}}}),null)
    assert.equal(box({props:{...props,keyboardHeight:244},rect}),null)
    const scope = vue.effectScope()
    t.after(()=>scope.stop())
    const glass = vue.ref(true)
    const settings = vue.reactive({ anchored:true, compactRows:true, searchPlaceholder:'Search cities',
      options:Array.from({length:13},(_,i)=>({id:String(i),name:'City '+i})), clearable:false })
    const select = scope.run(()=>city({
      require:name=>name === 'vue' ? { ...vue,getCurrentInstance:()=>({uid:24}) } :
        name === '../display-settings' ? { useControlGlass:()=>glass } :
        name === '../option-reload' ? optionReload :
        name === '../select-typeahead' ? selectSearch :
        name === '../search-terms' ? { searchTerms:q=>q && (label=>label.includes(q)) } : {},
      defineProps:()=>settings, defineEmits:()=>()=>{}, defineModel:()=>vue.ref(''),
      defineOptions(){}, withDefaults:value=>value,
    }))
    select.open()
    assert.equal(select.anchoredSearch.value,true)
    assert.equal(select.searchDrawer.value,false)
    assert.equal(select.optionHeight.value,294)
    const anchor = select.sheetTrigger.value
    assert.equal(anchor,'mobile-select-anchor-24')
    select.fitSearchKeyboard(244)
    select.filterQuery.value = 'City 12'
    assert.equal(select.choices.value.length,1)
    assert.equal(select.optionHeight.value,364)
    assert.equal(select.sheetTrigger.value,anchor)
    select.fitSearchKeyboard(0)
    t.mock.timers.tick(100)
    assert.equal(select.keyboardHeight.value,244)
    select.fitSearchKeyboard(260)
    t.mock.timers.tick(140)
    assert.equal(select.keyboardHeight.value,260)
    select.fitSearchKeyboard(0)
    t.mock.timers.tick(200)
    assert.equal(select.keyboardHeight.value,0)
    assert.equal(select.filterQuery.value,'City 12')
    assert.equal(select.optionHeight.value,46)
    assert.deepEqual(select.choices.value[0].match, {before:'',hit:'City 12',after:''})
    select.filterQuery.value = 'missing'
    assert.equal(select.optionHeight.value,74)
    settings.compactRows = false
    assert.equal(select.anchorMenu.value,false)
    assert.equal(select.searchDrawer.value,true)
    select.fitSearchKeyboard(280)
    assert.equal(select.searchDrawer.value,true)
    select.filterQuery.value = ''
    assert.equal(select.searchDrawer.value,true)
    select.fitSearchKeyboard(0)
    assert.equal(select.keyboardHeight.value,0)
    // Expense items have no explicit search placeholder. The ninth option
    // switches an anchored trigger to a searchable drawer.
    settings.searchPlaceholder = undefined
    settings.options = settings.options.slice(0,9)
    assert.equal(select.searchDrawer.value,true)
    settings.options = settings.options.slice(0,8)
    assert.equal(select.searchDrawer.value,false)
    assert.equal(select.anchorMenu.value,true)
    settings.searchPlaceholder = 'Search cities'
    settings.compactRows = true
    settings.anchored = undefined
    assert.equal(select.anchorMenu.value,false)
    assert.equal(select.searchDrawer.value,true)
    settings.anchored = true
    glass.value = false
    assert.equal(select.anchorMenu.value,false)
    assert.equal(select.searchDrawer.value,false)
  })

  test(platform + ' menu direction, end alignment, centered dropdown and popover follow the trigger', () => {
    const rect = { top:300, left:220, width:48 }
    assert.equal(box({ rect, menu:{ side:'top' } }).top, 160)
    assert.equal(box({ rect, menu:{ side:'bottom' } }).top, 356)
    assert.equal(box({ rect, menu:{ side:'right' } }).left, 36)
    assert.equal(box({ rect:{ ...rect, left:60 }, menu:{ side:'right' } }).left, 116)
    const aligned = box({ rect, menu:{ align:'end', width:224 } })
    assert.equal(aligned.left, 44)
    assert.equal(aligned.width, 224)
    const morph = { opening:'morph' }
    assert.equal(box({ rect, menu:{}, props:morph }).top, 258)
    const more = { top:300, left:304, width:40, height:40 }
    assert.equal(box({ rect:more, menu:{ align:'end' } }).left, 168)
    assert.equal(box({ rect:more, menu:{}, props:morph }).top, 254)
    assert.equal(box({ rect:more }), null)
    const popover = box({ rect, menu:{ popover:true, width:288 }, props:morph })
    assert.equal(popover.top, 238)
    assert.equal(popover.size, 172)
    assert.equal(popover.left, 89)
    assert.equal(box({ rect:{ ...rect, top:24 }, menu:{}, props:morph,
      screen:{ safeAreaInsets:{ top:66 } } }).top, 74)
  })

  test(platform + ' compact groups and submenus keep separate return layers and share the available width', t => {
    const scope = vue.effectScope()
    t.after(() => scope.stop())
    const move = { id:'move', label:'Move', children:[{ id:'archive', label:'Archive' }] }
    const items = [{ id:'one', group:'Show' }, { id:'two' }, { id:'three', group:'Sort' },
      { id:'four' }, move, { id:'delete', destructive:true }]
    const props = vue.reactive({ triggerId:'more', mode:'menu', compactRows:true, items })
    const menu = scope.run(() => mount({
      require:name => name === 'vue' ? { ...vue, useSlots:() => ({}), onBeforeUnmount() {},
        inject:key => key==='mobile-glass-toolbar' ? true : null } :
        name === '../display-settings' ? { useControlGlass:()=>vue.ref(true) } : {},
      defineProps:() => props, defineEmits:() => () => {}, defineModel:() => vue.ref(true),
    }))
    assert.equal(menu.sheetSurface.value, false)
    assert.equal(menu.groupAnchor.value,undefined)
    props.iconOnly=true
    assert.equal(menu.grouped.value,true)
    assert.equal(menu.groupAnchor.value,'more-group')
    assert.equal(menu.groupStyle.value.backdropFilter,'blur(12px)')
    assert.equal(menu.layers.value[0].anchor,'more')
    const toolbarRect = { left:250, top:300, width:54, height:42 }
    const toolbarMenu = box({rect:toolbarRect,menu:{align:'end'}})
    assert.equal(toolbarMenu.left+toolbarMenu.width,304)
    assert.equal(toolbarMenu.top,350)
    const dropdown = box({rect:toolbarRect,menu:{},props:{opening:'morph'}})
    assert.equal(dropdown.left+dropdown.width/2,277)
    assert.equal(dropdown.top+dropdown.size/2,321)
    props.iconOnly=false
    assert.equal(menu.groupAnchor.value,undefined)
    assert.equal(menu.menuHeight(items), 326)
    assert.equal(menu.rowStyle(4,0,move)?.backgroundColor, undefined)
    menu.choose(move,0)
    assert.equal(menu.rowStyle(4,0,move).backgroundColor,'rgba(17,31,47,.1)')
    assert.equal(menu.rowStyle(4,0,{ ...move, disabled:true })?.backgroundColor, undefined)
    assert.equal(menu.rowStyle(4,1,move)?.backgroundColor, undefined)
    assert.equal(menu.layers.value[1].anchor, 'more-branch-0-4')
    const [parent, child] = menu.placement.value
    assert.equal(parent.expanded, true)
    for (const windowWidth of [320, 375, 393, 430]) {
      const screen = { windowWidth }
      const root = box({ menu:parent, screen, rect:{ left:windowWidth / 2 - 24, width:48 } })
      const sub = box({ menu:child, screen, rect:{ left:root.left + 6, width:root.width - 12, top:280 } })
      assert.equal(sub.top, 274)
      assert.equal(sub.left, root.left + root.width + 8)
      assert.ok(root.left >= 8 && sub.left + sub.width <= windowWidth - 8)
    }
    const left = box({ menu:child, rect:{ left:207, width:164 } })
    assert.equal(left.left, 17)
    menu.closeLayer(1)
    menu.afterLeave(1)
    assert.equal(menu.rowStyle(4,0,move)?.backgroundColor, undefined)
    assert.equal(menu.open.value, true)
    assert.equal(menu.layers.value.length, 1)
    assert.equal(menu.placement.value[0].expanded, false)
    props.compactRows = false
    assert.equal(menu.menuHeight(items), 350)
    props.mode = 'sheet'
    assert.equal(menu.sheetSurface.value, true)
    assert.equal(menu.menuHeight(items), undefined)
    props.mode = 'popover'
    props.compactRows = true
    props.items = items.slice(0,3)
    props.description = 'We will send one notification, then leave you alone.'
    assert.equal(menu.compact.value, false)
    assert.equal(menu.menuHeight(props.items), 222)
    props.mode = 'menu'
    props.items = [...items, ...items]
    assert.equal(menu.sheetSurface.value, true)
  })
}
