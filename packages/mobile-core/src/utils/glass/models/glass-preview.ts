import type { InjectionKey } from 'vue'

// Use the local calendar viewed by the user. UTC boundaries keep the number
// of calendar hours independent of time-zone and daylight-saving transitions.
export function calendarHours(today = new Date()): Record<string, string> {
  const year = today.getFullYear()
  const month = today.getMonth()
  const hours = (start: number, end: number) => String((end - start) / 3_600_000)
  return {
    day: '24',
    week: '168',
    month: hours(Date.UTC(year, month, 1), Date.UTC(year, month + 1, 1)),
    year: hours(Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1)),
  }
}

export const previewCities = ['杭州', '武汉', '南京']
export const previewCards = [
  { id: 'title', title: '卡片内容', content: '在设置中输入标题并选择城市，返回预览即可查看。' },
  { id: 'time', title: '日期与时间', content: '选择日期和时间后，切换到时间标签即可查看。' },
]

/** Static control labels. User input and all interaction state live in the mounted instance. */
export const previewMessages = {
  title: 'Untitled',
  news: [
    ['First notification', 'Tap to expand the stack.', 'Close'],
    ['Second notification', 'Swipe to dismiss this item.', 'Close'],
    ['Third notification', 'Show less collapses the list.', 'Close'],
    ['Fourth notification', 'Clear removes all the items.', 'Close'],
  ],
  tips: [
    ['Swipe control', 'Swipe left to reveal row actions.', 'SC', '#2563eb'],
    ['Text input', 'Use the clear button to erase the field.', 'TI', '#db2777'],
    ['Card preview', 'Tap a title to expand the section.', 'CP', '#059669'],
  ],
  typeSamples: [
    ['Success', 'Success preview', ''],
    ['Info', 'Information preview', 'Use the corner button to close.'],
    ['Warning', 'Warning preview', ''],
    ['Error', 'Error preview', 'Dismiss the alert to continue.'],
    ['Promise', 'Playing transition…', ''],
  ],
  failure: 'Retry preview',
  retryHint: 'Tap Retry to replay the effect.',
  success: 'Transition complete',
  successHint: 'The progress indicator has finished.',
}

type Gauge = [string, number, 'Smartphone' | 'Headphones' | 'SmartWatch01']
const gauges: Gauge[] = [
  ['Full', 100, 'Smartphone'], ['Half', 50, 'Headphones'], ['Low', 10, 'SmartWatch01'],
]

export function createGlassPreview(today = new Date()) {
  const weekday = today.toLocaleDateString(undefined, { weekday: 'long' })
  return {
    messages: previewMessages,
    counter: { values: calendarHours(today), unit: 'h', label: 'Hours this' },
    card: { title: 'Calendar', value: String(today.getDate()), label: weekday, note: `${today.getFullYear()} · ${today.getMonth() + 1}` },
    legend: calendarLegend,
    gauges,
    ring: { value: '70', max: '100', label: 'ARC · PERCENT' },
    bar: { title: 'PROGRESS BAR', label: 'Bar length', note: 'Linear fill', value: '38%', max: '100%' },
    palette: {
      title: 'Palette', count: '8 colours', open: 'View colours', done: 'Viewed',
      dialog: 'Palette preview', hint: 'These eight colours are arranged in two rows of four.',
      confirm: 'Done', cancel: 'Back',
    },
    rows: [
      ['Caption', '12px', 'Labels and secondary text'],
      ['Body', '16px', 'Standard paragraph text'],
      ['Title', '24px', 'Section headings'],
    ],
    badges: {
      highlight: 'Default', title: 'Text contrast', before: 'Aa', after: 'Aa', label: 'Bold',
      note: 'Tinted glass', tint: 'Tinted',
    },
    dialog: { prompt: 'Save the changes to the preview?', hint: 'Updated in this preview only.' },
    tip: { show: 'Show tip', action: 'Select', selected: 'Selected' },
    transition: {
      ready: 'Ready', start: 'Preview', pending: 'Playing', done: 'Done',
      reset: 'Reset transition', hint: 'Play the colour transition',
    },
    validation: { check: 'Check email', valid: 'Valid email' },
  }
}

export type GlassPreview = ReturnType<typeof createGlassPreview>
export const reactExampleContentKey: InjectionKey<GlassPreview | undefined> = Symbol('reactExampleContent')

export const calendarLegend = [
  { title: 'Blue', note: 'Primary colour', colour: '#0a84ff' },
  { title: 'Orange', note: 'Accent colour', colour: '#ff6b3d' },
]

export const previewScenes = [
  { id: '1', label: '武汉 · 东湖', color: '#122c4a', light: '#53dfcb' },
  { id: '2', label: '杭州 · 西湖', color: '#16352c', light: '#94dcb0' },
  { id: '3', label: '南京 · 紫金山', color: '#261449', light: '#cda8ff' },
]
