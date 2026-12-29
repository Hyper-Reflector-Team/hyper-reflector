import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CodeMatch } from '../hooks/useCodeMatch'
import { DEFAULT_GAME_ROM } from '../games'
import { GameSelect } from './GameSelect'
import { Button, Divider, ErrorText, Field, Input, Stack, Text } from '../ui'

type CodeMatchPanelProps = {
  codeMatch: CodeMatch
  isInMatch: boolean
  /** Runs before a code is made or joined; return false to stop. */
  onBeforeStart?: () => boolean
}

export function CodeMatchPanel({ codeMatch, isInMatch, onBeforeStart }: CodeMatchPanelProps) {
  const { t } = useTranslation()
  const { state, createCode, joinCode, cancelCode } = codeMatch
  const [game, setGame] = useState(DEFAULT_GAME_ROM)
  const [input, setInput] = useState('')
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const isPending = state.status === 'pending'
  const canStart = () => !onBeforeStart || onBeforeStart()

  const copyCode = async () => {
    if (!state.code) return
    try {
      await navigator.clipboard.writeText(state.code)
      setCopiedCode(state.code)
    } catch (err) {
      console.error('Could not copy the code', err)
    }
  }

  if (isInMatch) {
    return <Text as="p" style={{ textAlign: 'center' }}>{t('codeMatch.inMatch')}</Text>
  }

  if (state.status === 'waiting' && state.code) {
    return (
      <Stack gap="md" style={{ textAlign: 'center' }}>
        <Text as="p" size="sm" tone="muted">{t('codeMatch.shareCode')}</Text>
        <Text as="p" size="xl" tone="accent" bold mono style={{ userSelect: 'text' }}>{state.code}</Text>
        <Button type="button" variant="primary" block onClick={() => void copyCode()}>
          {copiedCode === state.code ? t('codeMatch.copied') : t('codeMatch.copy')}
        </Button>
        <Button type="button" block onClick={cancelCode}>{t('codeMatch.cancel')}</Button>
      </Stack>
    )
  }

  return (
    <Stack gap="lg">
      <ErrorText>
        {state.error && t(`codeMatch.errors.${state.error}`, { defaultValue: t('codeMatch.errors.unknown') })}
      </ErrorText>
      <Stack gap="md">
        <GameSelect label={t('codeMatch.game')} value={game} onChange={setGame} />
        <Button
          type="button"
          variant="primary"
          block
          disabled={isPending}
          onClick={() => { if (canStart()) createCode(game) }}
        >
          {t('codeMatch.create')}
        </Button>
      </Stack>
      <Divider />
      <Stack
        as="form"
        gap="md"
        onSubmit={(e: React.FormEvent) => {
          e.preventDefault()
          if (input.trim() && canStart()) joinCode(input.trim())
        }}
      >
        <Field label={t('codeMatch.enterCode')}>
          <Input value={input} placeholder="XXXX-XXXX" onChange={e => setInput(e.target.value)} />
        </Field>
        <Button type="submit" block disabled={isPending || !input.trim()}>{t('codeMatch.join')}</Button>
      </Stack>
      <Text as="p" size="sm" tone="muted">{t('codeMatch.addressNotice')}</Text>
    </Stack>
  )
}
