import { useTranslation } from 'react-i18next'
import moderator from '../../assets/images/moderator.png'
import { HoverTip } from '../../ui'

/** Goes right after a moderator's name. */
export function ModBadge({ show }: { show?: boolean }) {
  const { t } = useTranslation()
  if (!show) return null
  return (
    <HoverTip label={t('moderation.badgeHint')}>
      <img src={moderator} alt="" style={{ width: 24, height: 24, maxWidth: 'none', margin: -3 }} />
    </HoverTip>
  )
}
