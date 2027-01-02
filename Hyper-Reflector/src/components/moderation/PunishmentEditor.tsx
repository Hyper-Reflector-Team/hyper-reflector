import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorText, lengthText, untilText } from '../../moderation/text'
import type { Punishment, PunishmentKind } from '../../moderation/types'
import { Button, ErrorText, Field, Input, Row, Select, Stack, Text } from '../../ui'

const LENGTHS: Record<PunishmentKind, (number | null)[]> = {
  mute: [10, 60, 1440, 10_080, null],
  ban: [1440, 10_080, 43_200, null],
}
const MAX_REASON_LENGTH = 200

type PunishmentEditorProps = {
  kind: PunishmentKind
  current: Punishment | null
  onPunish: (minutes: number | null, reason: string) => Promise<void>
  onLift: () => Promise<void>
}

/** Mutes or bans a player, or shows the current one with a way to undo it. */
export function PunishmentEditor({ kind, current, onPunish, onLift }: PunishmentEditorProps) {
  const { t } = useTranslation()
  const [length, setLength] = useState(0)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const needsReason = kind === 'ban' && !reason.trim()

  const save = async (change: () => Promise<void>) => {
    setSaving(true)
    setError(null)
    try {
      await change()
      setReason('')
    } catch (err) {
      console.error(`[moderation] ${kind} failed:`, err)
      setError(errorText(t, err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Stack as="section" aria-label={t(`moderation.${kind}`)}>
      <Text as="h3" bold>{t(`moderation.${kind}`)}</Text>
      <Text as="p" size="sm" tone="muted">{t(`moderation.${kind}Hint`)}</Text>
      {current ? (
        <Row justify="space-between">
          <Stack gap="none">
            <Text size="sm">{untilText(t, current.until)}</Text>
            <Text size="sm" tone="muted" style={{ overflowWrap: 'anywhere' }}>
              {[t('moderation.by', { name: current.byName }), current.reason].filter(Boolean).join(' · ')}
            </Text>
          </Stack>
          <Button type="button" disabled={saving} onClick={() => void save(onLift)}>{t(`moderation.un${kind}`)}</Button>
        </Row>
      ) : (
        <Row align="end">
          <Field label={t('moderation.lengthLabel')}>
            <Select value={length} disabled={saving} onChange={(e) => setLength(Number(e.target.value))} style={{ width: 130 }}>
              {LENGTHS[kind].map((minutes, index) => <option key={index} value={index}>{lengthText(t, minutes)}</option>)}
            </Select>
          </Field>
          <div style={{ flex: 1 }}>
            <Field label={t(kind === 'ban' ? 'moderation.reason' : 'moderation.reasonOptional')}>
              <Input value={reason} maxLength={MAX_REASON_LENGTH} disabled={saving} onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
          <Button
            type="button"
            variant="danger"
            disabled={saving || needsReason}
            onClick={() => void save(() => onPunish(LENGTHS[kind][length], reason.trim()))}
          >
            {t(`moderation.${kind}`)}
          </Button>
        </Row>
      )}
      <ErrorText>{error}</ErrorText>
    </Stack>
  )
}
