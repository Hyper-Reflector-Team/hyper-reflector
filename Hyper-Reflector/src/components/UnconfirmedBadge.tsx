import { useTranslation } from 'react-i18next'

export function UnconfirmedBadge({ count }: { count?: number }) {
  const { t } = useTranslation()
  return (
    <span
      className="px-1 py-0.5 rounded border text-[10px] leading-none"
      style={{ borderColor: 'var(--v2-border)', color: 'var(--v2-muted)' }}
      title={t('playerProfilePage.unconfirmedHint')}
    >
      {count === undefined ? t('playerProfilePage.unconfirmed') : t('playerProfilePage.unconfirmedCount', { count })}
    </span>
  )
}
