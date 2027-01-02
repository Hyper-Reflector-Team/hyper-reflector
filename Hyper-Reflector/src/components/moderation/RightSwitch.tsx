import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { errorText } from '../../moderation/text'
import { ErrorText, Row, Stack, Switch, Text } from '../../ui'

type RightSwitchProps = {
  label: string
  hint: string
  initial: boolean
  /** Shown on and can't be changed. */
  locked?: boolean
  onSave: (on: boolean) => Promise<unknown>
}

/** Gives a player a right or takes it away, and saves straight away. */
export function RightSwitch({ label, hint, initial, locked = false, onSave }: RightSwitchProps) {
  const { t } = useTranslation()
  const [checked, setChecked] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const change = async (next: boolean) => {
    setChecked(next)
    setSaving(true)
    setError(null)
    try {
      await onSave(next)
    } catch (err) {
      console.error(`[moderation] Could not change "${label}":`, err)
      setChecked(!next)
      setError(errorText(t, err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Row gap="md">
      <Switch label={label} checked={locked || checked} disabled={locked || saving} onChange={(next) => void change(next)} />
      <Stack gap="none">
        <Text>{label}</Text>
        <Text size="sm" tone="muted">{hint}</Text>
        <ErrorText>{error}</ErrorText>
      </Stack>
    </Row>
  )
}
