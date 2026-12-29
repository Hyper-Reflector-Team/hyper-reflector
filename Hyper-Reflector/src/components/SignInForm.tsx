import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FirebaseError } from 'firebase/app'
import { Button, ErrorText, Field, Input, PasswordInput, Stack } from '../ui'

const BAD_CREDENTIAL_CODES = [
  'auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email',
]

export function SignInForm({ onSignIn }: { onSignIn: (email: string, password: string) => Promise<unknown> }) {
  const { t } = useTranslation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) return
    setLoading(true)
    setError(null)
    try {
      await onSignIn(email.trim(), password)
    } catch (err) {
      const isBadCredential = BAD_CREDENTIAL_CODES.includes((err as FirebaseError).code)
      setError(isBadCredential ? t('loginPage.incorrectCredentials') : t('loginPage.signInFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Stack as="form" gap="md" onSubmit={handleSubmit}>
      <ErrorText>{error}</ErrorText>
      <Field label={t('loginPage.email')}>
        <Input
          autoFocus
          data-autofocus
          type="email"
          autoComplete="username"
          value={email}
          maxLength={100}
          placeholder={t('loginPage.emailPlaceholder')}
          disabled={loading}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field label={t('loginPage.password')}>
        <PasswordInput
          showLabel={t('loginPage.show')}
          hideLabel={t('loginPage.hide')}
          autoComplete="current-password"
          value={password}
          maxLength={160}
          placeholder="••••••••"
          disabled={loading}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Button type="submit" variant="primary" block disabled={loading || !email.trim() || !password}>
        {loading ? t('loginPage.signingIn') : t('loginPage.signIn')}
      </Button>
    </Stack>
  )
}
