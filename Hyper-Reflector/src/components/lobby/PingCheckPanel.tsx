import { Activity } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { V2User } from '../../types'
import type { PingRecord } from '../../pings/pingRecords'
import { Row, Section, Stack, Text } from '../../ui'

type PingCheckPanelProps = { pings: PingRecord[]; users: V2User[] }

/** Compares real pings with what the server guessed, to see whether the guesses need adjusting. */
export function PingCheckPanel({ pings, users }: PingCheckPanelProps) {
  const { t } = useTranslation()
  const names = new Map(users.map((user) => [user.uid, user.userName]))
  const compared = pings.filter(({ source, estimate }) => source === 'measured' && estimate !== undefined)

  return (
    <Section title={t('pingCheck.title')} icon={Activity}>
      <Text as="p" size="sm" tone="muted">{t(compared.length ? 'pingCheck.hint' : 'pingCheck.empty')}</Text>
      <Stack as="ul" gap="xs" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
        {compared.map(({ id, ping, estimate }) => (
          <Row as="li" key={id} justify="space-between" gap="md">
            <Text truncate>{names.get(id) ?? id}</Text>
            <Text size="sm" tone="muted" style={{ flexShrink: 0 }}>
              {t('pingCheck.result', { measured: Math.round(Number(ping)), estimated: Math.round(Number(estimate)) })}
            </Text>
          </Row>
        ))}
      </Stack>
    </Section>
  )
}
