import { useState, type ReactNode } from 'react'
import styled from '@emotion/styled'
import { ownProps } from '../theme/ownProps'

const Anchor = styled('span', ownProps('wrapsText'))<{ wrapsText?: boolean }>`
  display: inline-flex;
  flex-shrink: ${({ wrapsText }) => (wrapsText ? 1 : 0)};
  min-width: 0;
  max-width: 100%;
`

const Tip = styled.span`
  position: fixed;
  z-index: 100;
  padding: 2px 8px;
  pointer-events: none;
  white-space: nowrap;
  background: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.muted};
  border-radius: ${({ theme }) => theme.radius.sm};
  color: ${({ theme }) => theme.colors.text};
  font-size: ${({ theme }) => theme.font.size.xs};
`

function keepOnScreen(tip: HTMLElement | null) {
  const overflow = tip ? tip.getBoundingClientRect().right - window.innerWidth + 8 : 0
  if (tip && overflow > 0) tip.style.marginLeft = `${-overflow}px`
}

type HoverTipProps = {
  label: string
  /** The side of the children that the tip lines up with. */
  align?: 'start' | 'end'
  /** For text that can be cut short. Without it the children count as a picture that the label describes. */
  wrapsText?: boolean
  children: ReactNode
}

/** Shows the label above the children right away, unlike a browser tooltip. */
export function HoverTip({ label, align = 'start', wrapsText, children }: HoverTipProps) {
  const [rect, setRect] = useState<DOMRect | null>(null)
  return (
    <Anchor
      wrapsText={wrapsText}
      role={wrapsText ? undefined : 'img'}
      aria-label={wrapsText ? undefined : label}
      onMouseEnter={(e) => setRect(e.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => setRect(null)}
    >
      {children}
      {rect && (
        <Tip
          ref={keepOnScreen}
          style={{
            top: rect.top - 4,
            left: align === 'start' ? rect.left : rect.right,
            transform: `translate(${align === 'start' ? '0' : '-100%'}, -100%)`,
          }}
        >
          {label}
        </Tip>
      )}
    </Anchor>
  )
}
