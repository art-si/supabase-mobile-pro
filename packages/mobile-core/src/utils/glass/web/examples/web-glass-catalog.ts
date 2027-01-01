// Adapted from LiquidGlass-Vue 0.11.0, src/site/ComponentDemo.vue and examples.
// MIT, see vendor/liquid-glass/LICENSE.vue.txt. Keep the native DOM in the kit.
import { defineComponent, ref, type Ref } from 'vue'
import {
  h, type VNodeChild, GlassActionButton, GlassBadge, GlassButton, GlassButtonGroup, GlassCarousel,
  GlassCard, reactCard, GlassCheckbox, GlassDateReel, GlassDialog, GlassDropdownMenu,
  GlassInput, GlassMenu, GlassMenuTrigger, GlassMenuContent, GlassMenuItem, GlassMenuSeparator,
  GlassPopover, GlassRadioGroup, GlassSearch, GlassSelect, GlassSheet, GlassSlideToConfirm, GlassSlider,
  GlassSwipeList, GlassSwitch, GlassTabs, GlassTabBar, GlassThinkingOrbs, GlassToaster,
  GlassAccordion, createToaster,
} from '../web-glass-vue'
import MobileAction from '../../../../components/actions/MobileAction/index.vue'
import { changeWithSweep } from '../../../../composables/glass/glass-sweep'

import { swipeOptions as mail } from '../../models/glass-swipe-examples'

const options = (...items: string[]) => items.map(label => ({ value: label, label }))
const model = <T>(value: Ref<T>) => ({
  modelValue: value.value,
  'onUpdate:modelValue': (next: T | null | undefined) => { if (next != null) value.value = next },
})
const groups = options('展示', '表单', '操作', '反馈')
const icon = (path: string, size = 20) => h('svg', {
  width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, fill: 'none',
  stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
}, [h('path', { d: path })])
const glyphs = [
  'M3 10L12 2L21 10V21H15V14H9V21H3Z',
  'M22 12A10 10 0 1 1 2 12A10 10 0 0 1 22 12ZM16 8L13 13L8 16L11 11Z',
  'M5 21V4Q5 3 7 3H17Q19 3 19 4V21L12 16Z',
  'M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8ZM4 21Q4 15 12 15T20 21',
]
const slides = [
  { id: 'blue', label: '潮汐蓝', color: '#092f52', light: '#45e6e2' },
  { id: 'violet', label: '极光紫', color: '#231348', light: '#cda8ff' },
  { id: 'amber', label: '落日橙', color: '#522333', light: '#ffc67c' },
  { id: 'green', label: '森林绿', color: '#143b32', light: '#94dcb0' },
]
const section = (id: string, title: string, content: VNodeChild) =>
  h('section', { key: id, class: 'lg-example', 'data-demo': id }, [
    h('header', [h('strong', title), h('code', id)]),
    h('div', { class: 'lg-stage', 'data-glass-snapshot-root': 'isolated' }, [
      h('div', { class: 'lg-backdrop', 'aria-hidden': true }),
      h('div', { class: 'lg-content' }, [content]),
    ]),
  ])
const simple = (label: string, onClick: () => void) => h(GlassButton, { onClick }, () => label)
const resetLink = (onClick: () => void) => h(MobileAction, { variant: 'link', onClick }, () => '还原演示')

export default defineComponent({
  name: 'MobileGlassCatalog',
  setup() {
    const group = ref('展示'), page = ref(2), open = ref<string[]>([])
    const sheet = ref(false), dialog = ref(false), popover = ref(false)
    const snap = ref(.6), checked = ref(false), enabled = ref(true), amount = ref(68)
    const repeat = ref<string | null>('all')
    const email = ref(''), query = ref(''), selected = ref('夜色'), date = ref('2026-12-10')
    const saved = ref(false), tab = ref('周'), nav = ref('首页')
    const picked = ref(''), menu = ref(''), dropdown = ref(''), alt = ref(false)
    const inbox = ref(mail.slice()), toaster = createToaster()
    const reset = (state: Ref<boolean>, render: () => VNodeChild) => [
      h('div', { key: state === done ? saveKey.value : slideKey.value, style: { width: '100%', display: 'grid', justifyItems: 'center' } }, [render()]),
      state.value && resetLink(() => {
        state.value = false
        if (state === done) saveKey.value++
        else slideKey.value++
      }),
    ]
    const saveKey = ref(0), slideKey = ref(0)
    const done = ref(false), unlocked = ref(false)
    const display = () => [
      section('GlassCard', '玻璃卡片', h(GlassCard, { ...reactCard,
        class: 'lg-weather', live: true, role: 'group', 'aria-label': '控件分类',
      }, () => [
        h('strong', '控件分类'), h('span', { class: 'lg-degrees' }, String(groups.length)),
        h('span', groups.map(item => item.label).join(' · ')),
      ])),
      section('GlassCheckbox', '圆形复选框', checkbox()),
      section('GlassSheet', '底部抽屉', openDrawer()),
      section('GlassCarousel', '轮播', h(GlassCarousel, { ...model(page), items: slides, label: '渐变色轮播', loop: true, bend: true,
        labels: { previous: '上一张', next: '下一张', pages: '选择幻灯片', page: '幻灯片', play: '播放轮播', pause: '暂停轮播' },
      }, { default: ({ item }: {item: typeof slides[number]}) => h('div', {
        style: { background: 'radial-gradient(ellipse at 76% 9%, ' + item.light + ', transparent 68%), ' + item.color,
          color: 'white', padding: '114px 18px 18px', fontWeight: 600 },
      }, item.label) })),
      section('GlassBadge', '徽标', h(GlassCard, { ...reactCard, class: 'lg-news' }, () => [
        h(GlassBadge, { text: '新功能', style: { position: 'absolute', top: '-10px', right: '-6px', background: '#1d6dcd' } }),
        h('strong', '十二月更新'), h('p', '滑杆、开关和复选框已加入组件库。'),
      ])),
      section('GlassPopover', '气泡弹层', h(GlassPopover, { ...model(popover), label: '材质说明', trigger: '查看材质' },
        () => h('div', { style: { maxWidth: '200px' } }, [h('strong', '透明玻璃'), h('p', '微微磨砂，保留背景的层次。')]))),
      section('GlassAccordion', '折叠面板', h(GlassAccordion, { ...model(open),
        labels: { previous: '上一项', next: '下一项', close: '关闭回答' }, items: [
        { value: 'motion', title: '动态折射', content: '玻璃边缘会折弯光线。' },
        { value: 'style', title: '自定义样式', content: '用 CSS 变量调整颜色。' },
      ] })),
    ]
    const checkbox = () => h(GlassCheckbox, { ...model(checked), shape: 'circle', label: '记住此设备' })
    const openDrawer = () => simple('打开抽屉', () => { snap.value = .6; sheet.value = true })
    const form = () => [
      section('GlassInput', '输入框', h(GlassInput, { ...model(email), label: '电子邮箱', placeholder: 'name@example.com',
        type: 'email', clearLabel: '清空', error: email.value && !email.value.includes('@') ? '请包含 @ 符号' : '' })),
      section('GlassSearch', '搜索框', h(GlassSearch, { ...model(query), label: '搜索组件', placeholder: '试试输入「玻璃」',
        empty: '没有找到匹配项', layers: [
          { value: 'components', label: '组件', icon: () => icon(glyphs[0]), items: options('玻璃按钮', '玻璃卡片', '分段切换') },
          { value: 'guide', label: '指南', icon: () => icon(glyphs[2]), items: options('玻璃材质', '快速开始') },
        ] })),
      section('GlassSelect', '下拉选择', h(GlassSelect, { ...model(selected), label: '显示主题', options: options('夜色', '日光', '跟随系统') })),
      section('GlassSlider', '滑杆', h(GlassSlider, { ...model(amount), label: '折射强度' })),
      section('GlassSwitch', '开关', h('div', { class: 'lg-switch' }, [
        icon('M2 10V14M6 6V18M10 3V21M14 8V16M18 5V19M22 10V14'), h(GlassSwitch, { ...model(enabled), label: '环境光' }),
      ])),
      section('GlassCheckbox', '圆形复选框', checkbox()),
      section('GlassRadioGroup', '单选组', h(GlassRadioGroup, {
        ...model(repeat), orientation: 'horizontal', label: '循环播放',
        options: [{ value: 'off', label: '关闭' }, { value: 'all', label: '列表' }],
      })),
      section('GlassDateReel', '日期滚轮', h(GlassDateReel, { ...model(date), mode: 'date', label: '到访日期', locale: 'zh-CN', startYear: 2020, endYear: 2040 })),
    ]
    const actions = () => [
      section('GlassButton', '玻璃按钮', h(GlassButton, { onClick: () => { saved.value = !saved.value } }, () => [
        icon('M10 3L12 10L19 12L12 14L10 21L8 14L1 12L8 10ZM19 2V8M16 5H22', 17),
        saved.value ? '已点亮' : '点亮灵感', !saved.value && icon('M6 18L18 6M7 6H18V17', 15),
      ])),
      section('GlassActionButton', '操作按钮', reset(done, () => h(GlassActionButton, { label: '提交更改',
        pendingLabel: '正在提交', successLabel: '已完成', action: () => new Promise<void>(resolve => setTimeout(resolve, 700)),
        onSuccess: () => { done.value = true } }))),
      section('GlassButtonGroup', '按钮组', [h(GlassButtonGroup, { label: '编辑工具栏', options: options('撤销', '重做', '复制'),
        onSelect: value => { picked.value = value } }), picked.value && '已选择 ' + picked.value]),
      section('GlassTabBar', '底部导航', h(GlassTabBar, { ...model(nav), inline: true, items: options('首页', '发现', '收藏', '我的'),
        label: '主导航', tint: .5, blur: 3.5, style: '--bar-active:light-dark(#0270f5,#8bc6ff)' },
      { icon: ({ index }: { index: number }) => icon(glyphs[index], 22) })),
      section('GlassTabs', '分段切换', [h(GlassTabs, { ...model(tab), options: options('日', '周', '月'), label: '时间范围' }),
        h('span', { class: 'lg-state' }, '当前视图 · ' + tab.value)]),
      section('GlassSlideToConfirm', '滑动确认', reset(unlocked, () => h(GlassSlideToConfirm, {
        label: '滑动解锁', successLabel: '已确认', onConfirm: () => { unlocked.value = true },
      }))),
      section('GlassSwipeList', '滑动列表', [
        h(GlassSwipeList, { items: inbox.value, openLabel: '显示操作', closeLabel: '隐藏操作', exitAnimation: 'liquid',
          actions: [{ id: 'archive', label: '归档', tint: .18, radius: 22 }, { id: 'clear', label: '清除', material: 'clear', color: '#ee9aa8', tint: .22, radius: 14 }],
          onAction(_action, entry) { inbox.value = inbox.value.filter(m => m.id !== entry.id) },
        }), inbox.value.length < mail.length && resetLink(() => { inbox.value = mail.slice() }),
      ]),
      section('GlassDropdownMenu', '下拉菜单', [
        h(GlassDropdownMenu, { items: options('分享链接', '添加收藏', '创建副本'), label: '更多操作', onSelect: value => { dropdown.value = value } }),
        dropdown.value && '已选择 ' + dropdown.value,
      ]),
      section('GlassMenu', '菜单', [
        h(GlassMenu, {}, () => [h(GlassMenuTrigger, { 'aria-label': '更多操作', class: 'w-12 px-0' }, () => icon('M5 12H5.1M12 12H12.1M19 12H19.1')),
          h(GlassMenuContent, { align: 'center' }, () => ['保存到资料库', '分享', '', '删除'].map(label => label
            ? h(GlassMenuItem, { destructive: label === '删除', onSelect: () => { menu.value = label } }, () => label) : h(GlassMenuSeparator)))]),
        menu.value && '已选择 ' + menu.value,
      ]),
    ]
    const feedback = () => [
      section('GlassThinkingOrbs', '思考动效', h(GlassThinkingOrbs, { size: 44, label: '正在思考…' })),
      section('GlassSheet', '底部抽屉', openDrawer()),
      section('GlassDialog', '对话框', simple('打开对话框', () => { dialog.value = true })),
      section('GlassToaster', '轻提示', simple('显示提示', () => toaster.success('已保存', { description: '你的更改已同步。' }))),
      section('sweepPage', '页面转场', [
        h(GlassButton, { id: 'lg-catalog-sweep', onClick: () => { void changeWithSweep('lg-catalog-sweep', () => { alt.value = !alt.value }, 'center') } }, () => '切换场景'),
        h('span', { class: 'lg-state' }, alt.value ? '场景二 · 黎明' : '场景一 · 夜色'),
      ]),
    ]
    const examples = [display, form, actions, feedback]
    return () => h('div', { class: 'mobile-vue-example lg-catalog' }, [
      h(GlassTabs, { ...model(group), options: groups, label: '官方示例分类' }),
      ...examples[groups.findIndex(item => item.value === group.value)](),
      h(GlassSheet, { ...model(sheet), title: '底部抽屉', closeLabel: '关闭', handleLabel: '调整高度',
        snapPoints: [.32, .6, .9], snap: snap.value, 'onUpdate:snap': value => { snap.value = value } }, () => [
        h('p', '向上拖动把手展开，向下快速滑动关闭。'),
        h('a', { href: 'https://www.shenduzhiyou.com/components/sheet', target: '_blank', rel: 'noopener noreferrer',
          style: { color: 'inherit', fontWeight: 600 } }, '体验音乐播放器'),
      ]),
      h(GlassDialog, { ...model(dialog), title: '保存更改', description: '你的更改将保存在当前设备。', cancelLabel: '取消', confirmLabel: '完成' }),
      h(GlassToaster, { toaster, side: 'bottom', title: '通知', labels: { less: '收起', clear: '清空' } }),
    ])
  },
})
