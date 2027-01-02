// Times are 24-hour 'HH:MM', so they can be compared as text.
const toTime = (hour: number, minute: number) => `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

export const HALF_HOURS = Array.from({ length: 48 }, (_, i) => toTime(Math.floor(i / 2), (i % 2) * 30))

/** The first half hour after this time, or null when the day is over. */
export const nextHalfHour = (time: string): string | null => HALF_HOURS.find((slot) => slot > time) ?? null

export const usesAmPm = () => !!new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12

export function formatTime(time: string): string {
  const [hour, minute] = time.split(':').map(Number)
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

/** What typed text such as "7", "730pm" or "19:30" can mean, the most likely first. */
export function readTime(text: string, amPm: boolean): string[] {
  const clean = text.toLowerCase().replace(/\s/g, '').replace(/([ap])\.?m\.?$/, '$1m')
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?(am?|pm?)?$/.exec(clean)
  if (!match) return []
  const [, hourText, minuteText = '0', half] = match
  const hour = Number(hourText)
  const minute = Number(minuteText)
  if (minute > 59 || hour > 23) return []
  if (half) return hour >= 1 && hour <= 12 ? [toTime((hour % 12) + (half[0] === 'p' ? 12 : 0), minute)] : []
  if (!amPm || hour < 1 || hour > 12 || hourText[0] === '0') return [toTime(hour, minute)]
  return [toTime((hour % 12) + 12, minute), toTime(hour % 12, minute)]
}
