import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { css, keyframes } from '@emotion/react'
import styled from '@emotion/styled'
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Lock, Plus, Users, X } from 'lucide-react'
import type { V2Lobby, V2Message } from '../../types'
import {
  Button, IconButton, ListButton, Panel, PanelBody, PanelFooter, PanelHeader, Row, Stack, StatusDot, Text,
} from '../../ui'

const DEFAULT_LOBBY_ID = 'Hyper Reflector'
const MAX_SUBSCRIPTIONS = 5

const LobbyRow = styled.div`
  position: relative;

  .leave { position: absolute; top: 4px; right: 4px; opacity: 0; }
  &:hover .leave, .leave:focus-visible { opacity: 1; background: ${({ theme }) => theme.colors.raised}; }
`

const pulse = keyframes`
  50% { opacity: 0.6; }
`

const QueueButton = styled(Button)`
  ${({ 'aria-pressed': queued }) => queued && css`animation: ${pulse} 1.4s ease-in-out infinite;`}
`

const SearchingCount = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  gap: 4px;
  min-width: 36px;
  color: ${({ theme }) => theme.colors.muted};
  font-size: ${({ theme }) => theme.font.size.sm};
  font-variant-numeric: tabular-nums;
`

type SortableLobbyProps = {
  name: string
  users?: number
  isActive: boolean
  isPrivate: boolean
  hasUnread: boolean
  onSelect: () => void
  onLeave: () => void
}

function SortableLobby({ name, users, isActive, isPrivate, hasUnread, onSelect, onLeave }: SortableLobbyProps) {
  const { t } = useTranslation()
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: name })
  const showUnread = hasUnread && !isActive
  const leaveLabel = t('header.leaveLobby', { lobbyId: name })

  return (
    <LobbyRow
      ref={setNodeRef}
      {...listeners}
      style={{
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
        zIndex: isDragging ? 1 : undefined,
      }}
    >
      <ListButton
        type="button"
        selected={isActive}
        aria-current={isActive ? 'true' : undefined}
        title={name}
        onClick={onSelect}
      >
        <Row gap="xs">
          {isPrivate && <Lock size={11} style={{ flexShrink: 0 }} />}
          <Text truncate bold={showUnread} tone={isActive || showUnread ? 'text' : 'muted'}>{name}</Text>
        </Row>
        <Row>
          {showUnread && <StatusDot tone="accent" pulsing />}
          {users !== undefined && <Text size="sm" tone="muted">{users}</Text>}
        </Row>
      </ListButton>
      {name !== DEFAULT_LOBBY_ID && (
        <IconButton
          type="button"
          className="leave"
          size="sm"
          variant="ghost"
          title={leaveLabel}
          aria-label={leaveLabel}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onLeave}
        >
          <X size={13} />
        </IconButton>
      )}
    </LobbyRow>
  )
}

function useUnreadLobbies(allMessages: Record<string, V2Message[]>, activeLobbyId: string) {
  const seenCounts = useRef<Record<string, number>>({})
  const [unread, setUnread] = useState<Set<string>>(new Set())

  useEffect(() => {
    setUnread((prev) => {
      const next = new Set(prev)
      next.delete(activeLobbyId)
      seenCounts.current[activeLobbyId] = allMessages[activeLobbyId]?.length ?? 0
      for (const [lobbyId, msgs] of Object.entries(allMessages)) {
        if (lobbyId === activeLobbyId) continue
        if (!(lobbyId in seenCounts.current)) seenCounts.current[lobbyId] = msgs.length
        else if (msgs.length > seenCounts.current[lobbyId]) next.add(lobbyId)
      }
      return next
    })
  }, [allMessages, activeLobbyId])

  return unread
}

type LobbySidebarProps = {
  lobbies: V2Lobby[]
  subscribedLobbyIds: string[]
  activeLobbyId: string
  allLobbyMessages: Record<string, V2Message[]>
  onSelect: (id: string) => void
  onLeave: (id: string) => void
  onAdd: () => void
  onReorder: (ids: string[]) => void
  rankQueueGame: string
  /** Players in the queue for that game, in any lobby. */
  searchingCount: number
  isRankQueued: boolean
  isInMatch: boolean
  matchesOffReason?: string
  onToggleRankQueued: (queued: boolean) => void
  debugTools?: ReactNode
}

export function LobbySidebar({
  lobbies, subscribedLobbyIds, activeLobbyId, allLobbyMessages, onSelect, onLeave, onAdd, onReorder,
  rankQueueGame, searchingCount, isRankQueued, isInMatch, matchesOffReason, onToggleRankQueued, debugTools,
}: LobbySidebarProps) {
  const { t } = useTranslation()
  const unread = useUnreadLobbies(allLobbyMessages, activeLobbyId)
  // A drag starts after 5px of movement so that normal clicks still work.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const from = subscribedLobbyIds.indexOf(String(active.id))
    const to = subscribedLobbyIds.indexOf(String(over.id))
    if (from !== -1 && to !== -1) onReorder(arrayMove(subscribedLobbyIds, from, to))
  }

  return (
    <Panel aria-label={t('header.lobbies')}>
      <PanelHeader>
        {t('header.lobbies')}
        {subscribedLobbyIds.length < MAX_SUBSCRIPTIONS && (
          <IconButton
            type="button"
            size="sm"
            variant="ghost"
            title={t('header.joinAnotherLobby')}
            aria-label={t('header.joinAnotherLobby')}
            onClick={onAdd}
          >
            <Plus size={15} />
          </IconButton>
        )}
      </PanelHeader>
      <PanelBody style={{ paddingTop: 0, paddingInline: 8 }}>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis, restrictToParentElement]}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={subscribedLobbyIds} strategy={verticalListSortingStrategy}>
            <Stack gap="xs">
              {subscribedLobbyIds.map((id) => {
                const lobby = lobbies.find((l) => l.name === id)
                return (
                  <SortableLobby
                    key={id}
                    name={id}
                    users={lobby?.users}
                    isActive={id === activeLobbyId}
                    isPrivate={!!lobby?.isPrivate}
                    hasUnread={unread.has(id)}
                    onSelect={() => onSelect(id)}
                    onLeave={() => onLeave(id)}
                  />
                )
              })}
            </Stack>
          </SortableContext>
        </DndContext>
      </PanelBody>
      <PanelFooter>
        <Stack grow gap="xs">
          {debugTools}
          <Text size="xs" tone="muted">{rankQueueGame}</Text>
          <Row>
            <QueueButton
              type="button"
              variant="primary"
              block
              aria-pressed={isRankQueued}
              disabled={isInMatch || (!!matchesOffReason && !isRankQueued)}
              title={isInMatch ? t('header.cannotQueueInMatch') : matchesOffReason}
              onClick={() => onToggleRankQueued(!isRankQueued)}
            >
              {isRankQueued ? t('header.searching') : t('header.rankedQueue')}
            </QueueButton>
            <SearchingCount title={t('header.searchingCount', { count: searchingCount })}>
              <Users size={14} aria-hidden="true" />
              <span aria-label={t('header.searchingCount', { count: searchingCount })}>{searchingCount}</span>
            </SearchingCount>
          </Row>
        </Stack>
      </PanelFooter>
    </Panel>
  )
}
