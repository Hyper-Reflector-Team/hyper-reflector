import { useTranslation } from 'react-i18next'
import type { Rank } from '../ranks'

/** Names a rank with its tier, such as "Gold II". */
export function useRankName() {
  const { t } = useTranslation()
  return ({ id, tier }: Rank) => [t(`ranks.${id}`), tier].filter(Boolean).join(' ')
}
