import { useTranslation } from 'react-i18next'
import type { V2User } from '../../types'
import { Row, Text } from '../../ui'
import { AdapterIcon, UnstableMark } from '../ConnectionMarks'
import { resolvePing } from './ping'
import { PingBars } from './PingBars'

type OpponentConnectionProps = { opponent?: V2User; viewer: V2User | null }

/** What to know about someone's connection before playing them. */
export function OpponentConnection({ opponent, viewer }: OpponentConnectionProps) {
  const { t } = useTranslation()
  if (!opponent) return null
  const result = resolvePing(opponent, viewer)
  if (result.ping === null && !opponent.connectionQuality) return null
  return (
    <Row>
      {result.ping !== null && (
        <Row gap="xs">
          <PingBars {...result} />
          <Text size="sm" tone="muted">
            {t(result.source === 'measured' ? 'playerList.pingMs' : 'connection.estimatedPing', { ms: Math.max(1, Math.round(result.ping)) })}
          </Text>
        </Row>
      )}
      <AdapterIcon quality={opponent.connectionQuality} />
      <UnstableMark quality={opponent.connectionQuality} />
    </Row>
  )
}
