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

// Android Vapor can expose uni without getLocale. Locale information is
// optional: a missing bridge must never interrupt a component's setup.
function previewLocale() {
  // #ifdef H5
  if (typeof document !== 'undefined') return document.documentElement.lang || undefined
  // #endif
  if (typeof uni === 'undefined') return undefined
  try {
    return uni.getAppBaseInfo?.()?.appLanguage || undefined
  } catch {
    return undefined
  }
}

export function previewDateTime(day: string, clock: string) {
  if (!day || !clock) return ''
  const time = new Date(day + 'T' + clock)
  if (Number.isNaN(time.getTime())) return day + ' ' + clock
  const locale = previewLocale()
  try {
    const label = time.toLocaleString(locale, {
      weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
    })
    // Vapor may ignore all options and return a full timestamp instead.
    if (label && !/GMT|UTC|\d{4}/.test(label)) return label
  } catch { /* A reduced runtime can also reject language overrides. */ }
  const weekday = previewWeekday(time)
  const hour = time.getHours()
  const minute = clock.slice(3, 5)
  if (locale?.toLowerCase().startsWith('en')) {
    const months = ['January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December']
    return weekday + ', ' + months[time.getMonth()] + ' ' + time.getDate() + ' at ' +
      (hour % 12 || 12) + ':' + minute + (hour >= 12 ? ' PM' : ' AM')
  }
  return (time.getMonth() + 1) + '月' + time.getDate() + '日' + weekday + ' ' + hour + ':' + minute
}

export function previewWeekday(today: Date) {
  let formatted = ''
  try {
    formatted = today.toLocaleDateString(undefined, { weekday: 'long' })
  } catch { /* Use the local day index if locale formatting is unavailable. */ }
  // Some Vapor runtimes accept the options but return a full date.
  if (formatted && !/\d/.test(formatted)) return formatted
  if (previewLocale()?.toLowerCase().startsWith('en')) {
    return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][today.getDay()]
  }
  return '星期' + '日一二三四五六'.charAt(today.getDay())
}

export function createGlassPreview(today = new Date()) {
  const weekday = previewWeekday(today)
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
