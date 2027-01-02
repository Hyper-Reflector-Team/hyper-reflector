import { useState, type ReactNode } from 'react'
import { Button } from '../../ui'

type ConfirmButtonProps = {
  label: ReactNode
  confirmLabel: ReactNode
  /** Says more than a short label does. */
  title?: string
  size?: 'sm' | 'md'
  /** Shown instead of the label while it is being done. The button cannot be clicked then. */
  busyLabel?: ReactNode
  busy?: boolean
  onConfirm: () => void
}

/** Asks for a second click before doing something that is hard to undo. */
export function ConfirmButton({ label, confirmLabel, title, size, busyLabel, busy = false, onConfirm }: ConfirmButtonProps) {
  const [asked, setAsked] = useState(false)
  const labels = [label, confirmLabel, ...(busyLabel ? [busyLabel] : [])]
  const shown = busy && busyLabel ? 2 : asked ? 1 : 0
  return (
    <Button
      type="button"
      size={size}
      disabled={busy}
      title={title}
      aria-label={title && (asked ? `${title}: ${confirmLabel}` : title)}
      variant={asked ? 'danger' : 'secondary'}
      style={{ flexShrink: 0 }}
      onBlur={() => setAsked(false)}
      onClick={(e) => {
        // A double click is not an answer.
        if (asked && e.detail > 1) return
        setAsked(!asked)
        if (asked) onConfirm()
      }}
    >
      {/* All of them take up space, so the button keeps its width. */}
      <span style={{ display: 'grid', justifyItems: 'center' }}>
        {labels.map((text, i) => (
          <span
            key={i}
            style={{ gridArea: '1 / 1', display: 'inline-flex', alignItems: 'center', gap: 8, visibility: shown === i ? 'visible' : 'hidden' }}
          >
            {text}
          </span>
        ))}
      </span>
    </Button>
  )
}
