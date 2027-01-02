import { useTranslation } from 'react-i18next'
import { useConnectionLabel } from '../hooks/useConnectionLabel'
import type { ConnectionQuality } from '../pings/connectionQuality'
import { HoverTip, Text } from '../ui'

/** "Wired connection" or "On Wi-Fi", with what is wrong with it on hover. */
export function ConnectionType({ quality }: { quality?: ConnectionQuality }) {
  const { t } = useTranslation()
  const details = useConnectionLabel(quality)
  const type = t(`connection.${quality?.adapter ?? 'unknown'}`)
  if (!quality?.issue) return <Text size="xs" tone="muted">{type}</Text>
  return (
    <HoverTip label={details} wrapsText>
      <Text size="xs" tone="warn">{`${type} · ${t('connection.unstable')}`}</Text>
    </HoverTip>
  )
}
