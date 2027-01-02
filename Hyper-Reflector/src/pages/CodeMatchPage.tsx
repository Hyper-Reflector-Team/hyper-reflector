import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CreateCodeForm, JoinCodeForm } from '../components/CodeMatchForms'
import type { CodeMatch } from '../hooks/useCodeMatch'
import { EmptyText, Grid, Page, Panel, Section, Switch, Text } from '../ui'

export function CodeMatchPage({ codeMatch, isInMatch }: { codeMatch: CodeMatch; isInMatch: boolean }) {
  const { t } = useTranslation()
  const [isDirect, setIsDirect] = useState(false)

  return (
    <Page title={t('codeMatch.title')}>
      {isInMatch ? (
        <Panel><EmptyText>{t('codeMatch.inMatch')}</EmptyText></Panel>
      ) : (
        <>
          <Grid minWidth="320px">
            <Section title={t('codeMatch.createTitle')}>
              <CreateCodeForm codeMatch={codeMatch} isDirect={isDirect} />
            </Section>
            <Section title={t('codeMatch.joinTitle')}>
              <JoinCodeForm codeMatch={codeMatch} isDirect={isDirect} />
            </Section>
          </Grid>
          <Section
            title={t('codeMatch.direct')}
            accessory={
              <Switch
                label={t('codeMatch.direct')}
                checked={isDirect}
                disabled={codeMatch.state.status !== 'idle'}
                onChange={setIsDirect}
              />
            }
          >
            <Text as="p" size="sm" tone="muted">{t('codeMatch.directNotice')}</Text>
          </Section>
        </>
      )}
    </Page>
  )
}
