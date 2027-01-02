import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff, Swords, Trash2 } from 'lucide-react'
import { getGameName } from '../games'
import type { ModerationTools, Mute } from '../moderation/types'
import { STICKERS } from '../stickers'
import { useSettingsStore } from '../state/store'
import type { V2Message, V2User } from '../types'
import { EmptyText, Badge, ChatMessage, IconButton, Panel, PanelBody, PanelFooter, PanelHeader, Row, Stack, Text } from '../ui'
import { formatTime } from '../utils/formatTime'
import { readStickerCode } from '../utils/stickerCode'
import { groupMessages } from '../utils/groupMessages'
import { ChatInput } from './lobby/ChatInput'
import { HostBadge } from './lobby/HostBadge'
import { OpponentConnection } from './lobby/OpponentConnection'
import { ModBadge } from './moderation/ModBadge'
import { MuteNotice } from './moderation/MuteNotice'
import { ChallengeReply } from './shell/ChallengeReply'

export function MessageText({ text, currentUserName }: { text: string; currentUserName?: string }) {
  const code = readStickerCode(text)
  const sticker = code && STICKERS.find((entry) => entry.code === code)
  if (sticker) return <img src={sticker.image} alt={sticker.name} title={sticker.name} width={96} height={96} style={{ display: 'block' }} />
  return text.split(/(@\S+)/g).map((part, i) =>
    part.startsWith('@') ? (
      <Text key={i} tone="accent" bold={part.slice(1).toLowerCase() === currentUserName?.toLowerCase()}>{part}</Text>
    ) : (
      part
    ),
  )
}

type ChallengeMessageProps = {
  msg: V2Message
  currentUser: V2User | null
  opponent?: V2User
  onAccept?: (id: string) => void
  onDecline?: (id: string) => void
}

function ChallengeMessage({ msg, currentUser, opponent, onAccept, onDecline }: ChallengeMessageProps) {
  const { t } = useTranslation()
  const canReply = msg.challengeOpponentId === currentUser?.uid && !msg.challengeStatus
  return (
    <Panel style={{ flexShrink: 0 }}>
      <Stack pad="sm">
        <Row wrap>
          <Swords size={14} />
          <Text>{msg.text}</Text>
          {msg.challengeGameName && <Badge tone="accent">{getGameName(msg.challengeGameName)}</Badge>}
          {msg.challengeStatus && (
            <Text size="sm" tone="muted">
              {t(`chatPanel.${msg.challengeStatus}`)}
            </Text>
          )}
        </Row>
        {!msg.challengeStatus && <OpponentConnection opponent={opponent} viewer={currentUser} />}
        {canReply && (
          <ChallengeReply
            acceptLabel={t('chatPanel.accept')}
            declineLabel={t('chatPanel.decline')}
            onAccept={() => onAccept?.(msg.id)}
            onDecline={() => onDecline?.(msg.id)}
          />
        )}
      </Stack>
    </Panel>
  )
}

function LobbyPassword({ password }: { password: string }) {
  const { t } = useTranslation()
  const [shown, setShown] = useState(false)
  const label = shown ? t('chatPanel.hidePassword') : t('chatPanel.showPassword')
  return (
    <Row gap="xs">
      <Text size="sm" tone="muted" mono>{shown ? password : '••••••'}</Text>
      <IconButton type="button" size="sm" variant="ghost" title={label} aria-label={label} onClick={() => setShown(!shown)}>
        {shown ? <EyeOff size={14} /> : <Eye size={14} />}
      </IconButton>
    </Row>
  )
}

type ChatPanelProps = {
  lobbyName: string
  messages: V2Message[]
  currentUser: V2User | null
  users: V2User[]
  lobbyGame?: string
  lobbyPassword?: string
  hostUid?: string
  onSend: (text: string) => boolean
  onAcceptChallenge?: (messageId: string) => void
  onDeclineChallenge?: (messageId: string) => void
  mute?: Mute | null
  moderation?: ModerationTools
}

export function ChatPanel({
  lobbyName, messages, currentUser, users, lobbyGame, lobbyPassword, hostUid, onSend, onAcceptChallenge, onDeclineChallenge,
  mute, moderation,
}: ChatPanelProps) {
  const { t } = useTranslation()
  const bottomRef = useRef<HTMLDivElement>(null)
  const mutedUsers = useSettingsStore((s) => s.mutedUsers)
  const usersById = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users])
  const visibleMessages = useMemo(
    () => messages.filter((m) => m.role !== 'user' || !m.senderUid || !mutedUsers.includes(m.senderUid)),
    [messages, mutedUsers],
  )
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [visibleMessages])

  const renderMessage = (msg: V2Message, continued: boolean) => {
    if (msg.role === 'system') {
      return <Text key={msg.id} as="p" size="sm" tone="muted" style={{ overflowWrap: 'anywhere' }}>{msg.text}</Text>
    }
    if (msg.role === 'challenge') {
      const isOurs = msg.challengeChallengerId === currentUser?.uid
      return (
        <ChallengeMessage
          key={msg.id}
          msg={msg}
          currentUser={currentUser}
          opponent={usersById.get((isOurs ? msg.challengeOpponentId : msg.challengeChallengerId) ?? '')}
          onAccept={onAcceptChallenge}
          onDecline={onDeclineChallenge}
        />
      )
    }
    const isSelf = !!msg.senderUid && msg.senderUid === currentUser?.uid
    const sender = usersById.get(msg.senderUid ?? '') ?? (isSelf ? currentUser : undefined)
    const canDelete = !!moderation && (isSelf || moderation.role === 'owner' || !sender?.isModerator)
    return (
      <ChatMessage
        key={msg.id}
        name={msg.userName ?? ''}
        avatar={sender?.userProfilePic}
        avatarBadge={!!hostUid && msg.senderUid === hostUid && <HostBadge show />}
        title={sender?.userTitle}
        time={formatTime(msg.timeStamp)}
        isSelf={isSelf}
        continued={continued}
        tag={msg.senderTag ?? sender?.tag}
        badge={<ModBadge show={sender?.isModerator} />}
        action={canDelete && (
          <IconButton
            type="button"
            size="sm"
            variant="ghost"
            title={t('moderation.deleteMessage')}
            aria-label={t('moderation.deleteMessage')}
            onClick={() => moderation.onDeleteMessage(msg.id)}
          >
            <Trash2 size={14} />
          </IconButton>
        )}
      >
        <MessageText text={msg.text} currentUserName={currentUser?.userName} />
      </ChatMessage>
    )
  }

  return (
    <Panel clear>
      <PanelHeader>
        <Row>
          <Text bold truncate>{lobbyName}</Text>
          <Text size="sm" tone="muted" truncate>{getGameName(lobbyGame)}</Text>
        </Row>
        {lobbyPassword && <LobbyPassword key={lobbyName} password={lobbyPassword} />}
      </PanelHeader>
      <PanelBody>
        <Stack gap="md">
          {visibleMessages.length === 0 && (
            <EmptyText>{t('chatPanel.noMessages')}</EmptyText>
          )}
          {groupMessages(visibleMessages).map((group) => (
            <Stack key={group[0].id} gap="xs">{group.map((msg, i) => renderMessage(msg, i > 0))}</Stack>
          ))}
          <div ref={bottomRef} />
        </Stack>
      </PanelBody>
      <PanelFooter>
        {mute ? <MuteNotice mute={mute} /> : <ChatInput users={users} currentUserUid={currentUser?.uid} noCooldown={!!moderation || (!!hostUid && hostUid === currentUser?.uid)} onSend={onSend} />}
      </PanelFooter>
    </Panel>
  )
}
