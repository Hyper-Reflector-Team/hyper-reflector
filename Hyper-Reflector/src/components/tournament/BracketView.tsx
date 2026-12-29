import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { Check } from 'lucide-react'
import { getPlacements, hasPlayed, revertMatch } from '../../tournaments/bracketEngine'
import type { Tournament, TournamentMatch, TournamentMatchSlot, TournamentRegistration } from '../../types'
import { Button, Heading, IconButton, Panel, Row, Select, Stack, Text, ownProps } from '../../ui'
import { DragHandle } from './SeedList'
import { StandingsTable } from './StandingsTable'

type BracketViewProps = {
  tournament: Tournament
  matches: TournamentMatch[]
  /** Best seed first. */
  registrations: TournamentRegistration[]
  isOrganizer: boolean
  disabled: boolean
  onReportWinner: (matchId: string, winnerUid: string) => void
  onAssignSlot: (matchId: string, slotNum: 1 | 2, uid: string | null) => void
  onSwapPlayers: (uidA: string, uidB: string) => void
  onRevertMatch: (matchId: string) => void
}

type MatchListProps = BracketViewProps & {
  seeds: Map<string, number>
  /** Players who can still be moved. */
  movable: Set<string>
}

function canRevert(match: TournamentMatch, matches: TournamentMatch[]) {
  if (match.status !== 'reported') return false
  try {
    revertMatch(matches, match.id)
    return true
  } catch {
    return false
  }
}

function groupByRound(matches: TournamentMatch[]) {
  const rounds = new Map<number, TournamentMatch[]>()
  for (const match of matches) rounds.set(match.round, [...(rounds.get(match.round) ?? []), match])
  for (const round of rounds.values()) round.sort((a, b) => a.matchIndex - b.matchIndex)
  return [...rounds.entries()].sort(([a], [b]) => a - b).map(([, round]) => round)
}

const MatchCard = styled(Panel)`
  flex-shrink: 0;
  width: 220px;
  border-radius: ${({ theme }) => theme.radius.md};
`

const SlotLine = styled('div', ownProps('isTarget'))<{ isTarget?: boolean }>`
  background: ${({ theme, isTarget }) => (isTarget ? theme.colors.raisedHover : 'transparent')};
  box-shadow: ${({ theme, isTarget }) => (isTarget ? `inset 0 0 0 2px ${theme.colors.accent}` : 'none')};

  & + & { border-top: 1px solid ${({ theme }) => theme.colors.border}; }
`

const WinnerButton = styled.button`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.space.sm};
  width: 100%;
  min-height: 28px;
  padding: 0 ${({ theme }) => theme.space.sm};
  overflow: hidden;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;

  &:enabled { cursor: pointer; }
  &:enabled:hover { background: ${({ theme }) => theme.colors.raisedHover}; }
`

const DragPreview = styled(Panel)`
  width: max-content;
  padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.md};
  border-color: ${({ theme }) => theme.colors.accent};
  border-radius: ${({ theme }) => theme.radius.md};
  cursor: grabbing;
`

function SlotName({ slot, isWinner, seed }: { slot: TournamentMatchSlot | null; isWinner?: boolean; seed?: number }) {
  const { t } = useTranslation()
  return (
    <>
      {seed && <Text size="xs" tone="muted" style={{ minWidth: '2ch', textAlign: 'right' }}>{seed}</Text>}
      <Text truncate size="sm" bold={isWinner} tone={isWinner ? 'accent' : slot?.uid ? 'text' : 'muted'}>
        {!slot ? '—' : slot.isBye ? t('tournamentPage.bye') : slot.userName}
      </Text>
    </>
  )
}

type EditableSlotProps = {
  slot: TournamentMatchSlot
  players: TournamentRegistration[]
  canBeEmpty: boolean
  disabled: boolean
  onAssign: (uid: string | null) => void
  onReport?: () => void
}

function EditableSlot({ slot, players, canBeEmpty, disabled, onAssign, onReport }: EditableSlotProps) {
  const { t } = useTranslation()
  const uid = slot.uid
  const drag = useDraggable({ id: uid ?? 'empty', disabled: disabled || !uid })
  const drop = useDroppable({ id: uid ?? 'empty', disabled: disabled || !uid })
  const reportLabel = t('tournamentPage.reportAsWinner', { name: slot.userName ?? '' })

  return (
    <SlotLine ref={drop.setNodeRef} isTarget={drop.isOver && !drag.isDragging} data-slot={slot.userName ?? ''}>
      <Row gap="xs" pad="xs" style={{ opacity: drag.isDragging ? 0.4 : 1 }}>
        {uid && (
          <DragHandle
            ref={(node) => drag.setNodeRef(node as unknown as HTMLElement | null)}
            size={14}
            aria-hidden
            {...drag.listeners}
          />
        )}
        <Select
          aria-label={t('tournamentPage.playerName')}
          value={uid ?? ''}
          disabled={disabled}
          onChange={(e) => onAssign(e.target.value || null)}
          style={{ height: 26 }}
        >
          {(canBeEmpty || !uid) && <option value="">—</option>}
          {players.map((r) => <option key={r.uid} value={r.uid}>{r.userName}</option>)}
        </Select>
        {onReport && uid && (
          <IconButton
            type="button"
            size="sm"
            variant="primary"
            disabled={disabled}
            title={reportLabel}
            aria-label={reportLabel}
            onClick={onReport}
          >
            <Check size={13} />
          </IconButton>
        )}
      </Row>
    </SlotLine>
  )
}

function MatchCell({
  match, tournament, matches, registrations, isOrganizer, disabled, seeds, movable,
  onReportWinner, onAssignSlot, onRevertMatch,
}: MatchListProps & { match: TournamentMatch }) {
  const { t } = useTranslation()
  const isFirstRound = match.bracketType === 'winners' && match.round === 1
  const isReady = match.status === 'ready'
  const reportable = isOrganizer && tournament.status === 'in_progress' && isReady
  const revertible = useMemo(() => isOrganizer && canRevert(match, matches), [isOrganizer, match, matches])
  const bothFilled = !!match.slot1?.uid && !!match.slot2?.uid

  return (
    <MatchCard>
      {([1, 2] as const).map((slotNum) => {
        const slot = slotNum === 1 ? match.slot1 : match.slot2
        const uid = slot?.uid ?? null
        if (slot && isFirstRound && (uid ? movable.has(uid) : isReady && movable.size > 0)) {
          return (
            <EditableSlot
              key={slotNum}
              slot={slot}
              players={registrations.filter((r) => movable.has(r.uid) || !seeds.has(r.uid))}
              canBeEmpty={tournament.format === 'single-elim' && isReady && bothFilled}
              disabled={disabled}
              onAssign={(next) => onAssignSlot(match.id, slotNum, next)}
              onReport={reportable && uid ? () => onReportWinner(match.id, uid) : undefined}
            />
          )
        }
        return (
          <SlotLine key={slotNum}>
            <WinnerButton
              type="button"
              disabled={!reportable || disabled || !uid}
              onClick={() => uid && onReportWinner(match.id, uid)}
            >
              <SlotName slot={slot} isWinner={!!uid && match.winnerUid === uid} seed={uid ? seeds.get(uid) : undefined} />
            </WinnerButton>
          </SlotLine>
        )
      })}
      {reportable && (
        <Text as="p" size="xs" tone="muted" style={{ padding: '2px 8px 6px' }}>{t('tournamentPage.reportWinner')}</Text>
      )}
      {revertible && (
        <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={() => onRevertMatch(match.id)}>
          {t('tournamentPage.editResult')}
        </Button>
      )}
    </MatchCard>
  )
}

const Rounds = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.space.lg};
  overflow-x: auto;
  padding-bottom: ${({ theme }) => theme.space.sm};
`

/** Each round is a column of matches, from left to right. */
function BracketColumns({ title, rounds, ...list }: MatchListProps & { title: string; rounds: TournamentMatch[][] }) {
  const { t } = useTranslation()
  if (rounds.length === 0) return null
  const isRoundRobin = rounds[0][0].bracketType === 'round-robin'
  return (
    <Stack>
      <Heading>{title}</Heading>
      <Rounds>
        {rounds.map((round) => (
          <Stack key={round[0].id} style={{ flexShrink: 0 }}>
            {rounds.length > 1 && (
              <Text size="sm" tone="muted">{t('tournamentPage.round', { number: round[0].round })}</Text>
            )}
            <Stack gap="md" justify={isRoundRobin ? 'start' : 'center'} style={{ flex: 1 }}>
              {round.map((match) => <MatchCell key={match.id} match={match} {...list} />)}
            </Stack>
          </Stack>
        ))}
      </Rounds>
    </Stack>
  )
}

export function BracketView(props: BracketViewProps) {
  const { t } = useTranslation()
  const { tournament, matches, registrations, isOrganizer, onSwapPlayers } = props
  const [draggedUid, setDraggedUid] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const isFinished = tournament.status === 'completed' || tournament.status === 'cancelled'
  const inBracket = new Set(matches.flatMap((m) => [m.slot1?.uid, m.slot2?.uid]).filter((uid) => !!uid))
  const movable = new Set(
    isOrganizer && !isFinished
      ? registrations.map((r) => r.uid).filter((uid) => inBracket.has(uid) && !hasPlayed(matches, uid))
      : [],
  )
  const seeds = new Map(registrations.map((r, i) => [r.uid, i + 1] as const).filter(([uid]) => inBracket.has(uid)))
  const list = { ...props, movable, seeds }

  const ofType = (type: TournamentMatch['bracketType']) => groupByRound(matches.filter((m) => m.bracketType === type))
  const grandFinals = ofType('grand-finals')
  const nameOf = (uid: string | null) => registrations.find((r) => r.uid === uid)?.userName ?? ''
  const champions =
    tournament.status === 'completed'
      ? getPlacements(matches).filter((p) => p.placement === 1).map((p) => nameOf(p.uid))
      : []

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDraggedUid(null)
    if (over && over.id !== active.id) onSwapPlayers(String(active.id), String(over.id))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => setDraggedUid(String(active.id))}
      onDragCancel={() => setDraggedUid(null)}
      onDragEnd={handleDragEnd}
    >
      <Stack gap="xl">
        {champions.length > 0 && (
          <Panel>
            <Row pad="md" wrap>
              <Text tone="muted">{t(champions.length > 1 ? 'tournamentPage.sharedFirst' : 'tournamentPage.champion')}</Text>
              <Text size="lg" bold tone="accent">{champions.join(', ')}</Text>
            </Row>
          </Panel>
        )}
        {tournament.format === 'round-robin' && (
          <Stack>
            <Heading>{t('tournamentPage.standings')}</Heading>
            <StandingsTable matches={matches} />
          </Stack>
        )}
        {tournament.format !== 'round-robin' && movable.size > 1 && (
          <Text as="p" size="sm" tone="muted">{t('tournamentPage.swapHint')}</Text>
        )}
        <BracketColumns {...list} title={t('tournamentPage.matches')} rounds={ofType('round-robin')} />
        <BracketColumns
          {...list}
          title={t(tournament.format === 'double-elim' ? 'tournamentPage.winnersBracket' : 'tournamentPage.bracket')}
          rounds={ofType('winners')}
        />
        <BracketColumns {...list} title={t('tournamentPage.losersBracket')} rounds={ofType('losers')} />
        <BracketColumns
          {...list}
          title={grandFinals.length > 1 ? t('tournamentPage.grandFinalsReset') : t('tournamentPage.grandFinals')}
          rounds={grandFinals}
        />
      </Stack>
      <DragOverlay dropAnimation={null}>
        {draggedUid && <DragPreview>{nameOf(draggedUid)}</DragPreview>}
      </DragOverlay>
    </DndContext>
  )
}
