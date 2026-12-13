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

/** Use local noon to avoid a UTC day shift or skipped midnight at a DST boundary. */
export function calendarCursor(value:string, min?:string, max?:string, now = new Date()) {
  let day = isIsoCalendarDate(value) ? value : localIsoCalendarDate(now.getTime())
  if (isIsoCalendarDate(min) && day < min) day = min
  if (isIsoCalendarDate(max) && day > max) day = max
  const [year,month,date] = day.split('-').map(Number)
  // MobileCalendarDate's short-range picker must not clamp a typed long-term date invisibly.
  if (year > now.getFullYear()+1 || year < now.getFullYear()-5) return undefined
  return new Date(year,month-1,date,12).getTime()
}
