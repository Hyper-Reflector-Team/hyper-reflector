import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FormCard } from '../components/FormCard'
import { CodeMatchPanel } from '../components/CodeMatchPanel'
import { RomPathPicker } from '../components/RomPathPicker'
import { Button, Field, Input } from '../ui'
import { useGuestMatch } from '../hooks/useGuestMatch'
import { ensureDefaultEmulatorPath, isTauriEnv } from '../utils/pathSettings'
import { validateName } from '../utils/validation'

export function GuestPlayPage({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const { codeMatch, isInMatch } = useGuestMatch(name)

  useEffect(() => {
    if (!isTauriEnv()) return
    ensureDefaultEmulatorPath().catch(err => console.error('Could not find the emulator', err))
  }, [])

  const checkName = () => {
    const error = name.trim() ? validateName(name) : null
    setNameError(error)
    return !error
  }

  return (
    <FormCard title={t('codeMatch.title')} subtitle={t('codeMatch.guestSubtitle')}>
      <Field label={t('codeMatch.name')} error={nameError}>
        <Input
          value={name}
          placeholder={t('codeMatch.guest')}
          aria-invalid={!!nameError}
          onChange={e => { setName(e.target.value); setNameError(null) }}
        />
      </Field>
      <CodeMatchPanel codeMatch={codeMatch} isInMatch={isInMatch} onBeforeStart={checkName} />
      <RomPathPicker />
      <Button type="button" variant="link" onClick={onBack}>{t('codeMatch.back')}</Button>
    </FormCard>
  )
}
