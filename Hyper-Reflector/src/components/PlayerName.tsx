import type { ReactNode } from 'react'
import { HoverTip } from '../ui/components/HoverTip'
import { Text } from '../ui/components/text'

type PlayerNameProps = {
  name: string
  /** Tells players with the same name apart. */
  tag?: string
  /** Anything else the tooltip should say. */
  extra?: string
  /** For a name that isn't plain text. */
  children?: ReactNode
}

/** A name that shows the full name and the player's code when hovered. */
export function PlayerName({ name, tag, extra, children }: PlayerNameProps) {
  const fullName = tag ? `${name} #${tag}` : name
  return (
    <HoverTip wrapsText label={[fullName, extra].filter(Boolean).join(' · ')}>
      {children ?? <Text truncate>{name}</Text>}
    </HoverTip>
  )
}
