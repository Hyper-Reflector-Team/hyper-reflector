import { useTranslation } from 'react-i18next'
import { Text } from '../../ui'
import type { PingResult } from './ping'

/** "46 ms", or "about 46 ms" for an estimate. Nothing when the ping is unknown. */
export function PingText({ ping, source, size = 'sm' }: PingResult & { size?: 'xs' | 'sm' }) {
  const { t } = useTranslation()
  if (ping === null) return null
  return (
    <Text size={size} tone="muted">
      {t(source === 'measured' ? 'playerList.pingMs' : 'connection.estimatedPing', { ms: Math.max(1, Math.round(ping)) })}
    </Text>
  )
}
