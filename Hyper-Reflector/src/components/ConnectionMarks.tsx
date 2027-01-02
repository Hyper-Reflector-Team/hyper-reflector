import { useTranslation } from 'react-i18next'
import { Cable, TriangleAlert, Wifi } from 'lucide-react'
import type { ConnectionQuality } from '../pings/connectionQuality'
import { Row, Text } from '../ui'

type MarkProps = { quality?: ConnectionQuality; size?: number }

/** Shows nothing when the kind of connection isn't known. */
export function AdapterIcon({ quality, size = 13 }: MarkProps) {
  const { t } = useTranslation()
  if (!quality || quality.adapter === 'unknown') return null
  const Icon = quality.adapter === 'wifi' ? Wifi : Cable
  const label = t(`connection.${quality.adapter}`)
  return (
    <Text tone="muted" role="img" title={label} aria-label={label} style={{ display: 'inline-flex', flexShrink: 0 }}>
      <Icon size={size} />
    </Text>
  )
}

/** Shows nothing while the connection is steady. */
export function UnstableMark({ quality, size = 12 }: MarkProps) {
  const { t } = useTranslation()
  if (!quality?.issue) return null
  const reason = t(`connection.${quality.issue}`, { percent: quality.lossPercent, ms: Math.round(quality.jitterMs) })
  return (
    <Row gap="xs" title={reason} aria-label={`${t('connection.unstable')}: ${reason}`} style={{ flexShrink: 0 }}>
      <Text tone="warn" style={{ display: 'inline-flex' }}><TriangleAlert size={size} /></Text>
      <Text size="xs" tone="warn">{t('connection.unstable')}</Text>
    </Row>
  )
}
