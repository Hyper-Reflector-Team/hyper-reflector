import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import {
  DndContext, DragOverlay, MeasuringStrategy, PointerSensor, pointerWithin, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent,
} from '@dnd-kit/core'
import { getBestOf, getPlacements, isStillIn } from '../../tournaments/bracketEngine'
import { findCurrentMatch, getPools } from '../../tournaments/pools'
import { getDisqualified, type TournamentAction } from '../../tournaments/tournamentRules'
import { Button, ErrorText, Panel, Row, Stack, Text, isTouch } from '../../ui'
import { BracketCanvas, type BracketTarget } from './BracketCanvas'
import { DisqualifyButton } from './DisqualifyButton'
import { FindPlayer } from './FindPlayer'
import { includesPlayer, type BracketInfo } from './MatchCell'
import { PopOutButton } from './PopOutButton'
import { PoolsOverview } from './PoolsOverview'
import { useMatchRequest } from './PlayerLinks'
import { ScoreDialog } from './ScoreDialog'
import { StageTabs, type Stage } from './StageTabs'
import { TournamentMenu } from './TournamentMenu'

type BracketViewProps = Pick<BracketInfo, 'tournament' | 'matches' | 'registrations' | 'isOrganizer' | 'currentUid'> & {
  onAct: (action: TournamentAction) => void
  /** Something that went wrong, shown where it can be seen in full view. */
  problem: string | null
  /** Takes all the space there is, in a window of its own. */
  fill?: boolean
  onPopOut?: () => void
}

/** How long a player is held over a tab before it opens. */
const OPEN_TAB_MS = 400

const DragPreview = styled(Panel)`
  width: max-content;
  padding: ${({ theme }) => theme.space.xs} ${({ theme }) => theme.space.md};
  border-color: ${({ theme }) => theme.colors.accent};
  border-radius: ${({ theme }) => theme.radius.md};
  cursor: grabbing;
`

export function BracketView(props: BracketViewProps) {
  const { t } = useTranslation()
  const { tournament, matches, registrations, isOrganizer, currentUid, problem, fill, onPopOut, onAct } = props
  const [draggedUid, setDraggedUid] = useState<string | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const hasStarted = tournament.status !== 'registration_open' && tournament.status !== 'seeding'
  const isFinished = tournament.status === 'completed' || tournament.status === 'cancelled'
  const inBracket = new Set(matches.flatMap((m) => [m.slot1?.uid, m.slot2?.uid]).filter((uid) => !!uid))
  const movable = isOrganizer && !isFinished
    ? registrations.filter(({ uid, isDisqualified }) => !isDisqualified && (isStillIn(matches, uid) || !inBracket.has(uid)))
    : []
  const out = useMemo(() => getDisqualified(registrations), [registrations])
  const seeds = new Map(registrations.map((r, i) => [r.uid, i + 1] as const).filter(([uid]) => inBracket.has(uid)))

  const [result, setResult] = useState<{ matchId: string; winnerUid: string } | null>(null)
  // Another window or organizer can change the match while its score is being entered.
  const resultMatch = result && isOrganizer && tournament.status === 'in_progress'
    ? matches.find((m) => m.id === result.matchId && m.status === 'ready' && includesPlayer(m, result.winnerUid))
    : undefined
  const info: BracketInfo = {
    tournament, matches, registrations, isOrganizer, currentUid, movable, seeds, draggedUid, out,
    onEnterResult: (matchId, winnerUid) => setResult({ matchId, winnerUid }),
    onAssignSlot: (matchId, slotNum, uid) => onAct({ type: 'assignSlot', matchId, slotNum, uid }),
    onRevertMatch: (matchId) => onAct({ type: 'revertMatch', matchId }),
  }

  const nameOf = (uid: string) => registrations.find((r) => r.uid === uid)?.userName ?? ''
  const champions =
    tournament.status === 'completed'
      ? getPlacements(matches, out).filter((p) => p.placement === 1).flatMap((p) => registrations.find((r) => r.uid === p.uid) ?? [])
      : []

  const myMatch = tournament.status === 'in_progress'
    ? matches.find((m) => m.status === 'ready' && includesPlayer(m, currentUid))
    : undefined
  const opponent = (myMatch?.slot1?.uid === currentUid ? myMatch?.slot2 : myMatch?.slot1)?.userName

  const pools = useMemo(() => getPools(matches), [matches])
  const finals = useMemo(() => matches.filter((m) => m.pool == null), [matches])
  const [pickedStage, setPickedStage] = useState<Stage>('overview')
  const [target, setTarget] = useState<BracketTarget | null>(null)
  const isOverTab = useRef(false)
  const openTab = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Changing the pool size can remove the one that is open.
  const openPool = typeof pickedStage === 'number' ? pools[pickedStage] : undefined
  const stage: Stage = pools.length === 0 ? 'finals' : typeof pickedStage === 'number' && !openPool ? 'overview' : pickedStage
  const shown = openPool?.matches ?? finals
  const openStage = (next: Stage) => {
    setTarget(null)
    setPickedStage(next)
  }
  const showMatch = (next: BracketTarget) => {
    setPickedStage(matches.find((m) => m.id === next.matchId)?.pool ?? 'finals')
    setTarget(next)
  }
  useMatchRequest((matchId) => showMatch({ matchId }))

  const poolTitle = (index: number) => t('tournamentPage.poolNamed', { name: pools[index]?.name })
  const title =
    tournament.format === 'round-robin' ? t('tournamentPage.matches')
    : openPool ? poolTitle(openPool.index)
    : t(pools.length ? 'tournamentPage.finalsTab' : 'tournamentPage.bracket')
  const tabs = pools.length > 0 && <StageTabs pools={pools} active={stage} onChange={openStage} />
  const myMatchLine = myMatch && (
    <Row>
      <Text bold>
        {t('tournamentPage.yourMatch', { name: opponent })}
        {myMatch.pool != null && ` (${poolTitle(myMatch.pool)})`}
      </Text>
      <Button type="button" variant="link" onClick={() => showMatch({ matchId: myMatch.id })}>
        {t('tournamentPage.showMatch')}
      </Button>
    </Row>
  )

  const endDrag = () => {
    clearTimeout(openTab.current)
    isOverTab.current = false
    setDraggedUid(null)
  }
  const handleDragOver = ({ over }: DragOverEvent) => {
    clearTimeout(openTab.current)
    const next: Stage | undefined = over?.data.current?.stage
    isOverTab.current = next !== undefined
    if (next !== undefined && next !== stage) openTab.current = setTimeout(() => openStage(next), OPEN_TAB_MS)
  }
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    endDrag()
    const place = over?.data.current
    // The player's own card is gone after changing tabs, so what it said about them may be too.
    if (place?.matchId && draggedUid && over!.id !== active.id) info.onAssignSlot(place.matchId, place.slotNum, draggedUid)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      // Scrolling would move the tab away from the player held over it.
      autoScroll={{ canScroll: () => !isOverTab.current }}
      // The places move when the bracket is moved during a drag.
      measuring={{ droppable: { strategy: MeasuringStrategy.Always, frequency: 100 } }}
      onDragStart={({ active }) => setDraggedUid(active.data.current?.uid ?? null)}
      onDragOver={handleDragOver}
      onDragCancel={endDrag}
      onDragEnd={handleDragEnd}
    >
      <Stack gap={fill ? 'none' : 'md'} style={fill ? { height: '100%' } : undefined}>
        {hasStarted && (
          <TournamentMenu
            matches={matches}
            pools={pools}
            registrations={registrations}
            out={out}
            currentUid={currentUid}
            champions={champions}
            // Beside the bracket the page has its own.
            actions={fill && isOrganizer && tournament.status !== 'cancelled' && (
              <DisqualifyButton
                registrations={registrations}
                matches={matches}
                isOver={tournament.status === 'completed'}
                problem={problem}
                onAct={onAct}
              />
            )}
            onShowMatch={(matchId) => showMatch({ matchId })}
          />
        )}
        {stage === 'overview' ? (
          <PoolsOverview
            pools={pools}
            finals={finals}
            currentUid={currentUid}
            fill={fill}
            actions={
              <>
                <FindPlayer players={registrations} onFind={(uid) => {
                  const match = findCurrentMatch(matches, uid)
                  if (match) showMatch({ matchId: match.id, uid: uid! })
                }} />
                {onPopOut && <PopOutButton onClick={onPopOut} />}
              </>
            }
            header={<>{tabs}{myMatchLine}</>}
            onOpenPool={openStage}
            onOpenFinals={() => openStage('finals')}
          />
        ) : (
          <BracketCanvas
            title={title}
            info={info}
            shown={shown}
            fill={fill}
            onPopOut={onPopOut}
            target={target}
            onShowMatch={showMatch}
            fullHeader={problem && <ErrorText>{problem}</ErrorText>}
            header={
              <>
                {tabs}
                {myMatchLine}
                <Text as="p" size="sm" tone="muted">
                  {typeof stage === 'number' &&
                    `${t(tournament.format === 'double-elim' ? 'tournamentPage.poolHintDouble' : 'tournamentPage.poolHintSingle')} `}
                  {tournament.format !== 'round-robin' && movable.length > 1 &&
                    `${t(pools.length ? 'tournamentPage.swapHintPools' : 'tournamentPage.swapHint')} `}
                  {t(isTouch() ? 'tournamentPage.panHintTouch' : 'tournamentPage.panHint')}
                </Text>
              </>
            }
          />
        )}
      </Stack>
      {result && resultMatch && (
        <ScoreDialog
          key={`${resultMatch.slot1?.uid}/${resultMatch.slot2?.uid}`}
          match={resultMatch}
          bestOf={getBestOf(tournament, matches, resultMatch)}
          winnerUid={result.winnerUid}
          onSave={(winnerUid, score) => {
            setResult(null)
            onAct({ type: 'reportMatch', matchId: resultMatch.id, winnerUid, score })
          }}
          onDisqualify={(uid) => {
            setResult(null)
            onAct({ type: 'disqualify', uid })
          }}
          onClose={() => setResult(null)}
        />
      )}
      <DragOverlay dropAnimation={null}>
        {draggedUid && <DragPreview>{nameOf(draggedUid)}</DragPreview>}
      </DragOverlay>
    </DndContext>
  )
}
