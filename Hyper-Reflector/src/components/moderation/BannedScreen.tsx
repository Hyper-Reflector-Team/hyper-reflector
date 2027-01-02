import { useTranslation } from 'react-i18next'
import { untilText } from '../../moderation/text'
import type { Ban } from '../../moderation/types'
import { Button, Centered, Heading, Panel, Row, Stack, Text } from '../../ui'

type BannedScreenProps = { ban: Ban; onRetry: () => void; onSignOut: () => void }

export function BannedScreen({ ban, onRetry, onSignOut }: BannedScreenProps) {
  const { t } = useTranslation()
  return (
    <Centered>
      <Panel role="alert" style={{ width: 420, maxWidth: '100%' }}>
        <Stack gap="md" pad="lg">
          <Heading as="h1">{t(ban.isNetwork ? 'moderation.networkBlocked' : 'moderation.banned')}</Heading>
          <Text as="p">{untilText(t, ban.until)}</Text>
          {ban.reason && <Text as="p" tone="muted" style={{ overflowWrap: 'anywhere' }}>{t('moderation.reasonGiven', { reason: ban.reason })}</Text>}
          {ban.isNetwork && <Text as="p" tone="muted">{t('moderation.networkBlockedHint')}</Text>}
          <Row>
            <Button type="button" onClick={onRetry}>{t('moderation.tryAgain')}</Button>
            <Button type="button" variant="ghost" onClick={onSignOut}>{t('site.signOut')}</Button>
          </Row>
        </Stack>
      </Panel>
    </Centered>
  )
}
