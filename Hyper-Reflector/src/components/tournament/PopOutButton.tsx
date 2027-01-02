import { useTranslation } from 'react-i18next'
import { AppWindow } from 'lucide-react'
import styled from '@emotion/styled'
import { IconButton, TOUCH } from '../../ui'

/** Phones have no windows. */
const Tool = styled(IconButton)`
  ${TOUCH} { display: none; }
`

export function PopOutButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation()
  const label = t('tournamentPage.popOut')
  return (
    <Tool type="button" size="sm" variant="ghost" title={label} aria-label={label} onClick={onClick}>
      <AppWindow size={14} />
    </Tool>
  )
}
