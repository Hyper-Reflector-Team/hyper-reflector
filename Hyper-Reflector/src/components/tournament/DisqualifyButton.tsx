import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isStillIn } from '../../tournaments/bracketEngine'
import type { TournamentAction } from '../../tournaments/tournamentRules'
import type { TournamentMatch, TournamentRegistration } from '../../types'
import { Button, ErrorText, Heading, Input, Modal, Row, Stack, Text } from '../../ui'
import { fuzzyFilter } from '../../utils/fuzzyMatch'
import { ConfirmButton } from './ConfirmButton'

type DisqualifyButtonProps = {
  registrations: TournamentRegistration[]
  matches: TournamentMatch[]
  /** Once it is over, players can only be brought back. */
  isOver: boolean
  problem: string | null
  size?: 'sm' | 'md'
  onAct: (action: TournamentAction) => void
}

/** Opens the list of players who can be disqualified or brought back. */
export function DisqualifyButton({ registrations, matches, isOver, problem, size, onAct }: DisqualifyButtonProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  // An older problem is not about anything done here.
  const [hasActed, setHasActed] = useState(false)

  const out = registrations.filter((r) => r.isDisqualified)
  if (isOver && out.length === 0 && !open) return null
  const stillIn = isOver ? [] : registrations.filter((r) => !r.isDisqualified && isStillIn(matches, r.uid))
  const find = (players: TournamentRegistration[]) => (text.trim() ? fuzzyFilter(players, text, (p) => p.userName) : players)
  const act = (action: TournamentAction) => {
    setHasActed(true)
    onAct(action)
  }

  const list = (title: string, players: TournamentRegistration[], button: (player: TournamentRegistration) => React.ReactNode) =>
    players.length > 0 && (
      <Stack gap="xs">
        <Heading as="h3">{title}</Heading>
        {players.map((player) => (
          <Row key={player.uid} justify="space-between" data-dq={player.userName}>
            <Text truncate>{player.userName}</Text>
            {button(player)}
          </Row>
        ))}
      </Stack>
    )
  const [foundOut, foundIn] = [find(out), find(stillIn)]

  return (
    <>
      <Button
        type="button"
        size={size}
        onClick={() => {
          setText('')
          setHasActed(false)
          setOpen(true)
        }}
      >
        {t('tournamentPage.disqualifyPlayers')}
      </Button>
      {open && (
        <Modal
          title={t('tournamentPage.disqualifyPlayers')}
          width={420}
          height={480}
          closeLabel={t('tournamentPage.close')}
          closeOnBackdrop
          onClose={() => setOpen(false)}
        >
          <Stack gap="md">
            <Text as="p" size="sm" tone="muted">{t('tournamentPage.disqualifyHint')}</Text>
            <Input
              type="search"
              data-autofocus
              aria-label={t('tournamentPage.findPlayer')}
              placeholder={t('tournamentPage.findPlayer')}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {hasActed && problem && <ErrorText>{problem}</ErrorText>}
            {list(t('tournamentPage.disqualified'), foundOut, ({ uid, userName }) => (
              <Button
                type="button"
                size="sm"
                aria-label={t('tournamentPage.bringBackPlayer', { name: userName })}
                onClick={() => act({ type: 'bringBack', uid })}
              >
                {t('tournamentPage.bringBack')}
              </Button>
            ))}
            {list(t('tournamentPage.stillPlaying'), foundIn, ({ uid, userName }) => (
              <ConfirmButton
                size="sm"
                label={t('tournamentPage.disqualify')}
                confirmLabel={t('tournamentPage.clickAgain')}
                title={t('tournamentPage.disqualifyPlayer', { name: userName })}
                onConfirm={() => act({ type: 'disqualify', uid })}
              />
            ))}
            {foundOut.length + foundIn.length === 0 && <Text tone="muted">{t('tournamentPage.nobodyFound')}</Text>}
          </Stack>
        </Modal>
      )}
    </>
  )
}
