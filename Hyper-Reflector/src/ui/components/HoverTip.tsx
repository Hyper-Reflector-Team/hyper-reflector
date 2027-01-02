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
  inset: auto;
  margin: 0;
  overflow: visible;
  padding: 2px 8px;
  pointer-events: none;
  white-space: nowrap;
  background: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.muted};
  border-radius: ${({ theme }) => theme.radius.sm};
  color: ${({ theme }) => theme.colors.text};
  font-size: ${({ theme }) => theme.font.size.xs};
`

/** On top of everything, so it is never cut off or moved along with a canvas it is in. */
function showTip(tip: HTMLElement | null) {
  if (!tip) return
  // Emotion does not pass popover on as a prop.
  tip.popover = 'manual'
  tip.showPopover()
  const overflow = tip.getBoundingClientRect().right - window.innerWidth + 8
  if (overflow > 0) tip.style.marginLeft = `${-overflow}px`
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
          ref={showTip}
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
