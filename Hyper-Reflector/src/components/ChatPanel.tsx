import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff, Swords } from 'lucide-react'
import { getGameName } from '../games'
import { useSettingsStore } from '../state/store'
import type { V2Message, V2User } from '../types'
import { Badge, ChatMessage, IconButton, Panel, PanelBody, PanelFooter, PanelHeader, Row, Stack, Text } from '../ui'
import { formatTime } from '../utils/formatTime'
import { ChatInput } from './lobby/ChatInput'
import { ChallengeReply } from './shell/ChallengeReply'

function MessageText({ text, currentUserName }: { text: string; currentUserName?: string }) {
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
  currentUserUid?: string
  onAccept?: (id: string) => void
  onDecline?: (id: string) => void
}

function ChallengeMessage({ msg, currentUserUid, onAccept, onDecline }: ChallengeMessageProps) {
  const { t } = useTranslation()
  const canReply = msg.challengeOpponentId === currentUserUid && !msg.challengeStatus
  return (
    <Panel style={{ flexShrink: 0 }}>
      <Stack pad="sm">
        <Row wrap>
          <Swords size={14} />
          <Text>{msg.text}</Text>
          {msg.challengeGameName && <Badge tone="accent">{getGameName(msg.challengeGameName)}</Badge>}
          {msg.challengeStatus && (
            <Text size="sm" tone="muted">
              {msg.challengeStatus === 'accepted' ? t('chatPanel.accepted') : t('chatPanel.declined')}
            </Text>
          )}
        </Row>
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
  onSend: (text: string) => boolean
  onAcceptChallenge?: (messageId: string) => void
  onDeclineChallenge?: (messageId: string) => void
}

export function ChatPanel({
  lobbyName, messages, currentUser, users, lobbyGame, lobbyPassword, onSend, onAcceptChallenge, onDeclineChallenge,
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

  const renderMessage = (msg: V2Message) => {
    if (msg.role === 'system') {
      return <Text key={msg.id} as="p" size="sm" tone="muted" style={{ overflowWrap: 'anywhere' }}>{msg.text}</Text>
    }
    if (msg.role === 'challenge') {
      return (
        <ChallengeMessage
          key={msg.id}
          msg={msg}
          currentUserUid={currentUser?.uid}
          onAccept={onAcceptChallenge}
          onDecline={onDeclineChallenge}
        />
      )
    }
    const isSelf = !!msg.senderUid && msg.senderUid === currentUser?.uid
    const sender = usersById.get(msg.senderUid ?? '') ?? (isSelf ? currentUser : undefined)
    return (
      <ChatMessage
        key={msg.id}
        name={msg.userName ?? ''}
        avatar={sender?.userProfilePic}
        title={sender?.userTitle}
        time={formatTime(msg.timeStamp)}
        isSelf={isSelf}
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
            <Text as="p" tone="muted" style={{ paddingTop: 24, textAlign: 'center' }}>{t('chatPanel.noMessages')}</Text>
          )}
          {visibleMessages.map(renderMessage)}
          <div ref={bottomRef} />
        </Stack>
      </PanelBody>
      <PanelFooter>
        <ChatInput users={users} currentUserUid={currentUser?.uid} onSend={onSend} />
      </PanelFooter>
    </Panel>
  )
}
