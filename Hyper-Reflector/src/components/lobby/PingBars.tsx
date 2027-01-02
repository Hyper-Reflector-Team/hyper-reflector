import { useTranslation } from 'react-i18next'
import { useConnectionLabel } from '../../hooks/useConnectionLabel'
import type { ConnectionQuality } from '../../pings/connectionQuality'
import styled from '@emotion/styled'
import { HoverTip, ownProps, type Tone } from '../../ui'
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

type PingBarsProps = PingResult & { measuring?: boolean; unreachable?: boolean; quality?: ConnectionQuality }

export function PingBars({ ping, source, measuring, unreachable, quality }: PingBarsProps) {
  const { t } = useTranslation()
  const count = pingBarCount(ping)
  // The worst pings get one red bar, so they don't look like having no ping.
  const lit = ping === null ? 0 : Math.max(count, 1)
  const tone: Tone = count === 1 ? 'warn' : count === 0 ? 'bad' : count === 2 ? 'warn' : 'good'
  const isEstimate = ping !== null && source !== 'measured'

  const pingLabel =
    ping === null
      ? t('playerList.noPingData')
      : ping === 0
        ? t('playerList.lessThanOneMs')
        : t('playerList.pingMs', { ms: Math.round(ping) })
  const connection = useConnectionLabel(quality)
  const tip = [
    pingLabel,
    measuring ? t('playerList.estimating') : isEstimate ? t('playerList.estimate') : null,
    !measuring && unreachable ? t('playerList.cannotReach') : null,
    connection,
  ].filter(Boolean).join(' · ')

  return (
    <HoverTip label={tip} align="end">
      <Bars style={{ opacity: measuring || isEstimate || unreachable ? 0.55 : 1 }}>
        {[1, 2, 3].map((n) => <Bar key={n} tone={n <= lit ? tone : null} style={{ height: 3 + n * 3 }} />)}
      </Bars>
    </HoverTip>
  )
}
