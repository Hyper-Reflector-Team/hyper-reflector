import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CodeMatch } from '../hooks/useCodeMatch'
import { DEFAULT_GAME_ROM } from '../games'
import { GameSelect } from './GameSelect'
import { LabInput } from './LabInput'

type CodeMatchPanelProps = {
  codeMatch: CodeMatch
  isInMatch: boolean
  /** Runs before a code is made or joined; return false to stop. */
  onBeforeStart?: () => boolean
}

type PanelButtonProps = {
  children: React.ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  disabled?: boolean
  secondary?: boolean
}

function PanelButton({ children, onClick, type = 'button', disabled, secondary }: PanelButtonProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="w-full rounded border py-2 text-sm font-medium transition-opacity hover:opacity-80 disabled:opacity-40 disabled:cursor-not-allowed"
      style={
        secondary
          ? { background: 'transparent', borderColor: 'var(--v2-border)', color: 'var(--v2-text)' }
          : { background: 'var(--v2-accent)', borderColor: 'var(--v2-accent)', color: 'var(--v2-accent-fg)' }
      }
    >
      {children}
    </button>
  )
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
    return <p className="text-sm text-center" style={{ color: 'var(--v2-text)' }}>{t('codeMatch.inMatch')}</p>
  }

  if (state.status === 'waiting' && state.code) {
    return (
      <div className="flex flex-col gap-3 text-center">
        <p className="text-xs" style={{ color: 'var(--v2-muted)' }}>{t('codeMatch.shareCode')}</p>
        <p className="text-2xl font-mono font-bold tracking-wider select-text" style={{ color: 'var(--v2-accent)' }}>
          {state.code}
        </p>
        <PanelButton onClick={() => void copyCode()}>
          {copiedCode === state.code ? t('codeMatch.copied') : t('codeMatch.copy')}
        </PanelButton>
        <PanelButton secondary onClick={cancelCode}>{t('codeMatch.cancel')}</PanelButton>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      {state.error && (
        <p role="alert" className="text-xs" style={{ color: '#f87171' }}>
          {t(`codeMatch.errors.${state.error}`, { defaultValue: t('codeMatch.errors.unknown') })}
        </p>
      )}
      <div className="flex flex-col gap-3">
        <GameSelect label={t('codeMatch.game')} value={game} onChange={setGame} />
        <PanelButton disabled={isPending} onClick={() => { if (canStart()) createCode(game) }}>
          {t('codeMatch.create')}
        </PanelButton>
      </div>
      <form
        className="flex flex-col gap-3 pt-5 border-t"
        style={{ borderColor: 'var(--v2-border)' }}
        onSubmit={e => {
          e.preventDefault()
          if (input.trim() && canStart()) joinCode(input.trim())
        }}
      >
        <LabInput label={t('codeMatch.enterCode')} value={input} onChange={setInput} placeholder="XXXX-XXXX" />
        <PanelButton type="submit" secondary disabled={isPending || !input.trim()}>
          {t('codeMatch.join')}
        </PanelButton>
      </form>
      <p className="text-xs" style={{ color: 'var(--v2-muted)' }}>{t('codeMatch.addressNotice')}</p>
    </div>
  )
}
