import { useTranslation } from 'react-i18next'
import flame from '../assets/images/win streak.gif'
import { HoverTip } from '../ui'

// The flame only fills the middle of the picture, so the empty space around it is pulled in.
const FLAME = { width: 36, height: 36, maxWidth: 'none', margin: '-7px -11px -9px' }

/** A flame for the corner of a player's picture. Hovering it shows the number. */
export function WinStreak({ count }: { count: number }) {
  const { t } = useTranslation()
  if (count <= 0) return null
  return (
    <HoverTip label={t('playerList.streakCount', { count })}>
      <img src={flame} alt="" style={FLAME} />
    </HoverTip>
  )
}
