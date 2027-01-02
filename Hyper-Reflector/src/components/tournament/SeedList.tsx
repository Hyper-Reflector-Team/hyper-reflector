import { useTranslation } from 'react-i18next'
import { useTheme } from '@emotion/react'
import styled from '@emotion/styled'
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, X } from 'lucide-react'
import type { TournamentRegistration } from '../../types'
import { Badge, Button, IconButton, Input, Stack } from '../../ui'
import { isPresent } from '../../tournaments/tournamentRules'
import { TournamentPlayerCard, hasRatings } from './TournamentPlayerCard'

export const DragHandle = styled(GripVertical)`
  flex-shrink: 0;
  color: ${({ theme }) => theme.colors.muted};
  cursor: grab;
  touch-action: none;
  outline-offset: 2px;

  &:active { cursor: grabbing; }
`

const SeedInput = styled(Input)`
  width: 40px;
  height: 26px;
  padding: 0;
  text-align: center;
  appearance: textfield;

  &::-webkit-inner-spin-button { display: none; }
`

/** As wide as the longest thing it shows, so that nothing moves when someone checks in. */
const CHECK_IN_WIDTH = 78
const HERE_WIDTH = 44

type SeedRowProps = {
  player: TournamentRegistration
  seed: number
  editable: boolean
  withRatings: boolean
  onMove: (seed: number) => void
  onRemove: () => void
  showCheckIn: boolean
  /** Leave out for those who can only see it. */
  onCheckIn?: (isCheckedIn: boolean) => void
}

function SeedRow({ player, seed, editable, withRatings, onMove, onRemove, showCheckIn, onCheckIn }: SeedRowProps) {
  const { t } = useTranslation()
  const theme = useTheme()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: player.uid,
    disabled: !editable,
  })

  const isHere = isPresent(player)
  const checkIn = onCheckIn && !player.isMock ? (
    <Button
      type="button"
      size="sm"
      aria-pressed={isHere}
      aria-label={t('tournamentPage.checkInPlayer', { name: player.userName })}
      style={{ width: CHECK_IN_WIDTH, ...(isHere && { color: theme.colors.good }) }}
      onClick={() => onCheckIn(!isHere)}
    >
      {t(isHere ? 'tournamentPage.isHere' : 'tournamentPage.checkIn')}
    </Button>
  ) : (
    <span style={{ width: onCheckIn ? CHECK_IN_WIDTH : HERE_WIDTH, flexShrink: 0, textAlign: 'center' }}>
      {isHere && <Badge tone="good">{t('tournamentPage.isHere')}</Badge>}
    </span>
  )

  return (
    <TournamentPlayerCard
      ref={setNodeRef}
      data-player={player.userName}
      style={{
        position: 'relative',
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
        zIndex: isDragging ? 1 : undefined,
      }}
      player={player}
      withRatings={withRatings}
      showCode
      place={editable ? undefined : seed}
      start={editable && (
        <>
          <DragHandle
            size={16}
            {...attributes}
            {...listeners}
            aria-label={t('tournamentPage.dragPlayer', { name: player.userName })}
          />
          <SeedInput
            key={seed}
            type="number"
            min={1}
            defaultValue={seed}
            aria-label={t('tournamentPage.seedOf', { name: player.userName })}
            onFocus={(e) => e.target.select()}
            onKeyDown={(e) => {
              if (e.key === 'Escape') e.currentTarget.value = String(seed)
              if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
            }}
            onBlur={(e) => {
              const wanted = parseInt(e.target.value, 10)
              e.target.value = String(seed)
              if (wanted && wanted !== seed) onMove(wanted)
            }}
          />
        </>
      )}
      end={(showCheckIn || editable) && (
        <>
          {showCheckIn && checkIn}
          {editable && (
            <IconButton
              type="button"
              size="sm"
              variant="ghost"
              aria-label={t('tournamentPage.removePlayer', { name: player.userName })}
              onClick={onRemove}
            >
              <X size={13} />
            </IconButton>
          )}
        </>
      )}
    />
  )
}

type SeedListProps = {
  /** Best seed first. */
  players: TournamentRegistration[]
  editable: boolean
  onReorder: (uids: string[]) => void
  onRemove: (uid: string) => void
  /** Shows who is there. */
  showCheckIn?: boolean
  onCheckIn: (uid: string, isCheckedIn: boolean) => void
}

export function SeedList({ players, editable, onReorder, onRemove, showCheckIn = false, onCheckIn }: SeedListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const withRatings = hasRatings(players)
  const uids = players.map((p) => p.uid)

  const move = (from: number, to: number) =>
    onReorder(arrayMove(uids, from, Math.min(Math.max(to, 0), uids.length - 1)))

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) move(uids.indexOf(String(active.id)), uids.indexOf(String(over.id)))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={uids} strategy={verticalListSortingStrategy}>
        <Stack as="ol" gap="xs">
          {players.map((player, i) => (
            <SeedRow
              key={player.uid}
              player={player}
              seed={i + 1}
              editable={editable}
              withRatings={withRatings}
              onMove={(seed) => move(i, seed - 1)}
              onRemove={() => onRemove(player.uid)}
              showCheckIn={showCheckIn}
              onCheckIn={editable ? (isCheckedIn) => onCheckIn(player.uid, isCheckedIn) : undefined}
            />
          ))}
        </Stack>
      </SortableContext>
    </DndContext>
  )
}
