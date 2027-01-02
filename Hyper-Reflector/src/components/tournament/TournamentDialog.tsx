import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DEFAULT_GAME_ROM } from '../../games'
import type { Tournament, TournamentFormat } from '../../types'
import { Button, Checkbox, ErrorText, Field, FieldGroup, Grid, Input, Modal, Row, Select, Spinner, Stack, Text, TextArea } from '../../ui'
import { detectBrowserTimezone, utcInstantToZonedInputs, zonedTimeToUtcIso } from '../../utils/timezone'
import { BEST_OF, MAX_PLAYERS, POOL_SIZES } from '../../tournaments/bracketEngine'
import { MAX_STREAMS, cleanStreamLink } from '../../tournaments/streamLinks'
import type { NewTournament } from '../../tournaments/tournamentSource'
import { CountryPicker } from '../CountryPicker'
import { GameSelect } from '../GameSelect'
import { FORMATS, FORMAT_LABELS, bestOfLabel, describePools } from './formats'
import { StartPicker } from './StartPicker'

type TournamentDialogProps = {
  /** Set to edit this tournament. Leave out to create one. */
  tournament?: Tournament
  registrationCount?: number
  /** Results are in, so the bracket type can no longer change. */
  formatLocked?: boolean
  /** Nobody else can see tournaments on this PC, so hiding one makes no sense. */
  isLocal?: boolean
  onClose: () => void
  /** Resolves to false when it could not be saved, or to the reason why. */
  onSubmit: (details: NewTournament) => Promise<boolean | string>
}

export function TournamentDialog({ tournament, registrationCount = 0, formatLocked = false, isLocal = false, onClose, onSubmit }: TournamentDialogProps) {
  const { t } = useTranslation()
  const [initial] = useState(() => {
    const timezone = tournament?.timezone ?? detectBrowserTimezone()
    const start = tournament?.startDate ? utcInstantToZonedInputs(tournament.startDate, timezone) : null
    return {
      name: tournament?.name ?? '',
      description: tournament?.description ?? '',
      country: tournament?.country ?? null,
      unlisted: tournament?.unlisted ?? false,
      gameName: tournament?.gameName ?? DEFAULT_GAME_ROM,
      format: tournament?.format ?? ('single-elim' as TournamentFormat),
      maxParticipants: tournament?.maxParticipants != null ? String(tournament.maxParticipants) : '',
      bestOf: tournament?.bestOf ?? 1,
      finalsBestOf: tournament?.finalsBestOf ?? null,
      poolSize: tournament?.poolSize ?? null,
      streams: tournament?.streams?.join('\n') ?? '',
      date: start?.date ?? '',
      time: start?.time ?? '',
      timezone,
    }
  })
  const [form, setForm] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const update = (changes: Partial<typeof form>) => setForm((prev) => ({ ...prev, ...changes }))

  const mustStartLater = !tournament || tournament.status === 'registration_open'
  const startDate = form.date && form.time ? zonedTimeToUtcIso(form.date, form.time, form.timezone) : null
  const startChanged = !tournament?.startDate || (['date', 'time', 'timezone'] as const).some((key) => form[key] !== initial[key])
  const startsInPast = !!startDate && mustStartLater && startChanged && Date.parse(startDate) < Date.now()

  const wasMade = !!tournament && tournament.status !== 'registration_open'
  const remakesBracket = wasMade && form.format !== tournament.format
  const poolHint = form.format === 'round-robin' ? t('tournamentPage.noPoolsRoundRobin')
    : formatLocked ? t('tournamentPage.poolsLocked')
    : describePools(t, form.format, form.poolSize, registrationCount || parseInt(form.maxParticipants, 10) || 0)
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

    if (startsInPast) return setError(t('tournamentPage.startDateInPast'))

    const streams: string[] = []
    for (const text of form.streams.split(/\s+/).filter(Boolean)) {
      const link = cleanStreamLink(text)
      if (!link) return setError(t('tournamentPage.streamNotKnown', { link: text }))
      if (!streams.includes(link)) streams.push(link)
    }
    if (streams.length > MAX_STREAMS) return setError(t('tournamentPage.tooManyStreams', { max: MAX_STREAMS }))

    setSubmitting(true)
    setError(null)
    const result = await onSubmit({
      name,
      description: form.description.trim(),
      country: form.country,
      unlisted: form.unlisted,
      gameName: form.gameName,
      format: form.format,
      maxParticipants,
      startDate: startChanged ? startDate : tournament?.startDate ?? null,
      timezone: startDate ? form.timezone : null,
      bestOf: form.bestOf,
      finalsBestOf: form.format === 'round-robin' ? null : form.finalsBestOf,
      poolSize: form.format === 'round-robin' ? null : form.poolSize,
      streams,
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
        <Stack style={{ flex: 1, minWidth: 0 }}>
          <ErrorText>{error}</ErrorText>
          <Row>
            <Button type="button" block disabled={submitting} onClick={onClose}>{t('tournamentPage.cancel')}</Button>
            <Button type="button" variant="primary" block disabled={submitting} onClick={() => void handleSubmit()}>
              {submitting && <Spinner size={14} inline />}
              {tournament ? t('tournamentPage.save') : t('tournamentPage.create')}
            </Button>
          </Row>
        </Stack>
      }
    >
      <Stack gap="md">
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
          <TextArea rows={2} value={form.description} maxLength={200} onChange={(e) => update({ description: e.target.value })} />
        </Field>
        <FieldGroup label={t('tournamentPage.countryOptional')}>
          <CountryPicker
            block
            value={form.country}
            placeholder={t('tournamentPage.searchCountry')}
            onChange={(country) => update({ country })}
            onClear={() => update({ country: null })}
          />
        </FieldGroup>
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
        <Grid columns="1fr 1fr">
          <Field label={t('tournamentPage.matchLength')}>
            <Select value={form.bestOf} onChange={(e) => update({ bestOf: Number(e.target.value) })}>
              {BEST_OF.map((games) => <option key={games} value={games}>{bestOfLabel(t, games)}</option>)}
            </Select>
          </Field>
          <Field label={t('tournamentPage.finalsLength')}>
            <Select
              value={form.format === 'round-robin' ? '' : form.finalsBestOf ?? ''}
              disabled={form.format === 'round-robin'}
              onChange={(e) => update({ finalsBestOf: Number(e.target.value) || null })}
            >
              <option value="">{t('tournamentPage.sameLength')}</option>
              {BEST_OF.map((games) => <option key={games} value={games}>{bestOfLabel(t, games)}</option>)}
            </Select>
          </Field>
        </Grid>
        <Grid columns="1fr 1fr">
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
          <Field label={t('tournamentPage.pools')} hint={poolHint}>
            <Select
              value={form.format === 'round-robin' ? '' : form.poolSize ?? ''}
              disabled={formatLocked || form.format === 'round-robin'}
              onChange={(e) => update({ poolSize: Number(e.target.value) || null })}
            >
              <option value="">{t('tournamentPage.noPools')}</option>
              {POOL_SIZES.map((size) => <option key={size} value={size}>{t('tournamentPage.poolsUpTo', { count: size })}</option>)}
            </Select>
          </Field>
        </Grid>
        <StartPicker
          value={form}
          onChange={(changes) => { update(changes); setError(null) }}
          futureOnly={mustStartLater}
          error={startsInPast && t('tournamentPage.startDateInPast')}
        />
        <Field label={t('tournamentPage.streamLinks')} hint={t('tournamentPage.streamLinksHint', { max: MAX_STREAMS })}>
          <TextArea
            rows={2}
            value={form.streams}
            placeholder="https://www.twitch.tv/..."
            style={{ minHeight: 56 }}
            onChange={(e) => update({ streams: e.target.value })}
          />
        </Field>
        {!isLocal && (
          <Stack gap="xs">
            <Checkbox label={t('tournamentPage.unlistedOption')} checked={form.unlisted} onChange={(unlisted) => update({ unlisted })} />
            <Text size="xs" tone="muted">{t('tournamentPage.unlistedHint')}</Text>
          </Stack>
        )}
      </Stack>
    </Modal>
  )
}
