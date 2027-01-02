import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CodeMatchError, CreateCodeForm, JoinCodeForm, WaitingCode } from '../components/CodeMatchForms'
import type { CodeMatch } from '../hooks/useCodeMatch'
import { EmptyText, Grid, Page, Panel, Row, Section, Switch, Text } from '../ui'

export function CodeMatchPage({ codeMatch, isInMatch }: { codeMatch: CodeMatch; isInMatch: boolean }) {
  const { t } = useTranslation()
  const [isDirect, setIsDirect] = useState(false)
  const { status, code } = codeMatch.state
  const isWaiting = status === 'waiting' && !!code

  return (
    <Page title={t('codeMatch.title')}>
      {isInMatch ? (
        <Panel><EmptyText>{t('codeMatch.inMatch')}</EmptyText></Panel>
      ) : (
        <>
          <Text as="p" tone="muted">{t('codeMatch.accountSubtitle')}</Text>
          <CodeMatchError codeMatch={codeMatch} />
          <Grid minWidth="320px">
            <Section title={t('codeMatch.createTitle')}>
              {isWaiting
                ? <WaitingCode codeMatch={codeMatch} />
                : <CreateCodeForm codeMatch={codeMatch} isDirect={isDirect} />}
            </Section>
            <Section title={t('codeMatch.joinTitle')}>
              <JoinCodeForm codeMatch={codeMatch} isDirect={isDirect} />
            </Section>
          </Grid>
          <Section title={t('codeMatch.connection')}>
            <Row justify="space-between" gap="lg">
              <div>
                <Text as="p">{t('codeMatch.direct')}</Text>
                <Text as="p" size="sm" tone="muted">{t('codeMatch.directNotice')}</Text>
              </div>
              <Switch
                label={t('codeMatch.direct')}
                checked={isDirect}
                disabled={status === 'pending' || isWaiting}
                onChange={setIsDirect}
              />
            </Row>
          </Section>
        </>
      )}
    </Page>
  )
}
