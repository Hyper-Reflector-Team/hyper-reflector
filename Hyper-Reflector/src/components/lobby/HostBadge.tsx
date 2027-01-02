import { useTranslation } from 'react-i18next'
import host from '../../assets/images/lobby_host.png'
import { HoverTip } from '../../ui'

/** Marks the player who made the lobby. Goes on the corner of their picture, or after their name where there is none. */
export function HostBadge({ show }: { show?: boolean }) {
  const { t } = useTranslation()
  if (!show) return null
  return (
    <HoverTip label={t('playerList.lobbyHost')}>
      <img src={host} alt="" style={{ width: 24, height: 24, maxWidth: 'none', margin: -3 }} />
    </HoverTip>
  )
}
