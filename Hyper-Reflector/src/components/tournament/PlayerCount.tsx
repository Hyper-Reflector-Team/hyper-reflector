import { useTranslation } from 'react-i18next'
import { Stack, Text } from '../../ui'

/** How many players signed up, as a large number. */
export function PlayerCount({ count, max }: { count: number; max?: number | null }) {
  const { t } = useTranslation()
  return (
    <Stack gap="none" style={{ flexShrink: 0, minWidth: 80, textAlign: 'right', lineHeight: 1.2, whiteSpace: 'nowrap' }}>
      <Text size="xl" bold>
        {count}
        {max ? <Text size="lg" tone="muted"> / {max}</Text> : null}
      </Text>
      <Text size="xs" tone="muted">{t('tournamentPage.playersSignedUp', { count })}</Text>
    </Stack>
  )
}
