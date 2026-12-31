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

export const calendarLegend = [
  { title: 'Blue', note: 'Primary colour', colour: '#0a84ff' },
  { title: 'Orange', note: 'Accent colour', colour: '#ff6b3d' },
]

export const previewScenes = [
  { id: '1', label: '武汉 · 东湖', color: '#122c4a', light: '#53dfcb' },
  { id: '2', label: '杭州 · 西湖', color: '#16352c', light: '#94dcb0' },
  { id: '3', label: '南京 · 紫金山', color: '#261449', light: '#cda8ff' },
]
