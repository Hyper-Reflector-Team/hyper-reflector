import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import styled from '@emotion/styled'
import { Bell, BellOff } from 'lucide-react'
import type { V2Message, V2User } from '../../types'
import { Badge, Button, Divider, IconButton, PanelHeader, Popover, Row, Stack, Text } from '../../ui'
import { formatTime } from '../../utils/formatTime'
import { OpponentConnection } from '../lobby/OpponentConnection'
import { ChallengeReply } from './ChallengeReply'
import { MenuButton } from './MenuButton'

const Anchor = styled.div`
  position: relative;
`

const Count = styled.span`
  position: absolute;
  top: 3px;
  right: 3px;
  min-width: 16px;
  padding: 0 4px;
  border-radius: ${({ theme }) => theme.radius.full};
  background: ${({ theme }) => theme.colors.accent};
  color: ${({ theme }) => theme.colors.onAccent};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.font.weight.bold};
  line-height: 16px;
`

const BellButton = styled(MenuButton)`
  position: relative;
`

type NotificationsMenuProps = {
  notifications: V2Message[]
  users: V2User[]
  currentUser: V2User
  muted: boolean
  isAfk: boolean
  onAccept: (id: string) => void
  onDecline: (id: string) => void
  onToggleMute: () => void
  onToggleAfk: () => void
}

export function NotificationsMenu({
  notifications, users, currentUser, muted, isAfk, onAccept, onDecline, onToggleMute, onToggleAfk,
}: NotificationsMenuProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [clearedIds, setClearedIds] = useState<Set<string>>(new Set())
  const anchorRef = useRef<HTMLDivElement>(null)

  const visible = notifications.filter((n) => !clearedIds.has(n.id))
  const unreadCount = visible.filter((n) => !n.challengeStatus).length
  const MuteIcon = muted ? BellOff : Bell
  const muteLabel = muted ? t('notificationsPanel.unmuteNotifications') : t('notificationsPanel.muteNotifications')

  useEffect(() => {
    if (!open) return
    const closeOutside = (e: MouseEvent) => {
      if (!anchorRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', closeOutside)
    return () => document.removeEventListener('mousedown', closeOutside)
  }, [open])

  return (
    <Anchor ref={anchorRef}>
      <BellButton
        type="button"
        title={t('header.notifications')}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MuteIcon size={16} /> {t('header.alerts')}
        {!muted && unreadCount > 0 && <Count>{unreadCount > 9 ? '9+' : unreadCount}</Count>}
      </BellButton>

      {open && (
        <Popover style={{ top: 'calc(100% + 8px)', right: 0, width: 320 }}>
          <PanelHeader>
            {t('notificationsPanel.title')}
            <Row gap="xs">
              <Button
                type="button"
                size="sm"
                variant={isAfk ? 'primary' : 'ghost'}
                aria-pressed={isAfk}
                title={isAfk ? t('notificationsPanel.clearAfk') : t('notificationsPanel.setAfk')}
                onClick={onToggleAfk}
              >
                {t('notificationsPanel.afk')}
              </Button>
              <IconButton type="button" size="sm" variant="ghost" title={muteLabel} aria-label={muteLabel} onClick={onToggleMute}>
                <MuteIcon size={14} />
              </IconButton>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={notifications.length === 0}
                onClick={() => setClearedIds(new Set(notifications.map((n) => n.id)))}
              >
                {t('notificationsPanel.clearAll')}
              </Button>
            </Row>
          </PanelHeader>
          <Divider />
          <Stack scroll gap="none" style={{ maxHeight: 320 }}>
            {visible.length === 0 && (
              <Text as="p" size="sm" tone="muted" style={{ padding: 20, textAlign: 'center' }}>
                {t('notificationsPanel.noNotifications')}
              </Text>
            )}
            {visible.map((msg) => (
              <Stack key={msg.id} pad="md" gap="xs">
                <Row justify="space-between">
                  <Text bold truncate>{msg.userName ?? t('notificationsPanel.unknownUser')}</Text>
                  <Text size="xs" tone="muted">{formatTime(msg.timeStamp)}</Text>
                </Row>
                <Text as="p" size="sm" tone="muted">{msg.text}</Text>
                {msg.challengeStatus ? (
                  <Row>
                    <Badge tone={msg.challengeStatus === 'accepted' ? 'good' : 'bad'}>
                      {t(`notificationsPanel.${msg.challengeStatus}`)}
                      {msg.challengeResponder
                        ? ` ${t('notificationsPanel.respondedBy', { name: msg.challengeResponder })}`
                        : ''}
                    </Badge>
                  </Row>
                ) : (
                  <>
                  <OpponentConnection opponent={users.find((u) => u.uid === msg.challengeChallengerId)} viewer={currentUser} />
                  <ChallengeReply
                    acceptLabel={t('notificationsPanel.accept')}
                    declineLabel={t('notificationsPanel.decline')}
                    onAccept={() => onAccept(msg.id)}
                    onDecline={() => onDecline(msg.id)}
                  />
                  </>
                )}
              </Stack>
            ))}
          </Stack>
        </Popover>
      )}
    </Anchor>
  )
}
