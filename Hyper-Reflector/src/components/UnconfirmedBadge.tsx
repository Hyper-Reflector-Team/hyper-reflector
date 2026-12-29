import { useTranslation } from 'react-i18next'
import { Badge } from '../ui'

export function UnconfirmedBadge({ count }: { count?: number }) {
  const { t } = useTranslation()
  return (
    <Badge title={t('playerProfilePage.unconfirmedHint')}>
      {count === undefined ? t('playerProfilePage.unconfirmed') : t('playerProfilePage.unconfirmedCount', { count })}
    </Badge>
  )
}
