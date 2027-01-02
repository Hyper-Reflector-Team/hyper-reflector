import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { useDraggable, useDroppable } from '@dnd-kit/core'
import { Check, ChevronsUpDown, Undo2 } from 'lucide-react'
import { assignSlot, hasPlayed, isFirstMatch, revertMatch } from '../../tournaments/bracketEngine'
import type { Tournament, TournamentMatch, TournamentMatchSlot, TournamentRegistration } from '../../types'
import { Badge, IconButton, Panel, Row, Text, ownProps } from '../../ui'
import { PlayerLink } from './PlayerLinks'
import { DragHandle } from './SeedList'

/** What every match card needs to know about the tournament. */
export type BracketInfo = {
  tournament: Tournament
  matches: TournamentMatch[]
  /** Best seed first. */
  registrations: TournamentRegistration[]
  isOrganizer: boolean
  currentUid: string | null
  /** Asks for the score, with this player ahead. */
  onEnterResult: (matchId: string, winnerUid: string) => void
  onAssignSlot: (matchId: string, slotNum: 1 | 2, uid: string | null) => void
  onRevertMatch: (matchId: string) => void
  seeds: Map<string, number>
  /** Players the organizer can still move. */
  movable: TournamentRegistration[]
  /** Players who were disqualified. */
  out: string[]
  draggedUid: string | null
}

function canRevert(match: TournamentMatch, matches: TournamentMatch[], out: string[]) {
  if (match.status !== 'reported') return false
  try {
    revertMatch(matches, match.id, out)
    return true
  } catch {
    return false
  }
}

export const includesPlayer = (match: TournamentMatch, uid: string | null) =>
  !!uid && (match.slot1?.uid === uid || match.slot2?.uid === uid)

const MatchCard = styled(Panel, ownProps('isMine', 'isWaiting'))<{ isMine?: boolean; isWaiting?: boolean }>`
  position: relative;
  /* The canvas only lets clicks through where it is told to. */
  pointer-events: auto;
  border-color: ${({ theme, isMine }) => (isMine ? theme.colors.accent : theme.colors.raisedHover)};
  border-radius: ${({ theme }) => theme.radius.md};
  background: ${({ theme, isWaiting }) => (isWaiting ? theme.colors.panel : theme.colors.background)};
`

const ReadyDot = styled.span`
  position: absolute;
  top: 4px;
  right: 4px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.good};
`

const SlotLine = styled('div', ownProps('isTarget'))<{ isTarget?: boolean }>`
  background: ${({ theme, isTarget }) => (isTarget ? theme.colors.raisedHover : 'transparent')};
  box-shadow: ${({ theme, isTarget }) => (isTarget ? `inset 0 0 0 2px ${theme.colors.accent}` : 'none')};

  & + & { border-top: 2px solid ${({ theme }) => theme.colors.raisedHover}; }
`

/** Only shows an icon. The browser's own list opens on top of it. */
const PlayerPicker = styled.label`
  position: relative;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 20px;
  height: ${({ theme }) => theme.control.sm};
  border-radius: ${({ theme }) => theme.radius.sm};
  color: ${({ theme }) => theme.colors.muted};

  &:hover { background: ${({ theme }) => theme.colors.raised}; color: ${({ theme }) => theme.colors.text}; }
  &:focus-within { outline: 2px solid ${({ theme }) => theme.colors.accent}; }

  select { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
  option { background: ${({ theme }) => theme.colors.raised}; color: ${({ theme }) => theme.colors.text}; }
`

const PickButton = styled(IconButton)`
  &:hover:not(:disabled), &:focus-visible {
    background: ${({ theme }) => theme.colors.accent};
    color: ${({ theme }) => theme.colors.onAccent};
  }
`

/** Takes the same space as the button it replaces. */
const WinnerMark = styled.span`
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: ${({ theme }) => theme.control.sm};
  height: ${({ theme }) => theme.control.sm};
  color: ${({ theme }) => theme.colors.accent};
`

type SlotNameProps = { slot: TournamentMatchSlot | null; isWinner: boolean; isOut: boolean; seed?: number }

function SlotName({ slot, isWinner, isOut, seed }: SlotNameProps) {
  const { t } = useTranslation()
  return (
    <>
      {seed && <Text size="xs" tone="muted" style={{ minWidth: '2ch', textAlign: 'right' }}>{seed}</Text>}
      {slot?.uid
        ? <PlayerLink uid={slot.uid} name={slot.userName ?? ''} size="sm" bold={isWinner} tone={isOut ? 'muted' : isWinner ? 'accent' : 'text'} />
        : <Text size="sm" tone="muted">{slot?.isBye ? t('tournamentPage.bye') : '—'}</Text>}
    </>
  )
}

type SlotProps = BracketInfo & { match: TournamentMatch; slotNum: 1 | 2 }

function MatchSlot({
  match, slotNum, tournament, matches, registrations, isOrganizer, seeds, movable, out, draggedUid, onEnterResult, onAssignSlot, onRevertMatch,
}: SlotProps) {
  const { t } = useTranslation()
  const slot = slotNum === 1 ? match.slot1 : match.slot2
  const uid = slot?.uid ?? null
  const isOut = !!uid && out.includes(uid)
  const isFirstRound = isFirstMatch(matches, match)
  const byeIsOver = match.status === 'bye' && !!match.winnerUid && hasPlayed(matches, match.winnerUid)
  const isOpen = movable.length > 0 && !isOut && match.status !== 'reported' && !byeIsOver && match.bracketType !== 'round-robin'
  const canMove = isOpen && !!uid
  const canReport = isOrganizer && tournament.status === 'in_progress' && match.status === 'ready' && !!uid

  const id = `${match.id}/${slotNum}`
  const drag = useDraggable({ id, data: { uid }, disabled: !canMove })
  const drop = useDroppable({ id, data: { matchId: match.id, slotNum }, disabled: !isOpen })
  const isTarget = useMemo(() => {
    const player = drop.isOver && draggedUid !== uid && registrations.find((r) => r.uid === draggedUid)
    if (!player) return false
    try {
      assignSlot(matches, match.id, slotNum, player, tournament.status === 'in_progress', out)
      return true
    } catch {
      return false
    }
  }, [drop.isOver, draggedUid, uid, registrations, matches, match.id, slotNum, tournament.status, out])

  const isWinner = !!uid && match.winnerUid === uid
  const canUndo = useMemo(() => isOrganizer && !isWinner && canRevert(match, matches, out), [isOrganizer, isWinner, match, matches, out])
  const games = match.score?.[slotNum - 1]
  const reportLabel = t('tournamentPage.reportAsWinner', { name: slot?.userName ?? '' })

  return (
    <SlotLine ref={drop.setNodeRef} isTarget={isTarget} data-place={id} data-slot={slot?.userName ?? ''} data-player={uid ?? undefined}>
      <Row gap="xs" pad="xs" style={{ minHeight: 34, opacity: drag.isDragging ? 0.4 : 1 }}>
        {canMove && (
          <DragHandle
            className="nopan"
            ref={(node) => drag.setNodeRef(node as unknown as HTMLElement | null)}
            size={14}
            aria-hidden
            {...drag.listeners}
          />
        )}
        <Row grow pad="none" style={{ minWidth: 0, paddingInline: 4 }}>
          <SlotName slot={slot} isWinner={isWinner && match.status === 'reported'} isOut={isOut} seed={uid ? seeds.get(uid) : undefined} />
        </Row>
        {(canMove || (isOpen && isFirstRound && !!slot)) && (
          <PlayerPicker className="nopan" title={t('tournamentPage.changePlayer')}>
            <ChevronsUpDown size={12} />
            <select
              aria-label={t('tournamentPage.changePlayer')}
              value={uid ?? ''}
              onChange={(e) => onAssignSlot(match.id, slotNum, e.target.value || null)}
            >
              {(isFirstRound || !uid) && <option value="">{t('tournamentPage.bye')}</option>}
              {movable.map((r) => <option key={r.uid} value={r.uid}>{r.userName}</option>)}
            </select>
          </PlayerPicker>
        )}
        {isOut && (match.status !== 'reported' || (match.forfeit && !isWinner)) && (
          <Badge tone="bad" title={t('tournamentPage.disqualified')}>{t('tournamentPage.dq')}</Badge>
        )}
        {games !== undefined && (
          <Text size="sm" bold={isWinner} tone={isWinner ? 'accent' : 'muted'} aria-label={t('tournamentPage.gamesWon', { count: games })}>
            {games}
          </Text>
        )}
        {canReport && (
          <PickButton
            type="button"
            size="sm"
            variant="ghost"
            title={reportLabel}
            aria-label={reportLabel}
            onClick={() => onEnterResult(match.id, uid!)}
          >
            <Check size={13} />
          </PickButton>
        )}
        {match.status === 'reported' && isWinner && (
          <WinnerMark aria-hidden><Check size={13} /></WinnerMark>
        )}
        {canUndo && (
          <IconButton
            type="button"
            size="sm"
            variant="ghost"
            title={t('tournamentPage.editResult')}
            aria-label={t('tournamentPage.editResult')}
            onClick={() => onRevertMatch(match.id)}
          >
            <Undo2 size={13} />
          </IconButton>
        )}
      </Row>
    </SlotLine>
  )
}

export function MatchCell(props: BracketInfo & { match: TournamentMatch }) {
  const { t } = useTranslation()
  const { match, currentUid, tournament } = props
  const isReady = tournament.status === 'in_progress' && match.status === 'ready'
  return (
    <MatchCard
      data-match={match.id}
      isMine={includesPlayer(match, currentUid) && match.status !== 'bye'}
      isWaiting={match.status === 'pending' || match.status === 'bye'}
    >
      <MatchSlot {...props} slotNum={1} />
      <MatchSlot {...props} slotNum={2} />
      {isReady && <ReadyDot role="img" title={t('tournamentPage.readyToPlay')} aria-label={t('tournamentPage.readyToPlay')} />}
    </MatchCard>
  )
}
