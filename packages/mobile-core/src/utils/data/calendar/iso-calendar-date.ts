/** Dates are local calendar days, not UTC instants. Keep date-only storage timezone independent. */
export function isIsoCalendarDate(value:unknown):value is string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false
  const [year,month,day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year,month-1,day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month-1 && parsed.getUTCDate() === day
}

export function localIsoCalendarDate(timestamp:number) {
  const d = new Date(timestamp)
  return [String(d.getFullYear()), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
}

/** Build month navigation bounds from date-only values; never silently trim a saved long-term date. */
export function calendarBounds(min?:string, max?:string, disableFuture = false, now = new Date(), saved = '') {
  const today = localIsoCalendarDate(now.getTime())
  let first = '1900-01-01', last = '2100-12-31'
  for (const value of [saved,min,max]) {
    if (!isIsoCalendarDate(value)) continue
    if (value < first) first = value.slice(0,4)+'-01-01'
    if (value > last) last = value.slice(0,4)+'-12-31'
  }
  const lower = isIsoCalendarDate(min) ? min : first
  const upper = isIsoCalendarDate(max) ? max : last
  return { min:lower, max:disableFuture && today < upper ? today : upper }
}

/** Use local noon to avoid a UTC day shift or skipped midnight at a DST boundary. */
export function calendarCursor(value:string, min?:string, max?:string, now = new Date()) {
  const bounds = calendarBounds(min,max,false,now,value)
  if (bounds.min > bounds.max) return undefined
  let day = isIsoCalendarDate(value) ? value : localIsoCalendarDate(now.getTime())
  if (day < bounds.min) day = bounds.min
  if (day > bounds.max) day = bounds.max
  const [year,month,date] = day.split('-').map(Number)
  return new Date(year,month-1,date,12).getTime()
}
