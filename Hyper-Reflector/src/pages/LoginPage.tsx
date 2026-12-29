import { useTranslation } from 'react-i18next'
import { FormCard } from '../components/FormCard'
import { SignInForm } from '../components/SignInForm'
import { Button, Divider, Stack } from '../ui'
import { loginEmail } from '../utils/firebase'

type LoginPageProps = {
  onSignup?: () => void
  onPlayAsGuest?: () => void
  onUseOffline?: () => void
}

export function LoginPage({ onSignup, onPlayAsGuest, onUseOffline }: LoginPageProps = {}) {
  const { t } = useTranslation()
  return (
    <FormCard title={t('appV2.appName')} subtitle={t('loginPage.signInSubtitle')}>
      <SignInForm onSignIn={loginEmail} />
      <Stack>
        {onPlayAsGuest && <Button type="button" block onClick={onPlayAsGuest}>{t('codeMatch.title')}</Button>}
        {onUseOffline && <Button type="button" block onClick={onUseOffline}>{t('loginPage.useOffline')}</Button>}
      </Stack>
      {onSignup && (
        <>
          <Divider />
          <Button type="button" variant="link" onClick={onSignup}>{t('loginPage.createAccount')}</Button>
        </>
      )}
    </FormCard>
  )
}
