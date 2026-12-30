import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_GAME_ROM } from '../../games'
import type { Tournament, TournamentFormat } from '../../types'
import { Button, ErrorText, Field, Grid, Input, Modal, Select, Spinner, Stack } from '../../ui'
import {
  COMMON_TIMEZONES, detectBrowserTimezone, getUtcOffsetLabel, utcInstantToZonedInputs, zonedTimeToUtcIso,
} from '../../utils/timezone'
import { MAX_PLAYERS } from '../../tournaments/bracketEngine'
import type { NewTournament } from '../../tournaments/tournamentSource'
import { GameSelect } from '../GameSelect'
import { FORMATS, FORMAT_LABELS } from './formats'

const pad = (n: number) => String(n).padStart(2, '0')
const toDateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const toTimeInput = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

type TournamentDialogProps = {
  /** Set to edit this tournament. Leave out to create one. */
  tournament?: Tournament
  registrationCount?: number
  /** Results are in, so the bracket type can no longer change. */
  formatLocked?: boolean
  onClose: () => void
  /** Resolves to false when it could not be saved, or to the reason why. */
  onSubmit: (details: NewTournament) => Promise<boolean | string>
}

export function TournamentDialog({ tournament, registrationCount = 0, formatLocked = false, onClose, onSubmit }: TournamentDialogProps) {
  const { t } = useTranslation()
  const [initial] = useState(() => {
    const timezone = tournament?.timezone ?? detectBrowserTimezone()
    const start = tournament?.startDate ? utcInstantToZonedInputs(tournament.startDate, timezone) : null
    return {
      name: tournament?.name ?? '',
      description: tournament?.description ?? '',
      gameName: tournament?.gameName ?? DEFAULT_GAME_ROM,
      format: tournament?.format ?? ('single-elim' as TournamentFormat),
      maxParticipants: tournament?.maxParticipants != null ? String(tournament.maxParticipants) : '',
      date: start?.date ?? '',
      time: start?.time ?? '',
      timezone,
    }
  })
  const [form, setForm] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (changes: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...changes }))

  const now = new Date()
  const today = toDateInput(now)
  const mustStartLater = !tournament || tournament.status === 'registration_open'
  const timezones = COMMON_TIMEZONES.some((z) => z.id === form.timezone)
    ? COMMON_TIMEZONES
    : [{ id: form.timezone, label: form.timezone }, ...COMMON_TIMEZONES]

  const remakesBracket = !!tournament && tournament.status !== 'registration_open' && form.format !== tournament.format
  const formatHint = formatLocked
    ? t('tournamentPage.formatLocked')
    : remakesBracket && t('tournamentPage.formatRemakesBracket')

  const handleSubmit = async () => {
    const name = form.name.trim()
    if (!name) return setError(t('tournamentPage.nameRequired'))

    const maxParticipants = form.maxParticipants.trim() ? parseInt(form.maxParticipants, 10) : null
    if (maxParticipants !== null && maxParticipants < registrationCount) {
      return setError(t('tournamentPage.maxParticipantsTooLow', { count: registrationCount }))
    }

    if (maxParticipants !== null && !(maxParticipants >= 2 && maxParticipants <= MAX_PLAYERS[form.format])) {
      return setError(t('tournamentPage.maxParticipantsRange', { max: MAX_PLAYERS[form.format] }))
    }

    const startDate = form.date ? zonedTimeToUtcIso(form.date, form.time || '00:00', form.timezone) : null
    if (startDate && mustStartLater && new Date(startDate).getTime() < Date.now()) {
      return setError(t('tournamentPage.startDateInPast'))
    }

    setSubmitting(true)
    setError(null)
    const result = await onSubmit({
      name,
      description: form.description.trim(),
      gameName: form.gameName,
      format: form.format,
      maxParticipants,
      startDate,
      timezone: startDate ? form.timezone : null,
    })
    setSubmitting(false)
    if (typeof result === 'string') setError(result)
    else if (!result) setError(tournament ? t('tournamentPage.updateFailed') : t('tournamentPage.createFailed'))
  }

  return (
    <Modal
      title={tournament ? t('tournamentPage.editTournament') : t('tournamentPage.createTournament')}
      closeLabel={t('tournamentPage.cancel')}
      onClose={onClose}
      busy={submitting}
      footer={
        <>
          <Button type="button" block disabled={submitting} onClick={onClose}>{t('tournamentPage.cancel')}</Button>
          <Button type="button" variant="primary" block disabled={submitting} onClick={() => void handleSubmit()}>
            {submitting && <Spinner size={14} inline />}
            {tournament ? t('tournamentPage.save') : t('tournamentPage.create')}
          </Button>
        </>
      }
    >
      <Stack gap="md">
        <ErrorText>{error}</ErrorText>
        <Field label={t('tournamentPage.name')}>
          <Input
            data-autofocus
            value={form.name}
            maxLength={48}
            placeholder={tournament ? undefined : t('tournamentPage.namePlaceholder')}
            onChange={(e) => update({ name: e.target.value })}
          />
        </Field>
        <Field label={t('tournamentPage.descriptionOptional')}>
          <Input value={form.description} maxLength={200} onChange={(e) => update({ description: e.target.value })} />
        </Field>
        <Grid columns="1fr 1fr">
          <GameSelect
            label={t('tournamentPage.game')}
            value={form.gameName}
            onChange={(gameName) => update({ gameName })}
          />
          <Field label={t('tournamentPage.format')} hint={formatHint}>
            <Select
              value={form.format}
              disabled={formatLocked}
              onChange={(e) => update({ format: e.target.value as TournamentFormat })}
            >
              {FORMATS.map((format) => <option key={format} value={format}>{t(FORMAT_LABELS[format])}</option>)}
            </Select>
          </Field>
        </Grid>
        <Field
          label={t('tournamentPage.maxParticipants')}
          hint={form.format === 'round-robin' && t('tournamentPage.roundRobinLimit', { max: MAX_PLAYERS['round-robin'] })}
        >
          <Input
            type="number"
            min={tournament ? registrationCount : 2}
            max={MAX_PLAYERS[form.format]}
            value={form.maxParticipants}
            onChange={(e) => update({ maxParticipants: e.target.value })}
          />
        </Field>
        <Grid columns="1fr 1fr">
          <Field label={t('tournamentPage.startDate')}>
            <Input
              type="date"
              value={form.date}
              min={mustStartLater ? today : undefined}
              onChange={(e) => { update({ date: e.target.value }); setError(null) }}
            />
          </Field>
          <Field label={t('tournamentPage.startTime')}>
            <Input
              type="time"
              value={form.time}
              min={!tournament && form.date === today ? toTimeInput(now) : undefined}
              disabled={!form.date}
              onChange={(e) => { update({ time: e.target.value }); setError(null) }}
            />
          </Field>
        </Grid>
        <Field label={t('tournamentPage.timezone')}>
          <Select value={form.timezone} disabled={!form.date} onChange={(e) => update({ timezone: e.target.value })}>
            {timezones.map((z) => <option key={z.id} value={z.id}>{z.label} ({getUtcOffsetLabel(z.id)})</option>)}
          </Select>
        </Field>
      </Stack>
    </Modal>
  )
}
