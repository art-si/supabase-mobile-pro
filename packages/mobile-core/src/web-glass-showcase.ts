// Use the library's precompiled render functions. uni-app's template compiler would
// otherwise turn its native buttons, inputs and SVG into uni-* elements.
import { defineComponent, ref, type Ref } from 'vue'
import {
  h, GlassButton, GlassActionButton, GlassButtonGroup, GlassTabBar, GlassTabs,
  GlassSlideToConfirm, GlassSwipeList, GlassDropdownMenu, GlassMenu, GlassMenuTrigger,
  GlassMenuContent, GlassMenuItem, GlassCard, reactCard, GlassCarousel, GlassBadge, GlassPopover,
  GlassAccordion, GlassInput, GlassSearch, GlassSelect, GlassSlider, GlassSwitch,
  GlassCheckbox, GlassDateReel, GlassThinkingOrbs, GlassSheet, GlassDialog,
  GlassToaster, GlassCounter, createToaster, type GlassSwipeListItem,
} from './web-glass-vue'
import { changeWithSweep } from './glass-sweep'

const choices = (...labels: string[]) => labels.map(label => ({ value: label, label }))
const sections = choices('行程', '设置', '操作', '反馈')
const stops = choices('武汉', '杭州', '南京')
const notices = [
  { id: 1, title: '行程已更新', description: '明天 08:30 从武汉出发' },
  { id: 2, title: '出发提醒', description: '请提前 30 分钟到达车站' },
]
const scenes = [
  { id: 1, label: '武汉 · 东湖', color: '#122c4a', light: '#53dfcb' },
  { id: 2, label: '杭州 · 西湖', color: '#16352c', light: '#94dcb0' },
  { id: 3, label: '南京 · 紫金山', color: '#261449', light: '#cda8ff' },
]
const icons = [
  'M3 10L12 2L21 10V21H15V14H9V21H3Z',
  'M4 5H20M4 12H20M4 19H20M8 3V7M16 10V14M8 17V21',
  'M5 4H19V21H5ZM9 9H15M9 14H15',
  'M3 4H21V17H10L5 21V17H3Z',
]
const model = <T>(value: Ref<T>) => ({
  modelValue: value.value, 'onUpdate:modelValue': (next: T | null | undefined) => { if (next != null) value.value = next },
})
const button = (text: string, onClick: () => void) => h(GlassButton, { onClick }, () => text)

export default defineComponent({
  name: 'VueGlassExamples',
  setup() {
    const section = ref('行程')
    const leg = ref('去程')
    const page = ref(0)
    const messages = ref<GlassSwipeListItem[]>(notices.slice())
    const name = ref('周末出行')
    const query = ref('')
    const destination = ref('杭州')
    const time = ref<string | null>('2028-02-29T09:00')
    const volume = ref(60)
    const remind = ref(true)
    const repeat = ref(false)
    const sheet = ref(false)
    const snap = ref(.6)
    const dialog = ref(false)
    const popover = ref(false)
    const toaster = createToaster()
    const notify = (text: string) => { toaster.success(text) }
    const preferredStop = (city: string) => { destination.value = city; notify('已选择' + city) }
    const trip = () => [
      h(GlassTabs, { ...model(leg), label: '行程方向', options: choices('去程', '返程') }),
      h('div', { class: 'mobile-vue-scene' }, [
        h(GlassCard, { ...reactCard, live: true, style: { padding: '20px' } }, () => [
          h(GlassBadge, { text: '出发提醒' }),
          h('h3', { style: { margin: '18px 0 6px' } }, leg.value === '去程' ? '上海 → ' + destination.value : destination.value + ' → 上海'),
          h('span', time.value?.replace('T', ' ') || '尚未选择时间'),
        ]),
      ]),
      h(GlassCarousel, { ...model(page), items: scenes, label: '沿途风景', loop: true, bend: true,
        labels: { previous: '上一张', next: '下一张', pages: '选择城市', page: '城市', play: '播放', pause: '暂停' } },
      { default: ({ item }: { item: typeof scenes[number] }) => h('div', {
        style: { background: 'radial-gradient(ellipse at 76% 9%, ' + item.light + ', transparent 68%), ' + item.color,
          color: 'white', padding: '104px 20px 24px', fontWeight: 600 },
      }, item.label) }),
      h(GlassAccordion, { items: [
        { value: 'plan', title: '出发前准备', content: '确认车次与时间，带好身份证件和随身行李。' },
        { value: 'time', title: '提醒设置', content: '在设置中选择目的地、时间和提醒音量。' },
      ] }),
    ]
    const settings = () => [
      h(GlassInput, { ...model(name), class: 'w-full', label: '行程名称', placeholder: '输入行程名称', clearLabel: '清空行程名称' }),
      h(GlassSearch, { ...model(query), label: '搜索城市', placeholder: '搜索城市', items: stops, empty: '暂无匹配城市', onSelect: preferredStop }),
      h(GlassSelect, { ...model(destination), label: '目的地', options: [...stops, { value: 'closed', label: '暂未开放', disabled: true }] }),
      h(GlassDateReel, { modelValue: time.value, 'onUpdate:modelValue': (date: string | null | undefined) => { time.value = date ?? null }, mode: 'datetime', label: '出发时间', locale: 'zh-CN', hourCycle: 24, minuteStep: 5 }),
      h(GlassSlider, { ...model(volume), label: '提醒音量', rollValue: true }),
      h(GlassSwitch, { ...model(remind), label: '出发前提醒' }),
      h(GlassCheckbox, { ...model(repeat), shape: 'circle', label: '每周重复' }),
    ]
    const actions = () => [
      h(GlassActionButton, { label: '保存行程', pendingLabel: '正在保存', successLabel: '已保存', resetAfter: 1800,
        action: () => new Promise<void>(resolve => setTimeout(resolve, 600)) }),
      h(GlassButtonGroup, { label: '行程操作', options: choices('收藏', '复制', '归档'), onSelect: notify }),
      h(GlassSlideToConfirm, { label: '滑动确认出发', successLabel: '已出发', resetAfter: 1800, onConfirm: () => notify('已出发') }),
      h('div', { class: 'mobile-vue-row' }, [
        h(GlassDropdownMenu, { label: '切换城市', items: stops, onSelect: preferredStop }),
        h(GlassMenu, {}, () => [
          h(GlassMenuTrigger, { 'aria-label': '更多操作' }, () => '更多'),
          h(GlassMenuContent, { align: 'end' }, () => ['标为已读', '移至归档'].map(label =>
            h(GlassMenuItem, { onSelect: () => notify(label) }, () => label))),
        ]),
      ]),
      h(GlassSwipeList, { items: messages.value, openLabel: '显示操作', closeLabel: '隐藏操作', exitAnimation: 'liquid',
        actions: [{ id: 'read', label: '已读' }, { id: 'remove', label: '移除', color: '#ee9aa8' }],
        onAction(action, item) {
          if (action.id === 'remove') messages.value = messages.value.filter(entry => entry.id !== item.id)
          notify(action.label)
        } }),
      messages.value.length < notices.length && button('恢复消息', () => { messages.value = notices.slice() }),
    ]
    const feedback = () => [
      button('打开底部抽屉', () => { sheet.value = true }),
      h(GlassSheet, { ...model(sheet), snap: snap.value, 'onUpdate:snap': (n: number) => { snap.value = n },
        snapPoints: [.3, .6, .9], title: '出发提醒', closeLabel: '关闭提醒', handleLabel: '调整抽屉高度' },
      { default: () => Array.from({ length: 16 }, (_, i) => h('div', { key: i, style: { padding: '13px 0' } },
        [h(GlassCheckbox, { label: '提前 ' + (i + 1) * 5 + ' 分钟', modelValue: mins.value.includes(i),
          'onUpdate:modelValue': (on: boolean) => { mins.value = on ? [...mins.value, i] : mins.value.filter(m => m !== i) } })])),
        footer: () => h('div', { class: 'mobile-vue-row' }, [
          h('span', ['已选 ', h(GlassCounter, { value: mins.value.length }), ' 项']),
          button('完成', () => { sheet.value = false }),
        ]) }),
      button('打开对话框', () => { dialog.value = true }),
      h(GlassDialog, { ...model(dialog), title: '保存这次行程？', description: name.value, cancelLabel: '取消', confirmLabel: '保存' }),
      h(GlassPopover, { ...model(popover), label: '设置提醒', trigger: '稍后提醒' }, () =>
        button('一小时后', () => { popover.value = false; notify('将在一小时后提醒') })),
      button('显示通知', () => notify('行程已保存')),
      h(GlassThinkingOrbs, { state: 'planning', size: 40, label: '规划路线' }),
      h(GlassButton, { id: 'mobile-vue-sweep', onClick: () => {
        void changeWithSweep('mobile-vue-sweep', () => { section.value = '行程' }, 'bottom')
      } }, () => '转场返回行程'),
    ]
    const mins = ref([5])
    return () => h('div', { class: 'mobile-vue-example', 'data-glass-snapshot-root': 'isolated' }, [
      h(GlassTabBar, { ...model(section), label: 'Vue 组件', items: sections, inline: true, mode: 'both' },
      { icon: ({ index }: { index: number }) => h('svg', { width: 20, height: 20, viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linejoin': 'round', 'aria-hidden': true },
      [h('path', { d: icons[index] })]) }),
      ...(section.value === '行程' ? trip() : section.value === '设置' ? settings() : section.value === '操作' ? actions() : feedback()),
      h(GlassToaster, { toaster, side: 'bottom', title: '通知', labels: { less: '收起', clear: '清空' } }),
    ])
  },
})
