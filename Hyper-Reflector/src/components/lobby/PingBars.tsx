import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { ownProps, type Tone } from '../../ui'
import { pingBarCount, type PingResult } from './ping'

const Bars = styled.span`
  display: inline-flex;
  align-items: flex-end;
  gap: 1px;
  height: 12px;
`

const Bar = styled('span', ownProps('tone'))<{ tone: Tone | null }>`
  width: 3px;
  border-radius: 1px;
  background: ${({ theme, tone }) => (tone ? theme.colors[tone] : theme.colors.border)};
`

const Tip = styled.span`
  position: fixed;
  z-index: 100;
  padding: 2px 8px;
  transform: translate(-100%, -100%);
  pointer-events: none;
  white-space: nowrap;
  background: ${({ theme }) => theme.colors.raised};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.sm};
  color: ${({ theme }) => theme.colors.text};
  font-size: ${({ theme }) => theme.font.size.xs};
`

type PingBarsProps = PingResult & { measuring?: boolean; unreachable?: boolean }

export function PingBars({ ping, isUnstable, networkType, source, measuring, unreachable }: PingBarsProps) {
  const { t } = useTranslation()
  const [rect, setRect] = useState<DOMRect | null>(null)
  const count = pingBarCount(ping)
  const tone: Tone = isUnstable || count === 1 ? 'warn' : count === 0 ? 'bad' : count === 2 ? 'warn' : 'good'
  const estimating = !!measuring || (!unreachable && ping !== null && source !== 'measured')

  const pingLabel =
    ping === null
      ? t('playerList.noPingData')
      : ping === 0
        ? t('playerList.lessThanOneMs')
        : t('playerList.pingMs', { ms: Math.round(ping) })
  const tip = [
    pingLabel,
    estimating ? t('playerList.estimating') : unreachable ? t('playerList.cannotReach') : null,
    isUnstable ? t('playerList.unstable') : null,
    networkType,
  ].filter(Boolean).join(' · ')

  return (
    <Bars
      aria-label={tip}
      style={{ opacity: estimating || unreachable ? 0.55 : 1 }}
      onMouseEnter={(e) => setRect(e.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => setRect(null)}
    >
      {[1, 2, 3].map((n) => <Bar key={n} tone={n <= count ? tone : null} style={{ height: 3 + n * 3 }} />)}
      {isUnstable && '~'}
      {rect && <Tip style={{ top: rect.top - 4, left: rect.right }}>{tip}</Tip>}
    </Bars>
  )
}
