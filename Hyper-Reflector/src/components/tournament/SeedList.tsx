import { useState } from 'react'
import { useTranslation } from 'react-i18next'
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
import { Badge, IconButton, Input, PlayerRow, Row, Stack, Text } from '../../ui'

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

type SeedRowProps = {
  player: TournamentRegistration
  seed: number
  editable: boolean
  disabled: boolean
  onMove: (seed: number) => void
  onRemove: () => void
}

function SeedRow({ player, seed, editable, disabled, onMove, onRemove }: SeedRowProps) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: player.uid,
    disabled: !editable || disabled,
  })
  const hasRating = !player.isMock && !player.isGuest

  return (
    <li
      ref={setNodeRef}
      data-player={player.userName}
      style={{
        position: 'relative',
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
        zIndex: isDragging ? 1 : undefined,
      }}
    >
      <Row>
        {editable ? (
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
              disabled={disabled}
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
        ) : (
          <Text tone="muted" style={{ width: '3ch', textAlign: 'right' }}>{seed}</Text>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <PlayerRow name={player.userName} country={player.countryCode}>
            {player.isMock && <Badge>{t('tournamentPage.mockLabel')}</Badge>}
            {hasRating && <Text size="sm" tone="muted">{player.accountElo}</Text>}
            {editable && (
              <IconButton
                type="button"
                size="sm"
                variant="ghost"
                disabled={disabled}
                aria-label={t('tournamentPage.removePlayer', { name: player.userName })}
                onClick={onRemove}
              >
                <X size={13} />
              </IconButton>
            )}
          </PlayerRow>
        </div>
      </Row>
    </li>
  )
}

type SeedListProps = {
  /** Best seed first. */
  players: TournamentRegistration[]
  editable: boolean
  disabled: boolean
  /** Resolves once the new order is saved and `players` is up to date, or it could not be saved. */
  onReorder: (uids: string[]) => Promise<unknown>
  onRemove: (uid: string) => void
}

export function SeedList({ players, editable, disabled, onReorder, onRemove }: SeedListProps) {
  // Shows the new order while it is being saved.
  const [savingOrder, setSavingOrder] = useState<string[] | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const byUid = new Map(players.map((p) => [p.uid, p]))
  const shown = savingOrder ? savingOrder.flatMap((uid) => byUid.get(uid) ?? []) : players
  const uids = shown.map((p) => p.uid)

  const move = async (from: number, to: number) => {
    const order = arrayMove(uids, from, Math.min(Math.max(to, 0), uids.length - 1))
    setSavingOrder(order)
    await onReorder(order)
    setSavingOrder(null)
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) void move(uids.indexOf(String(active.id)), uids.indexOf(String(over.id)))
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={uids} strategy={verticalListSortingStrategy}>
        <Stack as="ol" gap="none">
          {shown.map((player, i) => (
            <SeedRow
              key={player.uid}
              player={player}
              seed={i + 1}
              editable={editable}
              disabled={disabled}
              onMove={(seed) => void move(i, seed - 1)}
              onRemove={() => onRemove(player.uid)}
            />
          ))}
        </Stack>
      </SortableContext>
    </DndContext>
  )
}
