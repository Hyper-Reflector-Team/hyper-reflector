import { useTranslation } from 'react-i18next'
import { FormCard } from '../components/FormCard'
import { CodeMatchPanel } from '../components/CodeMatchPanel'
import type { CodeMatch } from '../hooks/useCodeMatch'

export function CodeMatchPage({ codeMatch, isInMatch }: { codeMatch: CodeMatch; isInMatch: boolean }) {
  const { t } = useTranslation()
  return (
    <FormCard title={t('codeMatch.title')} subtitle={t('codeMatch.accountSubtitle')}>
      <CodeMatchPanel codeMatch={codeMatch} isInMatch={isInMatch} canChooseDirect />
    </FormCard>
  )
}
