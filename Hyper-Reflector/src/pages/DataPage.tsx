import { useTranslation } from 'react-i18next'
import { Centered, Text } from '../ui'

export function DataPage() {
  const { t } = useTranslation()
  return <Centered><Text tone="muted">{t('common.comingSoon')}</Text></Centered>
}
