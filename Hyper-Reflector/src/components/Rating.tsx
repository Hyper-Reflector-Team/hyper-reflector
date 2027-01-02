import { useTranslation } from 'react-i18next'
import { getRank } from '../ranks'
import { HoverTip } from '../ui'

/** The player's rank picture. Hovering it shows the rank's name and their Elo. */
export function Rating({ elo, size = 22 }: { elo: number; size?: number }) {
  const { t } = useTranslation()
  const { id, image } = getRank(elo)
  return (
    <HoverTip label={`${t(`ranks.${id}`)} · ${t('playerList.elo', { elo })}`}>
      <img src={image} alt="" width={size} height={size} />
    </HoverTip>
  )
}
