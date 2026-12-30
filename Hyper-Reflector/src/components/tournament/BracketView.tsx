import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import {
  DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { Check } from 'lucide-react'
import { assignSlot, getPlacements, hasPlayed, isStillIn, revertMatch } from '../../tournaments/bracketEngine'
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
  onReportWinner: (matchId: string, winnerUid: string) => void
  onAssignSlot: (matchId: string, slotNum: 1 | 2, uid: string | null) => void
  onRevertMatch: (matchId: string) => void
}

type MatchListProps = BracketViewProps & {
  seeds: Map<string, number>
  /** Players the organizer can still move. */
  movable: TournamentRegistration[]
  draggedUid: string | null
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

type SlotProps = MatchListProps & { match: TournamentMatch; slotNum: 1 | 2 }

function MatchSlot({
  match, slotNum, tournament, matches, registrations, isOrganizer, seeds, movable, draggedUid, onReportWinner, onAssignSlot,
}: SlotProps) {
  const { t } = useTranslation()
  const slot = slotNum === 1 ? match.slot1 : match.slot2
  const uid = slot?.uid ?? null
  const isFirstRound = match.bracketType === 'winners' && match.round === 1
  const byeIsOver = match.status === 'bye' && !!match.winnerUid && hasPlayed(matches, match.winnerUid)
  const isOpen = movable.length > 0 && match.status !== 'reported' && !byeIsOver && match.bracketType !== 'round-robin'
  const canMove = isOpen && !!uid
  const canReport = isOrganizer && tournament.status === 'in_progress' && match.status === 'ready' && !!uid

  const id = `${match.id}/${slotNum}`
  const drag = useDraggable({ id, data: { uid }, disabled: !canMove })
  const drop = useDroppable({ id, data: { matchId: match.id, slotNum }, disabled: !isOpen })
  const isTarget = useMemo(() => {
    const player = drop.isOver && draggedUid !== uid && registrations.find((r) => r.uid === draggedUid)
    if (!player) return false
    try {
      assignSlot(matches, match.id, slotNum, player, tournament.status === 'in_progress')
      return true
    } catch {
      return false
    }
  }, [drop.isOver, draggedUid, uid, registrations, matches, match.id, slotNum, tournament.status])

  const reportLabel = t('tournamentPage.reportAsWinner', { name: slot?.userName ?? '' })

  return (
    <SlotLine ref={drop.setNodeRef} isTarget={isTarget} data-place={id} data-slot={slot?.userName ?? ''}>
      <Row gap="xs" pad="xs" style={{ minHeight: 34, opacity: drag.isDragging ? 0.4 : 1 }}>
        {canMove && (
          <DragHandle
            ref={(node) => drag.setNodeRef(node as unknown as HTMLElement | null)}
            size={14}
            aria-hidden
            {...drag.listeners}
          />
        )}
        {canMove || (isOpen && isFirstRound && !!slot) ? (
          <Select
            aria-label={t('tournamentPage.playerName')}
            value={uid ?? ''}
            onChange={(e) => onAssignSlot(match.id, slotNum, e.target.value || null)}
            style={{ height: 26 }}
          >
            {(isFirstRound || !uid) && <option value="">{t('tournamentPage.bye')}</option>}
            {movable.map((r) => <option key={r.uid} value={r.uid}>{r.userName}</option>)}
          </Select>
        ) : (
          <Row grow pad="none" style={{ paddingInline: 4 }}>
            <SlotName slot={slot} isWinner={!!uid && match.winnerUid === uid} seed={uid ? seeds.get(uid) : undefined} />
          </Row>
        )}
        {canReport && (
          <IconButton
            type="button"
            size="sm"
            variant="primary"
            title={reportLabel}
            aria-label={reportLabel}
            onClick={() => onReportWinner(match.id, uid)}
          >
            <Check size={13} />
          </IconButton>
        )}
      </Row>
    </SlotLine>
  )
}

function MatchCell(props: MatchListProps & { match: TournamentMatch }) {
  const { t } = useTranslation()
  const { match, matches, isOrganizer, onRevertMatch } = props
  const revertible = useMemo(() => isOrganizer && canRevert(match, matches), [isOrganizer, match, matches])
  return (
    <MatchCard data-match={match.id}>
      <MatchSlot {...props} slotNum={1} />
      <MatchSlot {...props} slotNum={2} />
      {revertible && (
        <Button type="button" size="sm" variant="ghost" onClick={() => onRevertMatch(match.id)}>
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
  const { tournament, matches, registrations, isOrganizer, onAssignSlot } = props
  const [draggedUid, setDraggedUid] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const isFinished = tournament.status === 'completed' || tournament.status === 'cancelled'
  const inBracket = new Set(matches.flatMap((m) => [m.slot1?.uid, m.slot2?.uid]).filter((uid) => !!uid))
  const movable = isOrganizer && !isFinished
    ? registrations.filter(({ uid }) => isStillIn(matches, uid) || !inBracket.has(uid))
    : []
  const seeds = new Map(registrations.map((r, i) => [r.uid, i + 1] as const).filter(([uid]) => inBracket.has(uid)))
  const list = { ...props, movable, seeds, draggedUid }

  const ofType = (type: TournamentMatch['bracketType']) => groupByRound(matches.filter((m) => m.bracketType === type))
  const grandFinals = ofType('grand-finals')
  const nameOf = (uid: string | null) => registrations.find((r) => r.uid === uid)?.userName ?? ''
  const champions =
    tournament.status === 'completed'
      ? getPlacements(matches).filter((p) => p.placement === 1).map((p) => nameOf(p.uid))
      : []

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    setDraggedUid(null)
    const target = over?.data.current
    if (target && over.id !== active.id) onAssignSlot(target.matchId, target.slotNum, active.data.current?.uid)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={({ active }) => setDraggedUid(active.data.current?.uid ?? null)}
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
        {tournament.format !== 'round-robin' && movable.length > 1 && (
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
