import { useTranslation } from 'react-i18next'
import { CodeMatchCard } from '../components/CodeMatchCard'
import { CodeMatchPanel } from '../components/CodeMatchPanel'
import type { CodeMatch } from '../hooks/useCodeMatch'

export function CodeMatchPage({ codeMatch, isInMatch }: { codeMatch: CodeMatch; isInMatch: boolean }) {
  const { t } = useTranslation()
  return (
    <CodeMatchCard subtitle={t('codeMatch.accountSubtitle')}>
      <CodeMatchPanel codeMatch={codeMatch} isInMatch={isInMatch} />
    </CodeMatchCard>
  )
}
