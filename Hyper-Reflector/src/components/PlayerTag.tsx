import { useTranslation } from 'react-i18next'
import { Text } from '../ui/components/text'

/** The number that tells players with the same name apart. */
export function PlayerTag({ tag, size = 'xs' }: { tag?: string; size?: 'xs' | 'sm' }) {
  const { t } = useTranslation()
  if (!tag) return null
  return <Text size={size} tone="muted" title={t('playerList.tagHint')} style={{ flexShrink: 0 }}>#{tag}</Text>
}
