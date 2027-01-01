// Use the library's precompiled render functions. uni-app's template compiler would
// otherwise turn its native buttons, inputs and SVG into uni-* elements.
import { defineComponent, ref, type Ref } from 'vue'
import MobileAction from '../../../../components/actions/MobileAction/index.vue'
import {
  h, GlassButton, GlassActionButton, GlassButtonGroup, GlassTabBar, GlassTabs,
  GlassSlideToConfirm, GlassSwipeList, GlassDropdownMenu, GlassMenu, GlassMenuTrigger,
  GlassMenuContent, GlassMenuItem, GlassCard, reactCard, GlassCarousel, GlassBadge, GlassPopover,
  GlassAccordion, GlassInput, GlassSearch, GlassSelect, GlassSlider, GlassSwitch,
  GlassCheckbox, GlassDateReel, GlassThinkingOrbs, GlassSheet, GlassDialog,
  GlassToaster, GlassCounter, createToaster, type GlassSwipeListItem,
} from '../web-glass-vue'
import { previewCards, previewCities, previewScenes } from '../../models/glass-preview'
import { useGlassPreview } from '../../../../composables/glass/examples/useGlassPreview'
import { changeWithSweep } from '../../../../composables/glass/glass-sweep'
import { swipeOptions as notices } from '../../models/glass-swipe-examples'

const choices = (...labels: string[]) => labels.map(label => ({ value: label, label }))
const sections = choices('预览', '设置', '操作', '反馈')
const stops = choices(...previewCities)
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
    const { section, cardTab, page, name, query, destination, volume, remind, repeat, sheet, snap, dialog, changeVolume } = useGlassPreview()
    const messages = ref<GlassSwipeListItem[]>(notices.slice())
    const time = ref<string | null>(null)
    const popover = ref(false)
    const toaster = createToaster()
    const notify = (text: string) => { toaster.success(text) }
    const preferredStop = (city: string) => { destination.value = city; notify('已选择' + city) }
    const preview = () => [
      h(GlassTabs, { ...model(cardTab), label: '卡片信息', options: choices('城市', '时间') }),
      h('div', { class: 'mobile-vue-scene' }, [
        h(GlassCard, { ...reactCard, live: true, style: { padding: '20px' } }, () => [
          h(GlassBadge, { text: '内容预览' }),
          h('h3', { style: { margin: '18px 0 6px' } }, name.value.trim() || '未填写标题'),
          h('span', cardTab.value === '城市' ? destination.value || '尚未选择城市' : time.value?.replace('T', ' ') || '尚未选择时间'),
        ]),
      ]),
      h(GlassCarousel, { ...model(page), items: previewScenes, label: '城市风景', loop: true, bend: true,
        labels: { previous: '上一张', next: '下一张', pages: '选择城市', page: '城市', play: '播放', pause: '暂停' } },
      { default: ({ item }: { item: typeof previewScenes[number] }) => h('div', {
        style: { background: 'radial-gradient(ellipse at 76% 9%, ' + item.light + ', transparent 68%), ' + item.color,
          color: 'white', padding: '104px 20px 24px', fontWeight: 600 },
      }, item.label) }),
      h(GlassAccordion, { items: previewCards.map(({ id, title, content }) => ({ value: id, title, content })) }),
    ]
    const settings = () => [
      h(GlassInput, { ...model(name), class: 'w-full', label: '卡片标题', placeholder: '输入卡片标题', clearLabel: '清空卡片标题' }),
      h(GlassSearch, { ...model(query), label: '搜索城市', placeholder: '搜索城市', items: stops, empty: '暂无匹配城市', onSelect: preferredStop }),
      h(GlassSelect, { ...model(destination), label: '目的地', options: [...stops, { value: 'closed', label: '不可选', disabled: true }] }),
      h(GlassDateReel, { modelValue: time.value, 'onUpdate:modelValue': (date: string | null | undefined) => { time.value = date ?? null }, mode: 'datetime', label: '日期时间', locale: 'zh-CN', hourCycle: 24, minuteStep: 5 }),
      h(GlassSlider, { ...model(volume), label: '提醒音量', rollValue: true }),
      h(GlassSwitch, { ...model(remind), label: '提醒开关' }),
      h(GlassCheckbox, { ...model(repeat), shape: 'circle', label: '每周重复' }),
    ]
    const actions = () => [
      h(GlassActionButton, { label: '播放按钮动效', pendingLabel: '播放中', successLabel: '已完成', resetAfter: 1800,
        action: () => new Promise<void>(resolve => setTimeout(resolve, 600)) }),
      h(GlassButtonGroup, { label: '调节音量', options: choices('减小', '重置', '增大'), onSelect: (label: string) => notify(changeVolume(label)) }),
      h(GlassSlideToConfirm, { label: '滑动确认', successLabel: '已确认', resetAfter: 1800, onConfirm: () => notify('已确认') }),
      h('div', { class: 'mobile-vue-row' }, [
        h(GlassDropdownMenu, { label: '切换城市', items: stops, onSelect: preferredStop }),
        h(GlassMenu, {}, () => [
          h(GlassMenuTrigger, { 'aria-label': '更多操作' }, () => '更多'),
          h(GlassMenuContent, { align: 'end' }, () => ['城市', '时间'].map(label =>
            h(GlassMenuItem, { onSelect: () => { cardTab.value = label; notify('卡片显示' + label) } }, () => label))),
        ]),
      ]),
      h(GlassSwipeList, { items: messages.value, openLabel: '显示操作', closeLabel: '隐藏操作', exitAnimation: 'liquid',
        actions: [{ id: 'read', label: '已读' }, { id: 'remove', label: '移除', color: '#ee9aa8' }],
        onAction(action, item) {
          if (action.id === 'remove') messages.value = messages.value.filter(entry => entry.id !== item.id)
          notify(action.label)
        } }),
      messages.value.length < notices.length && h(MobileAction, {
        variant: 'link', onClick: () => { messages.value = notices.slice() },
      }, () => '恢复列表'),
    ]
    const feedback = () => [
      button('打开底部抽屉', () => { sheet.value = true }),
      h(GlassSheet, { ...model(sheet), snap: snap.value, 'onUpdate:snap': (n: number) => { snap.value = n },
        snapPoints: [.3, .6, .9], title: '提醒选项', closeLabel: '关闭提醒', handleLabel: '调整抽屉高度' },
      { default: () => Array.from({ length: 16 }, (_, i) => h('div', { key: i, style: { padding: '13px 0' } },
        [h(GlassCheckbox, { label: '提前 ' + (i + 1) * 5 + ' 分钟', modelValue: mins.value.includes(i),
          'onUpdate:modelValue': (on: boolean) => { mins.value = on ? [...mins.value, i] : mins.value.filter(m => m !== i) } })])),
        footer: () => h('div', { class: 'mobile-vue-row' }, [
          h('span', ['已选 ', h(GlassCounter, { value: mins.value.length }), ' 项']),
          button('完成', () => { sheet.value = false }),
        ]) }),
      button('打开对话框', () => { dialog.value = true }),
      h(GlassDialog, { ...model(dialog), title: '确认当前标题？', description: name.value, cancelLabel: '取消', confirmLabel: '确认' }),
      h(GlassPopover, { ...model(popover), label: '设置提醒', trigger: '稍后提醒' }, () =>
        button('一小时后', () => { popover.value = false; notify('已选择一小时后') })),
      button('显示通知', () => notify('通知预览')),
      h(GlassThinkingOrbs, { state: 'planning', size: 40, label: '加载动效' }),
      h(GlassButton, { id: 'mobile-vue-sweep', onClick: () => {
        void changeWithSweep('mobile-vue-sweep', () => { section.value = '预览' }, 'bottom')
      } }, () => '转场返回预览'),
    ]
    const mins = ref([5])
    return () => h('div', { class: 'mobile-vue-example', 'data-glass-snapshot-root': 'isolated' }, [
      h(GlassTabBar, { ...model(section), label: 'Vue 组件', items: sections, inline: true, mode: 'both' },
      { icon: ({ index }: { index: number }) => h('svg', { width: 20, height: 20, viewBox: '0 0 24 24',
        fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linejoin': 'round', 'aria-hidden': true },
      [h('path', { d: icons[index] })]) }),
      ...(section.value === '预览' ? preview() : section.value === '设置' ? settings() : section.value === '操作' ? actions() : feedback()),
      h(GlassToaster, { toaster, side: 'bottom', title: '通知', labels: { less: '收起', clear: '清空' } }),
    ])
  },
})
