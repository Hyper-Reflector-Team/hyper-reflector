import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CodeMatchCard } from '../components/CodeMatchCard'
import { CodeMatchPanel } from '../components/CodeMatchPanel'
import { LabInput } from '../components/LabInput'
import { RomPathPicker } from '../components/RomPathPicker'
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
    <CodeMatchCard subtitle={t('codeMatch.guestSubtitle')}>
      <div className="flex flex-col gap-1">
        <LabInput
          label={t('codeMatch.name')}
          value={name}
          placeholder={t('codeMatch.guest')}
          onChange={value => { setName(value); setNameError(null) }}
        />
        {nameError && <p className="text-xs" style={{ color: '#f87171' }}>{nameError}</p>}
      </div>
      <CodeMatchPanel codeMatch={codeMatch} isInMatch={isInMatch} onBeforeStart={checkName} />
      <RomPathPicker />
      <button className="text-xs text-left transition-opacity hover:opacity-70" style={{ color: 'var(--v2-accent)' }} onClick={onBack}>
        {t('codeMatch.back')}
      </button>
    </CodeMatchCard>
  )
}
