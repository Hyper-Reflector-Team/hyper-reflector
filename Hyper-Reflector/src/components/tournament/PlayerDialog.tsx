import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Pencil, UserMinus } from 'lucide-react'
import { isStillIn } from '../../tournaments/bracketEngine'
import { findCurrentMatch, getPools } from '../../tournaments/pools'
import { getStandingRows } from '../../tournaments/standings'
import { checkNewName, getDisqualified, newGuestUid, type TournamentAction } from '../../tournaments/tournamentRules'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import type { TournamentRegistration, TournamentView } from '../../types'
import { Button, ErrorText, Grid, Heading, IconButton, Modal, Row, Stack, Text } from '../../ui'
import { ConfirmButton } from './ConfirmButton'
import { PlayerSearchBox } from './PlayerSearchBox'
import { ResultTags, WhereBadge } from './standingParts'

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Stack gap="none">
      <Text size="xs" tone="muted">{label}</Text>
      <Text bold>{children}</Text>
    </Stack>
  )
}

type PlayerDialogProps = {
  view: TournamentView
  player: TournamentRegistration
  isOrganizer: boolean
  problem: string | null
  onAct: (action: TournamentAction) => void
  /** Leave out to only change names. */
  onSearch?: TournamentSource['searchPlayers']
  onShowMatch: (matchId: string) => void
  /** Leave out when there is no profile to show. */
  onOpenProfile?: () => void
  onClose: () => void
}

/** How one player is doing. The organizer can also rename or disqualify them here. */
export function PlayerDialog({ view, player, isOrganizer, problem, onAct, onSearch, onShowMatch, onOpenProfile, onClose }: PlayerDialogProps) {
  const { t } = useTranslation()
  const { tournament, registrations, matches } = view
  const { uid, userName } = player
  const [isEditing, setEditing] = useState(false)
  const [nameError, setNameError] = useState<string | null>(null)
  // An older problem is not about anything done here.
  const [hasActed, setHasActed] = useState(false)

  const { status } = tournament
  const notStarted = status === 'registration_open' || status === 'seeding'
  const isRunning = status === 'in_progress' || status === 'paused'
  const row = notStarted ? undefined : getStandingRows(matches, getDisqualified(registrations)).find((r) => r.uid === uid)
  const next = isRunning && !player.isDisqualified ? findCurrentMatch(matches, uid) : undefined
  const opponent = next?.slot1?.uid === uid ? next?.slot2 : next?.slot1

  const act = (action: TournamentAction) => {
    setHasActed(true)
    onAct(action)
  }
  const stopEditing = () => {
    setEditing(false)
    setNameError(null)
  }
  /** Always says false, so that the box keeps its text until it is gone. */
  const withNewName = (text: string, change: (name: string) => void) => {
    try {
      change(checkNewName(registrations, uid, text))
      stopEditing()
    } catch (error) {
      setNameError(error instanceof Error ? error.message : String(error))
    }
    return false
  }
  const hasAccount = !player.isGuest && !player.isMock

  const organizerButton = !isOrganizer ? null
    : notStarted ? (
      <ConfirmButton
        label={t('tournamentPage.removeFromTournament')}
        confirmLabel={t('tournamentPage.clickAgain')}
        onConfirm={() => {
          onAct({ type: 'removePlayer', uid })
          onClose()
        }}
      />
    )
    : player.isDisqualified && status !== 'cancelled' ? (
      <Button type="button" onClick={() => act({ type: 'bringBack', uid })}>{t('tournamentPage.bringBack')}</Button>
    )
    : isRunning && isStillIn(matches, uid) ? (
      <ConfirmButton
        label={t('tournamentPage.disqualify')}
        confirmLabel={t('tournamentPage.clickAgain')}
        onConfirm={() => act({ type: 'disqualify', uid })}
      />
    )
    : null

  return (
    <Modal
      title={t('tournamentPage.player')}
      width={420}
      closeLabel={t('tournamentPage.close')}
      closeOnBackdrop
      onClose={onClose}
      footer={(onOpenProfile || organizerButton) && (
        <Row grow justify="end" wrap>
          {onOpenProfile && <Button type="button" onClick={onOpenProfile}>{t('tournamentPage.viewProfile')}</Button>}
          {organizerButton}
        </Row>
      )}
    >
      <Stack gap="md">
        {!isEditing ? (
          <Row style={{ minHeight: 34 }}>
            <Heading as="h3" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{userName}</Heading>
            {(player.tag || !hasAccount) && (
              <Text size="sm" tone="muted" style={{ whiteSpace: 'nowrap' }}>
                {player.tag ? `#${player.tag}` : t(player.isMock ? 'tournamentPage.mockLabel' : 'tournamentPage.noAccount')}
              </Text>
            )}
            {isOrganizer && (
              <IconButton
                type="button"
                size="sm"
                variant="ghost"
                title={t('tournamentPage.changeName')}
                aria-label={t('tournamentPage.changeName')}
                onClick={() => setEditing(true)}
              >
                <Pencil size={13} />
              </IconButton>
            )}
            {row && <WhereBadge row={row} pools={getPools(matches)} />}
          </Row>
        ) : (
          <Stack gap="xs">
            <PlayerSearchBox
              onSearch={onSearch}
              takenUids={registrations.map((r) => r.uid)}
              initialText={userName}
              submitLabel={t('tournamentPage.save')}
              firstOption={{
                key: 'rename',
                label: (name) => t('tournamentPage.onlyChangeName', { name }),
                icon: <Pencil size={14} style={{ flexShrink: 0 }} />,
                onPick: (text) => withNewName(text, (name) => {
                  if (name !== userName) act({ type: 'renamePlayer', uid, userName: name })
                }),
              }}
              lastOption={hasAccount ? {
                key: 'unlink',
                label: (name) => t('tournamentPage.useWithoutAccount', { name }),
                icon: <UserMinus size={14} style={{ flexShrink: 0 }} />,
                onPick: (text) => withNewName(text, (name) =>
                  act({ type: 'unlinkPlayer', uid, userName: name, newUid: newGuestUid() })),
              } : undefined}
              onPick={(account) => {
                act({ type: 'linkPlayer', uid, player: account })
                stopEditing()
                return false
              }}
              onType={() => setNameError(null)}
              onCancel={stopEditing}
            />
            <Text size="xs" tone={nameError ? 'bad' : 'muted'}>
              {nameError ?? t(onSearch ? 'tournamentPage.linkPlayerHint' : 'tournamentPage.changeNameHint')}
            </Text>
          </Stack>
        )}
        {hasActed && problem && <ErrorText>{problem}</ErrorText>}
        <Grid columns="repeat(4, minmax(0, 1fr))">
          {row && <Fact label={t('tournamentPage.rank')}>{row.rank ?? '—'}</Fact>}
          <Fact label={t('tournamentPage.seed')}>{registrations.indexOf(player) + 1}</Fact>
          {row && <Fact label={t('tournamentPage.winsAndLosses')}>{row.wins}–{row.losses}</Fact>}
          {row && <Fact label={t('tournamentPage.games')}>{row.gamesWon}–{row.gamesLost}</Fact>}
        </Grid>
        {(next?.status === 'ready' || next?.status === 'pending') && (
          <Fact label={t('tournamentPage.nextOpponent')}>
            {opponent?.userName ?? t('tournamentPage.notDecidedYet')}
          </Fact>
        )}
        {!!row?.results.length && (
          <Stack gap="xs">
            <Text size="xs" tone="muted">{t('tournamentPage.results')}</Text>
            <ResultTags results={row.results} onShowMatch={onShowMatch} />
          </Stack>
        )}
      </Stack>
    </Modal>
  )
}
