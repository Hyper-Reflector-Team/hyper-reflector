import { RefreshCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../ui'

type ActionProps = { disabled?: boolean; onClick: () => void }

/** Sits in the title row of a section. */
export function RefreshButton({ disabled, onClick }: ActionProps) {
  const { t } = useTranslation()
  return (
    <Button type="button" size="sm" variant="ghost" disabled={disabled} onClick={onClick}>
      <RefreshCcw size={13} /> {t('profilesPage.refresh')}
    </Button>
  )
}

/** Sits below a list. */
export function LoadMoreButton({ disabled, onClick }: ActionProps) {
  const { t } = useTranslation()
  return (
    <Button type="button" size="sm" block disabled={disabled} onClick={onClick}>
      {t('profilesPage.loadMore')}
    </Button>
  )
}
