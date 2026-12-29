import { useState } from 'react'
import { createUserWithEmailAndPassword } from 'firebase/auth'
import { useTranslation } from 'react-i18next'
import type { FirebaseError } from 'firebase/app'
import { auth } from '../utils/firebase'
import api from '../external-api/requests'
import { validateName } from '../utils/validation'
import i18n from '../i18n'
import { FormCard } from '../components/FormCard'
import { Button, ErrorText, Field, Input, PasswordInput, Stack, Text } from '../ui'

type SignupPageProps = {
  onBack: () => void
}

const mapFirebaseError = (err: FirebaseError) => {
  switch (err.code) {
    case 'auth/email-already-in-use': return i18n.t('signupPage.emailAlreadyInUse')
    case 'auth/weak-password': return i18n.t('signupPage.weakPassword')
    case 'auth/invalid-email': return i18n.t('signupPage.invalidEmail')
    default: return i18n.t('signupPage.genericError')
  }
}

export function SignupPage({ onBack }: SignupPageProps) {
  const { t } = useTranslation()
  const [form, setForm] = useState({ name: '', email: '', pass: '', repass: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nameWarning, setNameWarning] = useState<string | null>(null)
  const [showPass, setShowPass] = useState(false)

  const update = (key: keyof typeof form, value: string) =>
    setForm(prev => ({ ...prev, [key]: value }))

  const handleValidateName = (value: string) => {
    const error = validateName(value, { label: t('signupPage.displayName') })
    setNameWarning(error)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (form.pass !== form.repass) return setError(t('signupPage.passwordsMustMatch'))
    if (!form.name.trim() || nameWarning) return setError(t('signupPage.provideDisplayName'))
    setLoading(true)
    setError(null)
    const displayName = form.name.trim()
    try {
      // Store the display name BEFORE creating the Firebase user.
      // onAuthStateChanged fires immediately after createUserWithEmailAndPassword,
      // before api.createAccount can run, so the backend won't have this user yet.
      // The fallback in AppV2 reads this key to avoid defaulting to the email prefix.
      sessionStorage.setItem('v2_pending_display_name', displayName)
      await createUserWithEmailAndPassword(auth, form.email.trim(), form.pass)
      await api.createAccount(auth, displayName, form.email.trim())
      await api.addLoggedInUser(auth)
      sessionStorage.removeItem('v2_pending_display_name')
      // onAuthStateChanged in AppV2 will fire again once the backend has the user
    } catch (err) {
      sessionStorage.removeItem('v2_pending_display_name')
      const fe = err as FirebaseError
      setError('code' in fe ? mapFirebaseError(fe) : t('signupPage.unexpectedError'))
    } finally {
      setLoading(false)
    }
  }

  const required = (key: string) => <span>{t(key)} <Text tone="bad">*</Text></span>

  const canSubmit =
    form.name.trim() && !nameWarning && form.email.trim() && form.pass && form.repass && !loading

  return (
    <FormCard title={t('signupPage.title')} subtitle={t('signupPage.subtitle')} width={400}>
      <ErrorText>{error}</ErrorText>
      <Stack as="form" gap="md" onSubmit={handleSubmit}>
        <Field label={required('signupPage.displayName')} hint={t('signupPage.displayNameHint')} error={nameWarning}>
          <Input
            autoFocus
            value={form.name}
            maxLength={16}
            placeholder={t('signupPage.displayNamePlaceholder')}
            disabled={loading}
            aria-invalid={!!nameWarning}
            onChange={e => { update('name', e.target.value); handleValidateName(e.target.value) }}
          />
        </Field>
        <Field label={required('signupPage.email')}>
          <Input
            type="email"
            value={form.email}
            maxLength={50}
            placeholder={t('signupPage.emailPlaceholder')}
            disabled={loading}
            onChange={e => update('email', e.target.value)}
          />
        </Field>
        <Field label={required('signupPage.password')} hint={t('signupPage.passwordHint')}>
          <PasswordInput
            showLabel={t('signupPage.show')}
            hideLabel={t('signupPage.hide')}
            visible={showPass}
            onVisibleChange={setShowPass}
            value={form.pass}
            maxLength={160}
            placeholder="••••••••"
            disabled={loading}
            onChange={e => update('pass', e.target.value)}
          />
        </Field>
        <Field label={required('signupPage.confirmPassword')}>
          <Input
            type={showPass ? 'text' : 'password'}
            value={form.repass}
            maxLength={160}
            placeholder="••••••••"
            disabled={loading}
            onChange={e => update('repass', e.target.value)}
          />
        </Field>
        <Button type="submit" variant="primary" block disabled={!canSubmit}>
          {loading ? t('signupPage.creatingAccount') : t('signupPage.title')}
        </Button>
      </Stack>
      <Button type="button" variant="link" onClick={onBack}>{t('signupPage.backToSignIn')}</Button>
    </FormCard>
  )
}
