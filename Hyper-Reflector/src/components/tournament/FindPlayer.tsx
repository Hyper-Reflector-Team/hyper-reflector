import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TournamentRegistration } from '../../types'
import { Input, ListButton, Popover, Text } from '../../ui'
import { fuzzyFilter } from '../../utils/fuzzyMatch'

const MAX_SHOWN = 6

type FindPlayerProps = {
  players: TournamentRegistration[]
  /** Null once the box is emptied. */
  onFind: (uid: string | null) => void
}

export function FindPlayer({ players, onFind }: FindPlayerProps) {
  const { t } = useTranslation()
  const listId = useId()
  const [text, setText] = useState('')
  const [selected, setSelected] = useState(0)
  const [open, setOpen] = useState(false)
  const found = fuzzyFilter(players, text, (p) => p.userName).slice(0, MAX_SHOWN)
  const showList = open && !!text.trim()

  const pick = (player: TournamentRegistration | undefined) => {
    if (!player) return
    setText(player.userName)
    setOpen(false)
    onFind(player.uid)
  }

  return (
    <div
      style={{ position: 'relative', width: 180 }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <Input
        type="search"
        role="combobox"
        aria-label={t('tournamentPage.findPlayer')}
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={showList && found.length ? `${listId}-${selected}` : undefined}
        placeholder={t('tournamentPage.findPlayer')}
        autoComplete="off"
        value={text}
        style={{ height: 26 }}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value)
          setSelected(0)
          setOpen(true)
          if (!e.target.value) onFind(null)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            pick(found[selected])
          } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) {
            e.preventDefault()
            setSelected((selected + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length)
          } else if (e.key === 'Escape' && showList) {
            // Only closes the list, not the full view behind it.
            e.preventDefault()
            setOpen(false)
          }
        }}
      />
      {showList && (
        <Popover id={listId} role="listbox" style={{ top: '100%', left: 0, right: 0, marginTop: 4 }}>
          {found.map((player, i) => (
            <ListButton
              key={player.uid}
              id={`${listId}-${i}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={i === selected}
              selected={i === selected}
              onMouseMove={() => setSelected(i)}
              onClick={() => pick(player)}
            >
              <Text truncate>{player.userName}</Text>
            </ListButton>
          ))}
          {found.length === 0 && (
            <div style={{ padding: 8 }}><Text size="sm" tone="muted">{t('tournamentPage.nobodyFound')}</Text></div>
          )}
        </Popover>
      )}
    </div>
  )
}
