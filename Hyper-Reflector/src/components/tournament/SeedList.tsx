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
import { useProfileLink } from './ProfileLinks'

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
  onMove: (seed: number) => void
  onRemove: () => void
}

function SeedRow({ player, seed, editable, onMove, onRemove }: SeedRowProps) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: player.uid,
    disabled: !editable,
  })
  const openProfile = useProfileLink(player.uid)
  const hasRating = !player.isMock && !player.isGuest && player.accountElo !== null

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
          <PlayerRow name={player.userName} country={player.countryCode} onOpen={openProfile}>
            {player.isMock && <Badge>{t('tournamentPage.mockLabel')}</Badge>}
            {hasRating && <Text size="sm" tone="muted">{player.accountElo}</Text>}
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
  onReorder: (uids: string[]) => void
  onRemove: (uid: string) => void
}

export function SeedList({ players, editable, onReorder, onRemove }: SeedListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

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
        <Stack as="ol" gap="none">
          {players.map((player, i) => (
            <SeedRow
              key={player.uid}
              player={player}
              seed={i + 1}
              editable={editable}
              onMove={(seed) => move(i, seed - 1)}
              onRemove={() => onRemove(player.uid)}
            />
          ))}
        </Stack>
      </SortableContext>
    </DndContext>
  )
}
