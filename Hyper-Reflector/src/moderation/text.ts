import type { TFunction } from 'i18next'

const KNOWN_ERRORS = ['not-allowed', 'account-not-found', 'reason-required', 'player-banned']

export function errorText(t: TFunction, error: unknown) {
  const code = error instanceof Error ? error.message : ''
  return t(`moderation.errors.${KNOWN_ERRORS.includes(code) ? code : 'other'}`)
}

export const untilText = (t: TFunction, until: number | null) =>
  until === null ? t('moderation.untilLifted') : t('moderation.until', { date: new Date(until).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })

export const lengthText = (t: TFunction, minutes: number | null) => {
  if (minutes === null) return t('moderation.length.forever')
  if (minutes < 60) return t('moderation.length.minutes', { count: minutes })
  if (minutes < 1440) return t('moderation.length.hours', { count: minutes / 60 })
  return t('moderation.length.days', { count: minutes / 1440 })
}
