import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { HALF_HOURS, formatTime, readTime, usesAmPm } from '../../utils/clockTime'
import { Input } from './fields'
import { FloatingBox } from './FloatingBox'
import { ListButton } from './ListButton'

type TimePickerProps = {
  /** 24-hour 'HH:MM', or empty. */
  value: string
  onChange: (time: string) => void
  /** This time and earlier ones are not offered. */
  after?: string
  /** Where the list opens while nothing is picked. */
  openAt?: string
  label: string
  placeholder: string
}

/** A list of half hours that also takes any typed time. */
export function TimePicker({ value, onChange, after, openAt = '12:00', label, placeholder }: TimePickerProps) {
  const anchor = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [isOpen, setOpen] = useState(false)
  const [text, setText] = useState<string | null>(null)
  const [active, setActive] = useState(0)

  const optionsFor = (typed: string | null) => {
    const isLater = (time: string) => !after || time > after
    if (!typed?.trim()) return HALF_HOURS.filter(isLater)
    const readings = readTime(typed, usesAmPm())
    const later = readings.filter(isLater)
    return later.length ? later : readings
  }
  const options = optionsFor(text)

  useEffect(() => {
    if (isOpen) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [isOpen, active])

  const open = () => {
    if (isOpen) return
    const start = Math.max(0, optionsFor(null).findIndex((time) => time >= (value || openAt)))
    setActive(start)
    setOpen(true)
    requestAnimationFrame(() => list.current?.children[start]?.scrollIntoView({ block: 'center' }))
  }
  const close = () => {
    setOpen(false)
    setText(null)
  }
  const pick = (time: string) => {
    onChange(time)
    close()
  }

  const handleKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      if (isOpen && options[active]) pick(options[active])
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    if (!isOpen) open()
    else setActive(Math.max(0, Math.min(options.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1))))
  }

  return (
    <>
      <Input
        ref={anchor}
        role="combobox"
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={isOpen && options[active] ? `${listId}-${active}` : undefined}
        aria-invalid={!!text?.trim() && options.length === 0}
        autoComplete="off"
        placeholder={placeholder}
        value={text ?? (value && formatTime(value))}
        onFocus={(e) => e.target.select()}
        onClick={open}
        onKeyDown={handleKey}
        onChange={(e) => {
          setText(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onBlur={() => {
          if (text?.trim() && options[active]) pick(options[active])
          else close()
        }}
      />
      {isOpen && options.length > 0 && (
        <FloatingBox anchor={anchor} onClose={close} matchWidth>
          <div
            ref={list}
            id={listId}
            role="listbox"
            aria-label={label}
            style={{ maxHeight: 224, overflowY: 'auto', padding: 4 }}
            // Keeps the text box focused while the list is clicked or scrolled.
            onMouseDown={(e) => e.preventDefault()}
          >
            {options.map((time, i) => (
              <ListButton
                key={time}
                id={`${listId}-${i}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={i === active}
                selected={i === active}
                style={{ minHeight: 30 }}
                onClick={() => pick(time)}
              >
                {formatTime(time)}
              </ListButton>
            ))}
          </div>
        </FloatingBox>
      )}
    </>
  )
}
