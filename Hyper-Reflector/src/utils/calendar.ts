// Days are 'YYYY-MM-DD' and months are 'YYYY-MM', so they can be compared as text.
const utc = (day: string) => new Date(`${day}T00:00:00Z`)
const toDay = (date: Date) => date.toISOString().slice(0, 10)

export const monthOf = (day: string) => day.slice(0, 7)

export function addDays(day: string, count: number): string {
  const date = utc(day)
  date.setUTCDate(date.getUTCDate() + count)
  return toDay(date)
}

const daysInMonth = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number, 0)).getUTCDate()
}

/** January 31 plus one month is the last day of February. */
export function addMonths(day: string, count: number): string {
  const first = utc(`${monthOf(day)}-01`)
  first.setUTCMonth(first.getUTCMonth() + count)
  const month = monthOf(toDay(first))
  return `${month}-${String(Math.min(Number(day.slice(8)), daysInMonth(month))).padStart(2, '0')}`
}

export const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000)

/** 0 is Sunday. */
export const weekdayOf = (day: string) => utc(day).getUTCDay()

/** The first weekday on this computer's calendars. 0 is Sunday. */
export function firstWeekday(): number {
  const locale = new Intl.Locale(navigator.language) as Intl.Locale & {
    getWeekInfo?: () => { firstDay: number }
    weekInfo?: { firstDay: number }
  }
  return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 7) % 7
}

/** Always six weeks, with null for days of other months, so every month is the same height. */
export function monthGrid(month: string, weekStart: number): (string | null)[] {
  const first = `${month}-01`
  const offset = (weekdayOf(first) - weekStart + 7) % 7
  const count = daysInMonth(month)
  return Array.from({ length: 42 }, (_, i) => (i >= offset && i < offset + count ? addDays(first, i - offset) : null))
}

export const formatDay = (day: string, options: Intl.DateTimeFormatOptions) =>
  utc(day).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' })
