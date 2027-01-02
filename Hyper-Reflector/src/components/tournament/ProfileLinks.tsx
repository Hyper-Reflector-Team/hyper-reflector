import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { TournamentRegistration } from '../../types'
import { NameButton, Text } from '../../ui'

type OpenProfile = (uid: string) => (() => void) | undefined

const ProfileContext = createContext<OpenProfile>(() => undefined)

type ProfileLinksProps = {
  registrations: TournamentRegistration[]
  /** Leave out where profiles cannot be shown. */
  onOpenProfile?: (uid: string) => void
  children: ReactNode
}

/** Makes player names inside it open their profile. Players without an account have none. */
export function ProfileLinks({ registrations, onOpenProfile, children }: ProfileLinksProps) {
  const open = useMemo<OpenProfile>(() => {
    const withAccount = new Set(registrations.filter((r) => !r.isGuest && !r.isMock).map((r) => r.uid))
    return (uid) => (onOpenProfile && withAccount.has(uid) ? () => onOpenProfile(uid) : undefined)
  }, [registrations, onOpenProfile])
  return <ProfileContext.Provider value={open}>{children}</ProfileContext.Provider>
}

/** Undefined when this player has no profile to open. */
export const useProfileLink = (uid: string) => useContext(ProfileContext)(uid)

export function PlayerLink({ uid, name, ...text }: { uid: string; name: string } & Pick<Parameters<typeof Text>[0], 'size' | 'bold' | 'tone'>) {
  const open = useProfileLink(uid)
  const label = <Text truncate {...text}>{name}</Text>
  return open ? <NameButton type="button" onClick={open}>{label}</NameButton> : label
}
