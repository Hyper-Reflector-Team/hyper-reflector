import { useState, useEffect } from 'react'
import styled from '@emotion/styled'
import { Users, Lock, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { V2Lobby } from '../types'
import { DEFAULT_GAME_ROM, getGameName } from '../games'
import { GameSelect } from './GameSelect'
import { validateName } from '../utils/validation'
import { Badge, Button, ErrorText, Input, Modal, Row, Stack, Text, ownProps } from '../ui'

const LobbyCard = styled('div', ownProps('selected'))<{ selected: boolean }>`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.space.sm};
  padding: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md};
  background: ${({ theme, selected }) => (selected ? theme.colors.raised : 'transparent')};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
`

type LobbySelectorProps = {
  lobbies: V2Lobby[]
  currentLobbyId: string
  subscribedLobbyIds: string[]
  onJoin: (lobbyId: string, pass?: string) => boolean
  onCreate: (lobbyId: string, pass: string, isPrivate: boolean, gameName?: string) => boolean
  onClose: () => void
  joinError?: string | null
  onClearJoinError?: () => void
}

export function LobbySelector({
  lobbies,
  currentLobbyId,
  subscribedLobbyIds,
  onJoin,
  onCreate,
  onClose,
  joinError,
  onClearJoinError,
}: LobbySelectorProps) {
  const { t } = useTranslation()
  const [joinPassInputs, setJoinPassInputs] = useState<Record<string, string>>({})
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPass, setNewPass] = useState('')
  const [newGame, setNewGame] = useState(DEFAULT_GAME_ROM)
  const [error, setError] = useState<string | null>(null)
  const [pendingPrivateLobbyId, setPendingPrivateLobbyId] = useState<string | null>(null)

  useEffect(() => {
    if (pendingPrivateLobbyId && subscribedLobbyIds.includes(pendingPrivateLobbyId)) {
      onClose()
    }
  }, [subscribedLobbyIds, pendingPrivateLobbyId, onClose])

  const handleJoin = (lobby: V2Lobby) => {
    if (subscribedLobbyIds.includes(lobby.name)) return
    const pass = joinPassInputs[lobby.name] || ''
    const ok = onJoin(lobby.name, pass)
    if (!ok) return
    if (lobby.isPrivate) {
      setPendingPrivateLobbyId(lobby.name)
    } else {
      onClose()
    }
  }

  const handleCreate = () => {
    const name = newName.trim()
    const nameError = validateName(name, { max: 24, label: t('validation.labelLobbyName') })
    if (nameError) { setError(nameError); return }
    const ok = onCreate(name, newPass.trim(), newPass.trim() !== '', newGame)
    if (ok) onClose()
    else setError(t('lobbySelector.couldNotCreate'))
  }

  const createForm = (
    <Stack grow gap="sm">
      <Text bold>{t('lobbySelector.newLobby')}</Text>
      <ErrorText>{error}</ErrorText>
      <Row>
        <Input
          autoFocus
          aria-label={t('lobbySelector.lobbyNamePlaceholder')}
          placeholder={t('lobbySelector.lobbyNamePlaceholder')}
          value={newName}
          maxLength={24}
          onChange={e => { setNewName(e.target.value); setError(null) }}
        />
        <Input
          type="password"
          aria-label={t('lobbySelector.passwordOptionalPlaceholder')}
          placeholder={t('lobbySelector.passwordOptionalPlaceholder')}
          value={newPass}
          onChange={e => setNewPass(e.target.value)}
        />
      </Row>
      <GameSelect label={t('lobbySelector.game')} value={newGame} onChange={setNewGame} />
      <Row justify="end">
        <Button type="button" onClick={() => { setCreating(false); setError(null) }}>{t('lobbySelector.cancel')}</Button>
        <Button type="button" variant="primary" onClick={handleCreate}>{t('lobbySelector.create')}</Button>
      </Row>
    </Stack>
  )

  return (
    <Modal
      title={t('lobbySelector.title')}
      closeLabel={t('lobbySelector.cancel')}
      accessory={
        <Text size="sm" tone="muted" style={{ flex: 1 }}>
          {t('lobbySelector.lobbiesAvailable', { count: lobbies.length })}
        </Text>
      }
      closeOnBackdrop
      onClose={onClose}
      width={620}
      height={540}
      footer={
        creating ? createForm : (
          <Button type="button" block onClick={() => setCreating(true)}>
            <Plus size={14} /> {t('lobbySelector.createNewLobby')}
          </Button>
        )
      }
    >
      <Stack gap="xs">
        {lobbies.length === 0 && (
          <Text as="p" tone="muted" style={{ padding: 32, textAlign: 'center' }}>{t('lobbySelector.noLobbiesYet')}</Text>
        )}
        {lobbies.map(lobby => {
          const isSubscribed = subscribedLobbyIds.includes(lobby.name)
          const isActive = lobby.name === currentLobbyId
          const passwordShowing = lobby.name in joinPassInputs
          return (
            <LobbyCard key={lobby.name} selected={isActive}>
              <Row>
                <Row grow>
                  <Text truncate bold>{lobby.name}</Text>
                  {lobby.isPrivate && <Lock size={13} style={{ flexShrink: 0 }} />}
                  <Text size="sm" tone="muted" truncate>{getGameName(lobby.gameName)}</Text>
                </Row>
                <Row gap="xs">
                  <Users size={13} />
                  <Text size="sm" tone="muted">{lobby.users}</Text>
                </Row>
                {isSubscribed ? (
                  <Badge tone="accent">{isActive ? t('lobbySelector.active') : t('lobbySelector.joined')}</Badge>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    onClick={() =>
                      lobby.isPrivate && !passwordShowing
                        ? setJoinPassInputs(prev => ({ ...prev, [lobby.name]: '' }))
                        : handleJoin(lobby)
                    }
                  >
                    {t('lobbySelector.join')}
                  </Button>
                )}
              </Row>
              {lobby.isPrivate && !isSubscribed && passwordShowing && (
                <Stack gap="xs">
                  <ErrorText>{lobby.name === pendingPrivateLobbyId && joinError}</ErrorText>
                  <Row>
                    <Input
                      autoFocus
                      type="password"
                      aria-label={t('lobbySelector.passwordPlaceholder')}
                      placeholder={t('lobbySelector.passwordPlaceholder')}
                      value={joinPassInputs[lobby.name]}
                      onChange={e => {
                        setJoinPassInputs(prev => ({ ...prev, [lobby.name]: e.target.value }))
                        onClearJoinError?.()
                      }}
                      onKeyDown={e => e.key === 'Enter' && handleJoin(lobby)}
                    />
                    <Button type="button" variant="primary" onClick={() => handleJoin(lobby)}>
                      {t('lobbySelector.go')}
                    </Button>
                  </Row>
                </Stack>
              )}
            </LobbyCard>
          )
        })}
      </Stack>
    </Modal>
  )
}
