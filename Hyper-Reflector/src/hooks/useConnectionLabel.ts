import { useTranslation } from 'react-i18next'
import type { ConnectionQuality } from '../pings/connectionQuality'

/** Such as "On Wi-Fi · Unstable · Loses 6% of packets". Empty when nothing is known. */
export function useConnectionLabel(quality?: ConnectionQuality): string {
  const { t } = useTranslation()
  if (!quality) return ''
  return [
    quality.adapter !== 'unknown' && t(`connection.${quality.adapter}`),
    quality.issue && t('connection.unstable'),
    quality.issue && t(`connection.${quality.issue}`, { percent: quality.lossPercent, ms: Math.round(quality.jitterMs) }),
  ].filter(Boolean).join(' · ')
}
