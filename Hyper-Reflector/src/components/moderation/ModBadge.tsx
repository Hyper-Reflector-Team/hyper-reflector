import { useTranslation } from 'react-i18next'
import { Badge } from '../../ui'

export function ModBadge({ show }: { show?: boolean }) {
  const { t } = useTranslation()
  return show ? <Badge title={t('moderation.badgeHint')}>{t('moderation.badge')}</Badge> : null
}
