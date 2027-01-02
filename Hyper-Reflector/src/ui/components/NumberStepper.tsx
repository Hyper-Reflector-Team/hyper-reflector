import styled from '@emotion/styled'
import { Minus, Plus } from 'lucide-react'
import { IconButton } from './Button'
import { Input } from './fields'
import { Row } from './layout'

const NumberInput = styled(Input)`
  width: 52px;
  padding: 0;
  text-align: center;
  font-size: ${({ theme }) => theme.font.size.lg};
  font-variant-numeric: tabular-nums;
`

type NumberStepperProps = {
  value: number
  onChange: (value: number) => void
  min?: number
  max: number
  label: string
  lessLabel: string
  moreLabel: string
  /** Gets focus first in a Modal. */
  autoFocus?: boolean
}

/** A number that can be typed, or changed with the buttons and arrow keys. */
export function NumberStepper({ value, onChange, min = 0, max, label, lessLabel, moreLabel, autoFocus }: NumberStepperProps) {
  const set = (next: number) => onChange(Math.min(Math.max(next, min), max))
  return (
    <Row gap="xs">
      <IconButton type="button" aria-label={lessLabel} disabled={value <= min} onClick={() => set(value - 1)}>
        <Minus size={14} />
      </IconButton>
      <NumberInput
        role="spinbutton"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        data-autofocus={autoFocus || undefined}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')))}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
          e.preventDefault()
          set(value + (e.key === 'ArrowUp' ? 1 : -1))
        }}
      />
      <IconButton type="button" aria-label={moreLabel} disabled={value >= max} onClick={() => set(value + 1)}>
        <Plus size={14} />
      </IconButton>
    </Row>
  )
}
