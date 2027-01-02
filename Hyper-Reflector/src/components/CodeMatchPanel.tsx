import { useTranslation } from 'react-i18next'
import type { CodeMatch } from '../hooks/useCodeMatch'
import { CodeMatchError, CreateCodeForm, JoinCodeForm, WaitingCode } from './CodeMatchForms'
import { Divider, Stack, Text } from '../ui'

type CodeMatchPanelProps = {
  codeMatch: CodeMatch
  isInMatch: boolean
  onBeforeStart?: () => boolean
}

/** Everything in one column, for guests. */
export function CodeMatchPanel({ codeMatch, isInMatch, onBeforeStart }: CodeMatchPanelProps) {
  const { t } = useTranslation()
  if (isInMatch) {
    return <Text as="p" style={{ textAlign: 'center' }}>{t('codeMatch.inMatch')}</Text>
  }
  if (codeMatch.state.status === 'waiting' && codeMatch.state.code) return <WaitingCode codeMatch={codeMatch} />

  return (
    <Stack gap="lg">
      <CodeMatchError codeMatch={codeMatch} />
      <CreateCodeForm codeMatch={codeMatch} onBeforeStart={onBeforeStart} />
      <Divider />
      <JoinCodeForm codeMatch={codeMatch} onBeforeStart={onBeforeStart} />
      <Text as="p" size="sm" tone="muted">{t('codeMatch.addressNotice')}</Text>
    </Stack>
  )
}
