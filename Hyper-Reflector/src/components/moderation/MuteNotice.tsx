import { useTranslation } from 'react-i18next'
import { untilText } from '../../moderation/text'
import type { Mute } from '../../moderation/types'
import { Stack, Text } from '../../ui'

/** Goes where a muted player would type. */
export function MuteNotice({ mute }: { mute: Mute }) {
  const { t } = useTranslation()
  return (
    <Stack grow gap="none" role="status">
      <Text size="sm" tone="warn">{t('moderation.youAreMuted')} {untilText(t, mute.until)}</Text>
      {mute.reason && (
        <Text size="sm" tone="muted" style={{ overflowWrap: 'anywhere' }}>{t('moderation.reasonGiven', { reason: mute.reason })}</Text>
      )}
    </Stack>
  )
}
