import { createContext, useContext, useEffect } from 'react'
import { PlayerName } from '../PlayerName'
import { NameButton, Text } from '../../ui'

type PlayerLinksContext = {
  /** Shows a player's details. */
  openPlayer: (uid: string) => void
  /** A match someone asked to see from a player's details. A new object each time. */
  matchRequest: { matchId: string } | null
  /** The codes that tell players with the same name apart. */
  tags: Map<string, string>
}

export const PlayerLinksContext = createContext<PlayerLinksContext>({ openPlayer: () => {}, matchRequest: null, tags: new Map() })

export const useOpenPlayer = () => useContext(PlayerLinksContext).openPlayer

/** Runs when someone asks to see a match from a player's details. */
export function useMatchRequest(onRequest: (matchId: string) => void) {
  const { matchRequest } = useContext(PlayerLinksContext)
  useEffect(() => {
    if (matchRequest) onRequest(matchRequest.matchId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchRequest])
}

type PlayerLinkProps = { uid: string; name: string } & Pick<Parameters<typeof Text>[0], 'size' | 'bold' | 'tone'>

/** A name that opens the player's details. */
export function PlayerLink({ uid, name, ...text }: PlayerLinkProps) {
  const { openPlayer, tags } = useContext(PlayerLinksContext)
  return (
    <PlayerName name={name} tag={tags.get(uid)}>
      <NameButton type="button" onClick={() => openPlayer(uid)}><Text truncate {...text}>{name}</Text></NameButton>
    </PlayerName>
  )
}
