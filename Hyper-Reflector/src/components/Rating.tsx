import { useTranslation } from 'react-i18next'
import { useRankName } from '../hooks/useRankName'
import { getRank } from '../ranks'
import { HoverTip } from '../ui'

/** The player's rank picture. Hovering it shows the rank's name and their Elo. */
export function Rating({ elo, size = 22 }: { elo: number; size?: number }) {
  const { t } = useTranslation()
  const rankName = useRankName()
  const rank = getRank(elo)
  return (
    <HoverTip label={`${rankName(rank)} · ${t('playerList.elo', { elo })}`}>
      <img src={rank.image} alt="" width={size} height={size} />
    </HoverTip>
  )
}
