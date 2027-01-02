import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Button, DatePicker, FieldGroup, IconButton, Row, Select, Text, TimePicker } from '../../ui'
import { addDays, daysBetween, formatDay, weekdayOf } from '../../utils/calendar'
import { nextHalfHour } from '../../utils/clockTime'
import { COMMON_TIMEZONES, getUtcOffsetLabel, utcInstantToZonedInputs, zonedTimeToUtcIso } from '../../utils/timezone'

const USUAL_TIME = '19:00'
const SATURDAY = 6

export type StartTime = { date: string; time: string; timezone: string }

const placeOf = (timezone: string) =>
  COMMON_TIMEZONES.find((z) => z.id === timezone)?.label ?? timezone.split('/').pop()!.replace(/_/g, ' ')

function describe(startDate: string, timezone: string, today: string) {
  const start = new Date(startDate)
  const day = utcInstantToZonedInputs(startDate, timezone).date
  const words = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  const minutes = Math.round((start.getTime() - Date.now()) / 60_000)
  const days = daysBetween(today, day)
  const away = days !== 0
    ? words.format(days, 'day')
    : Math.abs(minutes) < 60 ? words.format(minutes, 'minute') : words.format(Math.round(minutes / 60), 'hour')
  const text = start.toLocaleString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: timezone,
    ...(day.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
  })
  return `${text}, ${away}`
}

type StartPickerProps = {
  value: StartTime
  onChange: (changes: Partial<StartTime>) => void
  /** Only offer times that are still to come. */
  futureOnly: boolean
  error?: string | false
}

export function StartPicker({ value, onChange, futureOnly, error }: StartPickerProps) {
  const { t } = useTranslation()
  const [isChangingZone, setChangingZone] = useState(false)
  const { date, time, timezone } = value

  const now = utcInstantToZonedInputs(new Date().toISOString(), timezone)
  const isTodayOver = futureOnly && !nextHalfHour(now.time)
  const tomorrow = addDays(now.date, 1)
  const firstDay = isTodayOver ? tomorrow : now.date

  const pickDate = (day: string) => {
    const isGone = (at: string) => futureOnly && day === now.date && at <= now.time
    const wanted = time && !isGone(time) ? time : USUAL_TIME
    onChange({ date: day, time: isGone(wanted) ? nextHalfHour(now.time) ?? wanted : wanted })
  }
  const pickTime = (at: string) =>
    onChange({ time: at, date: date || (futureOnly && at <= now.time ? tomorrow : now.date) })

  const saturday = addDays(now.date, SATURDAY - weekdayOf(now.date))
  const shortcuts = [
    ...(isTodayOver ? [] : [{ label: t('tournamentPage.today'), day: now.date }]),
    { label: t('tournamentPage.tomorrow'), day: tomorrow },
    ...(saturday > tomorrow ? [{ label: formatDay(saturday, { weekday: 'long' }), day: saturday }] : []),
  ]

  const startDate = date && time ? zonedTimeToUtcIso(date, time, timezone) : null
  const offset = getUtcOffsetLabel(timezone, startDate ? new Date(startDate) : undefined)
  const zones = COMMON_TIMEZONES.some((z) => z.id === timezone)
    ? COMMON_TIMEZONES
    : [{ id: timezone, label: placeOf(timezone) }, ...COMMON_TIMEZONES]

  return (
    <FieldGroup label={t('tournamentPage.startDate')}>
      <Row>
        <div style={{ flex: '1 1 0', minWidth: 0 }}>
          <DatePicker
            value={date}
            onChange={pickDate}
            today={now.date}
            min={futureOnly ? firstDay : undefined}
            shortcuts={shortcuts}
            label={t('tournamentPage.pickDate')}
            placeholder={t('tournamentPage.pickDate')}
            previousLabel={t('tournamentPage.previousMonth')}
            nextLabel={t('tournamentPage.nextMonth')}
          />
        </div>
        <div style={{ flex: '0 0 124px' }}>
          <TimePicker
            value={time}
            onChange={pickTime}
            after={futureOnly && date === now.date ? now.time : undefined}
            openAt={USUAL_TIME}
            label={t('tournamentPage.startTime')}
            placeholder={t('tournamentPage.pickTime')}
          />
        </div>
        <IconButton
          type="button"
          variant="ghost"
          aria-label={t('tournamentPage.clearStart')}
          title={t('tournamentPage.clearStart')}
          disabled={!date && !time}
          onClick={() => onChange({ date: '', time: '' })}
        >
          <X size={16} />
        </IconButton>
      </Row>
      <Text size="sm" tone={error ? 'bad' : startDate ? undefined : 'muted'} role="status">
        {error || (startDate ? describe(startDate, timezone, now.date) : t('tournamentPage.noStart'))}
      </Text>
      <Row style={{ height: 28 }}>
        {isChangingZone ? (
          <Select
            autoFocus
            aria-label={t('tournamentPage.timezone')}
            value={timezone}
            style={{ height: 28 }}
            onChange={(e) => onChange({ timezone: e.target.value })}
            onBlur={() => setChangingZone(false)}
          >
            {zones.map((z) => <option key={z.id} value={z.id}>{z.label} ({getUtcOffsetLabel(z.id, startDate ? new Date(startDate) : undefined)})</option>)}
          </Select>
        ) : (
          <>
            <Text size="sm" tone="muted">{t('tournamentPage.timezoneIs', { place: placeOf(timezone), offset })}</Text>
            <Button type="button" variant="link" size="sm" onClick={() => setChangingZone(true)}>{t('tournamentPage.changeTimezone')}</Button>
          </>
        )}
      </Row>
    </FieldGroup>
  )
}
