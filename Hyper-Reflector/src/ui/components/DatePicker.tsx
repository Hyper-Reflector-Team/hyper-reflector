import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import styled from '@emotion/styled'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, addMonths, firstWeekday, formatDay, monthGrid, monthOf } from '../../utils/calendar'
import { ownProps } from '../theme/ownProps'
import { Button, IconButton } from './Button'
import { Input } from './fields'
import { FloatingBox } from './FloatingBox'
import { Row, Stack } from './layout'

const Trigger = styled(Input.withComponent('button'), ownProps('empty'))<{ empty: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.space.sm};
  color: ${({ theme, empty }) => (empty ? theme.colors.muted : theme.colors.text)};
  font-size: ${({ theme }) => theme.font.size.md};
  text-align: left;
  white-space: nowrap;
  cursor: pointer;

  span { overflow: hidden; text-overflow: ellipsis; }
  svg { flex-shrink: 0; color: ${({ theme }) => theme.colors.muted}; }
`

const Days = styled.div`
  display: grid;
  grid-template-columns: repeat(7, 32px);
  grid-auto-rows: 30px;
  place-items: center;
  gap: 2px;
  color: ${({ theme }) => theme.colors.muted};
  font-size: ${({ theme }) => theme.font.size.sm};
`

const Day = styled(Button, ownProps('isToday'))<{ isToday: boolean }>`
  position: relative;
  width: 32px;
  height: 30px;
  padding: 0;

  &::after {
    content: '';
    position: absolute;
    bottom: 3px;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: ${({ isToday }) => (isToday ? 'currentColor' : 'transparent')};
  }
`

type DatePickerProps = {
  /** 'YYYY-MM-DD', or empty. */
  value: string
  onChange: (day: string) => void
  today: string
  /** Earlier days cannot be picked. */
  min?: string
  shortcuts?: { label: string; day: string }[]
  label: string
  placeholder: string
  previousLabel: string
  nextLabel: string
}

export function DatePicker({
  value, onChange, today, min, shortcuts = [], label, placeholder, previousLabel, nextLabel,
}: DatePickerProps) {
  const anchor = useRef<HTMLButtonElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const movedByKey = useRef(false)
  const [isOpen, setOpen] = useState(false)
  const [cursor, setCursor] = useState(today)
  const [weekStart] = useState(firstWeekday)
  const month = monthOf(cursor)

  useEffect(() => {
    if (!isOpen || !movedByKey.current) return
    movedByKey.current = false
    grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()
  }, [isOpen, cursor])

  const moveTo = (day: string) => setCursor(min && day < min ? min : day)
  const open = () => {
    movedByKey.current = true
    moveTo(value || today)
    setOpen(true)
  }
  const close = () => {
    setOpen(false)
    anchor.current?.focus()
  }
  const pick = (day: string) => {
    onChange(day)
    close()
  }

  const handleKey = (e: KeyboardEvent) => {
    const next = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, -1),
      PageDown: () => addMonths(cursor, 1),
    }[e.key]
    if (!next) return
    e.preventDefault()
    movedByKey.current = true
    moveTo(next())
  }

  return (
    <>
      <Trigger
        ref={anchor}
        type="button"
        empty={!value}
        aria-label={value ? `${label}: ${formatDay(value, { dateStyle: 'full' })}` : label}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? close() : open())}
      >
        <span>{value ? formatDay(value, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : placeholder}</span>
        <Calendar size={15} />
      </Trigger>
      {isOpen && (
        <FloatingBox anchor={anchor} onClose={close}>
          <Stack
            gap="sm"
            role="dialog"
            aria-label={label}
            style={{ padding: 10 }}
            onBlur={(e) => {
              if (e.relatedTarget && e.relatedTarget !== anchor.current && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
            }}
          >
            {shortcuts.length > 0 && (
              <Row gap="xs">
                {shortcuts.map((s) => (
                  <Button key={s.day} type="button" size="sm" style={{ flex: 1 }} onClick={() => pick(s.day)}>{s.label}</Button>
                ))}
              </Row>
            )}
            <Row justify="space-between">
              <IconButton
                type="button" size="sm" variant="ghost" aria-label={previousLabel}
                disabled={!!min && month <= monthOf(min)}
                onClick={() => moveTo(addMonths(cursor, -1))}
              >
                <ChevronLeft size={16} />
              </IconButton>
              <strong aria-live="polite">{formatDay(`${month}-01`, { month: 'long', year: 'numeric' })}</strong>
              <IconButton
                type="button" size="sm" variant="ghost" aria-label={nextLabel}
                onClick={() => moveTo(addMonths(cursor, 1))}
              >
                <ChevronRight size={16} />
              </IconButton>
            </Row>
            <Days ref={grid} onKeyDown={handleKey}>
              {/* January 4, 2026 was a Sunday. */}
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} aria-hidden>{formatDay(addDays('2026-01-04', weekStart + i), { weekday: 'short' }).slice(0, 2)}</span>
              ))}
              {monthGrid(month, weekStart).map((day, i) => (day ? (
                <Day
                  key={day}
                  type="button"
                  size="sm"
                  data-day={day}
                  variant={day === value ? 'primary' : 'secondary'}
                  isToday={day === today}
                  disabled={!!min && day < min}
                  tabIndex={day === cursor ? 0 : -1}
                  aria-label={formatDay(day, { dateStyle: 'full' })}
                  aria-pressed={day === value}
                  onClick={() => pick(day)}
                >
                  {Number(day.slice(8))}
                </Day>
              ) : <span key={`empty-${i}`} />))}
            </Days>
          </Stack>
        </FloatingBox>
      )}
    </>
  )
}
