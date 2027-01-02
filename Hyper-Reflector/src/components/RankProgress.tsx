import { useTranslation } from 'react-i18next'
import { useRankName } from '../hooks/useRankName'
import { getRankProgress } from '../ranks'
import { ProgressBar, Text } from '../ui'

/** How far a player is from the next rank. */
export function RankProgress({ elo }: { elo: number }) {
  const { t } = useTranslation()
  const rankName = useRankName()
  const { next, progress } = getRankProgress(elo)
  const label = next ? t('eloPopup.toNext', { elo: next.minElo - elo, rank: rankName(next) }) : t('eloPopup.highest')
  return (
    <>
      <ProgressBar value={progress} label={label} />
      <Text size="xs" tone="muted">{label}</Text>
    </>
  )
}
