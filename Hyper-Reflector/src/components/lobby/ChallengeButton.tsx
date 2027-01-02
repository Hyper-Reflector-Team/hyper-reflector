import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Swords } from 'lucide-react'
import { Button, ownProps } from '../../ui'

const SIZE = 26

// The button grows to the left over what is next to it, so nothing in the row moves.
const Slot = styled('span', ownProps('wide'))<{ wide: boolean }>`
  position: relative;
  flex-shrink: 0;
  width: ${({ wide }) => (wide ? 'auto' : `${SIZE}px`)};
  height: ${SIZE}px;
`

const Action = styled(Button, ownProps('wide'))<{ wide: boolean }>`
  position: ${({ wide }) => (wide ? 'static' : 'absolute')};
  z-index: 1;
  right: 0;
  gap: 0;
  padding: 0 6px;

  .label {
    max-width: ${({ wide }) => (wide ? '100px' : '0')};
    margin-left: ${({ wide }) => (wide ? '6px' : '0')};
    overflow: hidden;
    transition: max-width 0.15s ease-out, margin-left 0.15s ease-out;
  }

  &:hover:not(:disabled), &:focus-visible {
    background: ${({ theme }) => theme.colors.accent};
    color: ${({ theme }) => theme.colors.onAccent};
    .label { max-width: 100px; margin-left: 6px; }
  }
  &:active:not(:disabled) { background: ${({ theme }) => theme.colors.accentHover}; }

  @media (prefers-reduced-motion: reduce) {
    .label { transition: none; }
  }
`

type ChallengeButtonProps = {
  /** They still have to answer. */
  challenged?: boolean
  /** Why they can't be challenged now. */
  hint?: string
  onClick: () => void
}

/** Only an icon until it is hovered. */
export function ChallengeButton({ challenged = false, hint, onClick }: ChallengeButtonProps) {
  const { t } = useTranslation()
  const label = t(challenged ? 'playerList.challenged' : 'playerList.challenge')
  return (
    <Slot wide={challenged}>
      <Action
        type="button"
        className="challenge"
        size="sm"
        wide={challenged}
        disabled={!!hint}
        title={hint}
        aria-label={label}
        onClick={onClick}
      >
        <Swords size={14} style={{ flexShrink: 0 }} />
        <span className="label">{label}</span>
      </Action>
    </Slot>
  )
}
