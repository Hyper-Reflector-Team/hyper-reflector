import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Link, Pencil, RefreshCcw, Shuffle, Trash2, Video } from 'lucide-react'
import { getGameName } from '../../games'
import { canChangeFormat, canCheckIn, canManage, isOwner, type TournamentAction } from '../../tournaments/tournamentRules'
import type { TournamentSource } from '../../tournaments/tournamentSource'
import { detectBrowserTimezone, formatInZone, formatViewerLocal } from '../../utils/timezone'
import {
  Badge, Button, Centered, ErrorText, IconButton, Input, Page, Panel, Row, Section, Spinner, Stack, Text,
} from '../../ui'
import { CountryText } from '../CountryText'
import { AddPlayerBox } from './AddPlayerBox'
import { BracketView } from './BracketView'
import { getPoolCount } from '../../tournaments/bracketEngine'
import { CheckInControls } from './CheckInControls'
import { ConfirmButton } from './ConfirmButton'
import { CoOrganizersButton } from './CoOrganizersButton'
import { CopyButton } from './CopyButton'
import { DisqualifyButton } from './DisqualifyButton'
import { FORMAT_LABELS, matchLength } from './formats'
import { PlayerCount } from './PlayerCount'
import { PlayerCards } from './PlayerCards'
import { RegistrationPanel } from './RegistrationPanel'
import { SeedList } from './SeedList'
import { StreamPanel } from './StreamPanel'
import { STATUS } from './TournamentCard'
import { TournamentDialog } from './TournamentDialog'
import type { DeletedTournament } from './TournamentList'
import { useTournamentEditor } from './useTournamentEditor'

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
  currentName?: string
  /** The tournament is loaded again whenever this is different. */
  refreshSignal?: unknown
  onBack: () => void
  /** Runs after going back. */
  onDeleted: (tournament: DeletedTournament) => void
  /** Leave out where profiles cannot be shown. */
  onOpenProfile?: (uid: string) => void
  /** Opens the bracket in a window of its own. */
  onPopOut: (name: string) => Promise<void>
  /** Set when a signed-out visitor can sign in from here. */
  onNeedSignIn?: () => void
}

export function TournamentDetail({
  tournamentId, source, currentUid, currentName, refreshSignal, onBack, onDeleted, onOpenProfile, onPopOut, onNeedSignIn,
}: TournamentDetailProps) {
  const { t } = useTranslation()
  const { view, saving, failed, deleted, error, editor } = useTournamentEditor(source, tournamentId, refreshSignal)
  const [problem, setProblem] = useState<string | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [mockCount, setMockCount] = useState('4')
  const [deleting, setDeleting] = useState(false)
  const isShown = useRef(true)
  useEffect(() => {
    isShown.current = true
    return () => {
      isShown.current = false
    }
  }, [])

  const act = (action: TournamentAction) => {
    setProblem(null)
    return editor.act(action)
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
          <Text tone="muted">{t(deleted ? 'tournamentPage.noLongerExists' : 'tournamentPage.loadFailed')}</Text>
          {backButton}
        </Stack>
      </Centered>
    )
  }

  const { tournament, registrations, matches } = view
  const { status } = tournament
  const isOpen = status === 'registration_open'
  const poolCount = getPoolCount(registrations.length, tournament.format, tournament.poolSize)
  const notStarted = isOpen || status === 'seeding'
  const isFinished = status === 'completed' || status === 'cancelled'
  const isOrganizer = source.isLocal || canManage(tournament, currentUid)
  const ownsIt = source.isLocal || isOwner(tournament, currentUid)
  const coOrganizers = tournament.coOrganizers ?? []

  const setSeeds = (players: typeof registrations) => act({ type: 'setSeeds', uids: players.map((r) => r.uid) })
  const sortedBy = (value: (r: (typeof registrations)[number]) => number) =>
    [...registrations].sort((a, b) => value(a) - value(b))

  const copyFailed = () => setProblem(t('tournamentPage.copyFailed'))
  const shownProblem = problem ?? error ?? (failed ? t('tournamentPage.refreshFailed') : null)

  const disqualify = (status === 'in_progress' || status === 'paused' || (status === 'completed' && registrations.some((r) => r.isDisqualified))) && (
    <DisqualifyButton
      registrations={registrations}
      matches={matches}
      isOver={status === 'completed'}
      problem={shownProblem}
      onAct={act}
    />
  )

  const deleteTournament = async () => {
    setProblem(null)
    setDeleting(true)
    const res = await source.remove!(tournamentId)
    setDeleting(false)
    if (res.error && !res.notFound) return setProblem(res.error)
    // They may have gone somewhere else by now.
    if (isShown.current) onBack()
    onDeleted({ id: tournamentId, name: tournament.name })
  }

  return (
    <PlayerCards view={view} isOrganizer={isOrganizer} problem={shownProblem} onAct={act} onOpenProfile={onOpenProfile} onSearch={source.searchPlayers}>
    <Page
      title={tournament.name}
      largeTitle
      onBack={onBack}
      backLabel={t('tournamentPage.backToTournaments')}
      titleExtra={
        <>
          <Badge tone={STATUS[status].tone}>{t(STATUS[status].key)}</Badge>
          {tournament.unlisted && <Badge title={t('tournamentPage.unlistedHint')}>{t('tournamentPage.unlisted')}</Badge>}
          {isOrganizer && (
            <IconButton
              type="button"
              size="sm"
              variant="ghost"
              title={t('tournamentPage.editTournament')}
              aria-label={t('tournamentPage.editTournament')}
              onClick={() => setEditOpen(true)}
            >
              <Pencil size={13} />
            </IconButton>
          )}
        </>
      }
      actions={
        <>
          {saving && !source.isLocal && <Text role="status" size="sm" tone="muted">{t('tournamentPage.saving')}</Text>}
          {source.getWebUrl && (
            <CopyButton
              text={source.getWebUrl(tournamentId)}
              icon={<Link size={13} />}
              label={t('tournamentPage.copyLink')}
              copiedLabel={t('tournamentPage.linkCopied')}
              onFail={copyFailed}
            />
          )}
          {!source.isLocal && (
            <Button type="button" onClick={() => void editor.reload()}>
              <RefreshCcw size={13} /> {t('playerProfilePage.refresh')}
            </Button>
          )}
          {source.remove && ownsIt && (
            <ConfirmButton
              label={<><Trash2 size={13} /> {t('tournamentPage.deleteTournament')}</>}
              confirmLabel={t('tournamentPage.clickAgainToDelete')}
              busyLabel={<><Spinner inline size={13} /> {t('tournamentPage.deleting')}</>}
              busy={deleting}
              onConfirm={() => void deleteTournament()}
            />
          )}
        </>
      }
    >
      <Panel>
        <Stack gap="md" pad="lg">
          <Row justify="space-between" style={{ alignItems: 'flex-start' }}>
            <Stack gap="xs">
              <Text as="p" size="sm" tone="muted">
                {[t(FORMAT_LABELS[tournament.format]), getGameName(tournament.gameName), matchLength(t, tournament), poolCount > 0 && t('tournamentPage.poolCount', { count: poolCount })]
                .filter(Boolean).join(' · ')}
              </Text>
              {tournament.description && <Text as="p" tone="muted">{tournament.description}</Text>}
              {tournament.country && <Text as="p" size="sm" tone="muted"><CountryText code={tournament.country} /></Text>}
              {coOrganizers.length > 0 && (
                <Text as="p" size="sm" tone="muted">
                  {t('tournamentPage.coOrganizedBy', { names: coOrganizers.map((c) => c.userName).join(', ') })}
                </Text>
              )}
              {tournament.startDate && (
                <Text as="p" size="sm" tone="muted">
                  {t('tournamentPage.startsOn', { date: formatViewerLocal(tournament.startDate) })}
                  {tournament.timezone && tournament.timezone !== detectBrowserTimezone() &&
                    ` (${t('tournamentPage.organizerTime', { time: formatInZone(tournament.startDate, tournament.timezone) })})`}
                </Text>
              )}
            </Stack>
            <PlayerCount count={registrations.length} max={tournament.maxParticipants} />
          </Row>
          {isOrganizer && status === 'completed' && disqualify && <Row>{disqualify}</Row>}
          {isOrganizer && !isFinished && (
            <Stack role="group" aria-label={t('tournamentPage.organizerOnly')}>
              <Row wrap>
                {notStarted && (
                  <>
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => act({ type: 'start' })}
                    >
                      {t('tournamentPage.startTournament')}
                    </Button>
                    <Button type="button" onClick={() => act({ type: 'generateBracket' })}>
                      {isOpen ? t('tournamentPage.generateBracket') : t('tournamentPage.reseedBracket')}
                    </Button>
                  </>
                )}
                {status === 'in_progress' && (
                  <Button type="button" onClick={() => act({ type: 'pause' })}>
                    {t('tournamentPage.pauseTournament')}
                  </Button>
                )}
                {status === 'paused' && (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => act({ type: 'resume' })}
                  >
                    {t('tournamentPage.resumeTournament')}
                  </Button>
                )}
                {disqualify}
                {!source.isLocal && (
                  <CoOrganizersButton
                    tournament={tournament}
                    currentUid={currentUid}
                    problem={shownProblem}
                    onSearch={source.searchPlayers}
                    onAct={act}
                  />
                )}
                {source.getObsUrl && (
                  <CopyButton
                    text={source.getObsUrl(tournamentId)}
                    icon={<Video size={13} />}
                    label={t('tournamentPage.copyObsLink')}
                    copiedLabel={t('tournamentPage.linkCopied')}
                    title={t('tournamentPage.obsHint')}
                    onFail={copyFailed}
                  />
                )}
                {ownsIt && (
                  <ConfirmButton
                    label={t('tournamentPage.cancelTournament')}
                    confirmLabel={t('tournamentPage.clickAgainToCancel')}
                    onConfirm={() => act({ type: 'cancel' })}
                  />
                )}
              </Row>
              {notStarted && !source.isLocal && (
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
                    onClick={() => act({
                      type: 'addMockPlayers',
                      uids: Array.from({ length: Math.min(parseInt(mockCount, 10) || 1, 64) }, () => `mock-${crypto.randomUUID()}`),
                    })}
                  >
                    {t('tournamentPage.addMockPlayers')}
                  </Button>
                </Row>
              )}
            </Stack>
          )}
        </Stack>
      </Panel>

      {!!tournament.streams?.length && <StreamPanel links={tournament.streams} />}

      {shownProblem && (
        <div style={{ position: 'sticky', top: 0, zIndex: 5 }}>
          <ErrorText>{shownProblem}</ErrorText>
        </div>
      )}

      {!source.isLocal && (
        <RegistrationPanel view={view} currentUid={currentUid} currentName={currentName} onAct={act} onNeedSignIn={onNeedSignIn} />
      )}

      {notStarted && (
        <Section title={`${t('tournamentPage.players')} (${registrations.length})`}>
          {isOrganizer && (
            <AddPlayerBox
              onSearch={source.searchPlayers}
              takenUids={registrations.map((r) => r.uid)}
              onAdd={(player) => act({ type: 'addPlayer', player })}
            />
          )}
          {isOrganizer && registrations.length > 0 && <CheckInControls view={view} onAct={act} />}
          {isOrganizer && registrations.length > 1 && (
            <Stack>
              <Text as="p" size="sm" tone="muted">
                {t(isOpen ? 'tournamentPage.seedingHint' : 'tournamentPage.seedingRemakesBracket')}
              </Text>
              <Row wrap>
                {!source.isLocal && (
                  <Button type="button" size="sm" onClick={() => setSeeds(sortedBy((r) => -(r.accountElo ?? 1200)))}>
                    {t('tournamentPage.seedByRating')}
                  </Button>
                )}
                <Button type="button" size="sm" onClick={() => setSeeds(sortedBy((r) => r.registeredAt ?? 0))}>
                  {t('tournamentPage.seedByRegistration')}
                </Button>
                <Button type="button" size="sm" onClick={() => setSeeds(shuffled(registrations))}>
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
              onReorder={(uids) => act({ type: 'setSeeds', uids })}
              onRemove={(uid) => act({ type: 'removePlayer', uid })}
              showCheckIn={canCheckIn(tournament)}
              onCheckIn={(uid, isCheckedIn) => act({ type: 'checkIn', uid, isCheckedIn })}
            />
          )}
        </Section>
      )}

      {matches.length > 0 && (
        <BracketView
          tournament={tournament}
          matches={matches}
          registrations={registrations}
          isOrganizer={isOrganizer}
          currentUid={currentUid}
          problem={shownProblem}
          onPopOut={() => onPopOut(tournament.name).catch((err) => {
            console.error('Could not open the bracket window', err)
            setProblem(t('tournamentPage.popOutFailed'))
          })}
          onAct={act}
        />
      )}

      {editOpen && (
        <TournamentDialog
          tournament={tournament}
          registrationCount={registrations.length}
          formatLocked={!canChangeFormat(view)}
          isLocal={source.isLocal}
          onClose={() => setEditOpen(false)}
          onSubmit={async (details) => {
            if (!act({ type: 'update', details })) return editor.getState().error ?? false
            setEditOpen(false)
            return true
          }}
        />
      )}
    </Page>
    </PlayerCards>
  )
}
