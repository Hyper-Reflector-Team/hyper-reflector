import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Check, Copy } from 'lucide-react'
import type { CodeMatch, CodeMatchState } from '../hooks/useCodeMatch'
import { useNow } from '../hooks/useNow'
import { getGameName } from '../games'
import { useSettingsStore } from '../state/store'
import { GameSelect } from './GameSelect'
import { Button, ErrorText, Field, Input, Row, Stack, Text } from '../ui'

const Code = styled.output`
  display: flex;
  align-items: center;
  justify-content: center;
  height: ${({ theme }) => theme.control.md};
  color: ${({ theme }) => theme.colors.accent};
  font-family: ui-monospace, Consolas, monospace;
  font-size: 30px;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  letter-spacing: 3px;
  line-height: 1;
  user-select: text;
`

const CodeInput = styled(Input)`
  text-transform: uppercase;
`

function timeLeft(expiresAt: number, now: number) {
  const seconds = Math.max(0, Math.ceil((expiresAt - now) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

type FormProps = {
  codeMatch: CodeMatch
  isDirect?: boolean
  /** Runs before a code is made or joined; return false to stop. */
  onBeforeStart?: () => boolean
}

function CodeMatchError({ state, from }: { state: CodeMatchState; from: 'create' | 'join' }) {
  const { t } = useTranslation()
  if (!state.error || (state.from ?? 'create') !== from) return null
  return <ErrorText>{t(`codeMatch.errors.${state.error}`, { defaultValue: t('codeMatch.errors.unknown') })}</ErrorText>
}

/** As tall as the form it replaces, so nothing moves when the code appears. */
function WaitingCode({ codeMatch: { state, cancelCode } }: { codeMatch: CodeMatch }) {
  const { t } = useTranslation()
  const now = useNow(1000)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const { code, expiresAt } = state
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
    <Stack gap="md">
      <Text as="p" size="sm" tone="muted">{t('codeMatch.shareCode')}</Text>
      <Stack gap="xs">
        <Row justify="space-between">
          <Text size="sm" tone="muted" truncate>{getGameName(state.gameName)}</Text>
          {expiresAt && (
            <Text size="sm" tone="muted" style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
              {t('codeMatch.timeLeft', { time: timeLeft(expiresAt, now) })}
            </Text>
          )}
        </Row>
        <Code>{code}</Code>
      </Stack>
      <Row>
        <Button type="button" variant="primary" block onClick={() => void copyCode()}>
          {copiedCode === code ? <Check size={14} /> : <Copy size={14} />}
          {copiedCode === code ? t('codeMatch.copied') : t('codeMatch.copy')}
        </Button>
        <Button type="button" block onClick={cancelCode}>{t('codeMatch.cancel')}</Button>
      </Row>
    </Stack>
  )
}

/** Makes a code, then shows it until someone joins. */
export function CreateCodeForm({ codeMatch, isDirect = false, onBeforeStart }: FormProps) {
  const { t } = useTranslation()
  const game = useSettingsStore((s) => s.codeMatchGame)
  const setGame = useSettingsStore((s) => s.setCodeMatchGame)
  const { state, createCode } = codeMatch
  if (state.status === 'waiting') return <WaitingCode codeMatch={codeMatch} />
  return (
    <Stack gap="md">
      <Text as="p" size="sm" tone="muted">{t('codeMatch.createHint')}</Text>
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
      <CodeMatchError state={state} from="create" />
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
      <Text as="p" size="sm" tone="muted">{t('codeMatch.joinHint')}</Text>
      <Field label={t('codeMatch.code')}>
        <CodeInput value={input} disabled={isBusy} placeholder="XXXX-XXXX" onChange={e => setInput(e.target.value)} />
      </Field>
      <Button type="submit" variant={code ? 'primary' : undefined} block disabled={isBusy || !code}>{t('codeMatch.join')}</Button>
      <CodeMatchError state={state} from="join" />
    </Stack>
  )
}
