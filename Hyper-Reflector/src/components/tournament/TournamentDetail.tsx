import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { ArrowLeft, Link, Pencil, RefreshCcw, Shuffle, Trash2 } from 'lucide-react'
import { getGameName } from '../../games'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import { detectBrowserTimezone, formatInZone, formatViewerLocal } from '../../utils/timezone'
import {
  Badge, Button, Centered, ErrorText, Heading, IconButton, Input, Page, Panel, Row, Section, Spinner, Stack, Text,
} from '../../ui'
import { AddPlayerBox } from './AddPlayerBox'
import { BracketView } from './BracketView'
import { FORMAT_LABELS } from './formats'
import { SeedList } from './SeedList'
import { STATUS } from './TournamentCard'
import { TournamentDialog } from './TournamentDialog'
import { useTournamentView } from './useTournamentView'

const Blocker = styled.div`
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
`

/** Asks for a second click before doing something that cannot be undone. */
function ConfirmButton({ label, confirmLabel, disabled, onConfirm }: {
  label: React.ReactNode
  confirmLabel: React.ReactNode
  disabled?: boolean
  onConfirm: () => void
}) {
  const [asked, setAsked] = useState(false)
  return (
    <Button
      type="button"
      variant={asked ? 'danger' : 'secondary'}
      disabled={disabled}
      onBlur={() => setAsked(false)}
      onClick={() => {
        setAsked(!asked)
        if (asked) onConfirm()
      }}
    >
      {asked ? confirmLabel : label}
    </Button>
  )
}

function shuffled<T>(items: T[]) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

type TournamentDetailProps = {
  tournamentId: string
  source: TournamentSource
  currentUid: string | null
  /** The tournament is loaded again whenever this is different. */
  refreshSignal?: unknown
  onBack: () => void
  /** Set when a signed-out visitor can sign in from here. */
  onNeedSignIn?: () => void
}

export function TournamentDetail({
  tournamentId, source, currentUid, refreshSignal, onBack, onNeedSignIn,
}: TournamentDetailProps) {
  const { t } = useTranslation()
  const { view, failed, reload } = useTournamentView(source, tournamentId, refreshSignal)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [mockCount, setMockCount] = useState('4')
  const [linkCopied, setLinkCopied] = useState(false)

  const run = async (action: () => Promise<{ error?: string } | void>) => {
    setBusy(true)
    setError(null)
    try {
      const failure = (await action())?.error
      if (failure) setError(failure)
      await reload()
      return !failure
    } finally {
      setBusy(false)
    }
  }

  const backButton = (
    <Button type="button" variant="ghost" onClick={onBack}>
      <ArrowLeft size={14} /> {t('tournamentPage.backToTournaments')}
    </Button>
  )

  if (!view) {
    if (!failed) return <Centered><Spinner /></Centered>
    return (
      <Centered>
        <Stack align="center">
          <Text tone="muted">{t('tournamentPage.loadFailed')}</Text>
          {backButton}
        </Stack>
      </Centered>
    )
  }

  const { tournament, registrations, matches } = view
  const { status } = tournament
  const isOpen = status === 'registration_open'
  const notStarted = isOpen || status === 'seeding'
  const isFinished = status === 'completed' || status === 'cancelled'
  const isOrganizer = source.isLocal || (!!currentUid && currentUid === tournament.organizerUid)
  const isRegistered = !!currentUid && registrations.some((r) => r.uid === currentUid)

  const setSeeds = (players: typeof registrations) => run(() => source.setSeeds(tournamentId, players.map((r) => r.uid)))
  const sortedBy = (value: (r: (typeof registrations)[number]) => number) =>
    [...registrations].sort((a, b) => value(a) - value(b))

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(source.getWebUrl!(tournamentId))
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 2000)
    } catch {
      setError(t('tournamentPage.copyFailed'))
    }
  }

  return (
    <Page width={940}>
      {busy && <Blocker><Spinner size={32} /></Blocker>}
      <Row justify="space-between" wrap>
        {backButton}
        <Row wrap>
          {source.getWebUrl && (
            <Button type="button" onClick={() => void copyLink()}>
              <Link size={13} /> {linkCopied ? t('tournamentPage.linkCopied') : t('tournamentPage.copyLink')}
            </Button>
          )}
          {source.remove ? (
            <ConfirmButton
              label={<><Trash2 size={13} /> {t('tournamentPage.deleteTournament')}</>}
              confirmLabel={t('tournamentPage.clickAgainToDelete')}
              onConfirm={async () => {
                const res = await source.remove!(tournamentId)
                if (res.error) setError(res.error)
                else onBack()
              }}
            />
          ) : (
            <Button type="button" disabled={busy} onClick={() => void run(async () => {})}>
              <RefreshCcw size={13} /> {t('playerProfilePage.refresh')}
            </Button>
          )}
        </Row>
      </Row>

      <Stack gap="xs">
        <Row wrap>
          <Heading as="h1">{tournament.name}</Heading>
          <Badge tone={STATUS[status].tone}>{t(STATUS[status].key)}</Badge>
          {isOrganizer && (
            <IconButton
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              title={t('tournamentPage.editTournament')}
              aria-label={t('tournamentPage.editTournament')}
              onClick={() => setEditOpen(true)}
            >
              <Pencil size={13} />
            </IconButton>
          )}
        </Row>
        <Text as="p" size="sm" tone="muted">
          {t(FORMAT_LABELS[tournament.format])} · {getGameName(tournament.gameName)}
        </Text>
        {tournament.description && <Text as="p" tone="muted">{tournament.description}</Text>}
        {tournament.startDate && (
          <Text as="p" size="sm" tone="muted">
            {t('tournamentPage.startsOn', { date: formatViewerLocal(tournament.startDate) })}
            {tournament.timezone && tournament.timezone !== detectBrowserTimezone() &&
              ` (${t('tournamentPage.organizerTime', { time: formatInZone(tournament.startDate, tournament.timezone) })})`}
          </Text>
        )}
      </Stack>

      <ErrorText>{error ?? (failed ? t('tournamentPage.refreshFailed') : null)}</ErrorText>

      {source.register && isOpen && (currentUid || onNeedSignIn) && (
        <Panel>
          <Row pad="md" justify="space-between">
            <Text tone="muted">
              {isRegistered
                ? t('tournamentPage.youAreRegistered')
                : t('tournamentPage.registeredCount', { count: registrations.length })}
            </Text>
            <Button
              type="button"
              variant={isRegistered ? 'secondary' : 'primary'}
              disabled={busy}
              onClick={() => {
                if (!currentUid) return onNeedSignIn?.()
                void run(() => (isRegistered ? source.withdraw!(tournamentId) : source.register!(tournamentId)))
              }}
            >
              {isRegistered
                ? t('tournamentPage.withdraw')
                : currentUid ? t('tournamentPage.register') : t('tournamentPage.signInToRegister')}
            </Button>
          </Row>
        </Panel>
      )}

      {notStarted && (
        <Section title={`${t('tournamentPage.players')} (${registrations.length})`}>
          {isOrganizer && (
            <AddPlayerBox
              disabled={busy}
              onSearch={source.searchPlayers}
              takenUids={registrations.map((r) => r.uid)}
              onAdd={(player) => run(() => source.addPlayer(tournamentId, player))}
            />
          )}
          {isOrganizer && registrations.length > 1 && (
            <Stack>
              <Text as="p" size="sm" tone="muted">
                {t(isOpen ? 'tournamentPage.seedingHint' : 'tournamentPage.seedingRemakesBracket')}
              </Text>
              <Row wrap>
                {!source.isLocal && (
                  <Button type="button" size="sm" disabled={busy} onClick={() => void setSeeds(sortedBy((r) => -r.accountElo))}>
                    {t('tournamentPage.seedByRating')}
                  </Button>
                )}
                <Button type="button" size="sm" disabled={busy} onClick={() => void setSeeds(sortedBy((r) => r.registeredAt ?? 0))}>
                  {t('tournamentPage.seedByRegistration')}
                </Button>
                <Button type="button" size="sm" disabled={busy} onClick={() => void setSeeds(shuffled(registrations))}>
                  <Shuffle size={12} /> {t('tournamentPage.shuffle')}
                </Button>
              </Row>
            </Stack>
          )}
          {registrations.length === 0 ? (
            <Text as="p" size="sm" tone="muted">
              {source.isLocal ? t('tournamentPage.noPlayersYet') : t('tournamentPage.noRegistrantsYet')}
            </Text>
          ) : (
            <SeedList
              players={registrations}
              editable={isOrganizer}
              disabled={busy}
              onReorder={(uids) => run(() => source.setSeeds(tournamentId, uids))}
              onRemove={(uid) => void run(() => source.removePlayer(tournamentId, uid))}
            />
          )}
        </Section>
      )}

      {isOrganizer && !isFinished && (
        <Section title={t('tournamentPage.organizerOnly')}>
          <Row wrap>
            {notStarted && (
              <>
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy}
                  onClick={() => void run(() => source.start(tournamentId))}
                >
                  {t('tournamentPage.startTournament')}
                </Button>
                <Button type="button" disabled={busy} onClick={() => void run(() => source.generateBracket(tournamentId))}>
                  {isOpen ? t('tournamentPage.generateBracket') : t('tournamentPage.reseedBracket')}
                </Button>
              </>
            )}
            {status === 'in_progress' && (
              <Button type="button" disabled={busy} onClick={() => void run(() => source.pause(tournamentId))}>
                {t('tournamentPage.pauseTournament')}
              </Button>
            )}
            {status === 'paused' && (
              <Button
                type="button"
                variant="primary"
                disabled={busy}
                onClick={() => void run(() => source.resume(tournamentId))}
              >
                {t('tournamentPage.resumeTournament')}
              </Button>
            )}
            <ConfirmButton
              disabled={busy}
              label={t('tournamentPage.cancelTournament')}
              confirmLabel={t('tournamentPage.clickAgainToCancel')}
              onConfirm={() => void run(() => source.cancel(tournamentId))}
            />
          </Row>
          {notStarted && source.addMockPlayers && (
            <Row>
              <Input
                type="number"
                min={1}
                max={64}
                aria-label={t('tournamentPage.addMockPlayers')}
                value={mockCount}
                onChange={(e) => setMockCount(e.target.value)}
                style={{ width: 72 }}
              />
              <Button
                type="button"
                disabled={busy}
                onClick={() => void run(() => source.addMockPlayers!(tournamentId, parseInt(mockCount, 10) || 1))}
              >
                {t('tournamentPage.addMockPlayers')}
              </Button>
            </Row>
          )}
        </Section>
      )}

      {matches.length > 0 && (
        <BracketView
          tournament={tournament}
          matches={matches}
          registrations={registrations}
          isOrganizer={isOrganizer}
          disabled={busy}
          onReportWinner={(matchId, uid) => void run(() => source.reportMatch(tournamentId, matchId, uid))}
          onAssignSlot={(matchId, slot, uid) => void run(() => source.assignSlot(tournamentId, matchId, slot, uid))}
          onSwapPlayers={(uidA, uidB) => void run(() => source.swapPlayers(tournamentId, uidA, uidB))}
          onRevertMatch={(matchId) => void run(() => source.revertMatch(tournamentId, matchId))}
        />
      )}

      {editOpen && (
        <TournamentDialog
          tournament={tournament}
          registrationCount={registrations.length}
          onClose={() => setEditOpen(false)}
          onSubmit={async ({ format: _format, ...details }) => {
            const { error: failure } = await source.update(tournamentId, details)
            if (failure) return false
            setEditOpen(false)
            void reload()
            return true
          }}
        />
      )}
    </Page>
  )
}
