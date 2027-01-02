import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CodeMatch } from '../hooks/useCodeMatch'
import { DEFAULT_GAME_ROM } from '../games'
import { GameSelect } from './GameSelect'
import { Button, ErrorText, Field, Input, Stack, Text } from '../ui'

type FormProps = {
  codeMatch: CodeMatch
  isDirect?: boolean
  /** Runs before a code is made or joined; return false to stop. */
  onBeforeStart?: () => boolean
}

export function CodeMatchError({ codeMatch: { state } }: { codeMatch: CodeMatch }) {
  const { t } = useTranslation()
  return (
    <ErrorText>
      {state.error && t(`codeMatch.errors.${state.error}`, { defaultValue: t('codeMatch.errors.unknown') })}
    </ErrorText>
  )
}

export function WaitingCode({ codeMatch: { state, cancelCode } }: { codeMatch: CodeMatch }) {
  const { t } = useTranslation()
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const { code } = state
  if (!code) return null

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedCode(code)
    } catch (err) {
      console.error('Could not copy the code', err)
    }
  }

  return (
    <Stack gap="md" style={{ textAlign: 'center' }}>
      <Text as="p" size="sm" tone="muted">{t('codeMatch.shareCode')}</Text>
      <Text as="p" size="xl" tone="accent" bold mono style={{ userSelect: 'text' }}>{code}</Text>
      <Button type="button" variant="primary" block onClick={() => void copyCode()}>
        {copiedCode === code ? t('codeMatch.copied') : t('codeMatch.copy')}
      </Button>
      <Button type="button" block onClick={cancelCode}>{t('codeMatch.cancel')}</Button>
    </Stack>
  )
}

export function CreateCodeForm({ codeMatch: { state, createCode }, isDirect = false, onBeforeStart }: FormProps) {
  const { t } = useTranslation()
  const [game, setGame] = useState(DEFAULT_GAME_ROM)
  return (
    <Stack gap="md">
      <GameSelect label={t('codeMatch.game')} value={game} onChange={setGame} />
      <Button
        type="button"
        variant="primary"
        block
        disabled={state.status === 'pending'}
        onClick={() => { if (!onBeforeStart || onBeforeStart()) createCode(game, isDirect) }}
      >
        {t('codeMatch.create')}
      </Button>
    </Stack>
  )
}

export function JoinCodeForm({ codeMatch: { state, joinCode }, isDirect = false, onBeforeStart }: FormProps) {
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const code = input.trim()
  const isBusy = state.status === 'pending' || state.status === 'waiting'
  return (
    <Stack
      as="form"
      gap="md"
      onSubmit={(e: React.FormEvent) => {
        e.preventDefault()
        if (code && !isBusy && (!onBeforeStart || onBeforeStart())) joinCode(code, isDirect)
      }}
    >
      <Field label={t('codeMatch.enterCode')}>
        <Input value={input} disabled={isBusy} placeholder="XXXX-XXXX" onChange={e => setInput(e.target.value)} />
      </Field>
      <Button type="submit" block disabled={isBusy || !code}>{t('codeMatch.join')}</Button>
    </Stack>
  )
}
