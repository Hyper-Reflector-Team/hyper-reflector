import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { UserPlus } from 'lucide-react'
import { MAX_PLAYER_NAME_LENGTH } from '../../tournaments/localTournaments'
import type { FoundPlayer, NewPlayer, TournamentSource } from '../../tournaments/tournamentSource'
import { Button, Input, ListButton, PlayerRow, Popover, Row, Text } from '../../ui'

const SEARCH_DELAY_MS = 250

type AddPlayerBoxProps = {
  disabled: boolean
  /** Leave out to add players by name only. */
  onSearch?: TournamentSource['searchPlayers']
  /** Players already in the tournament are not suggested. */
  takenUids: string[]
  onAdd: (player: NewPlayer) => Promise<boolean>
}

export function AddPlayerBox({ disabled, onSearch, takenUids, onAdd }: AddPlayerBoxProps) {
  const { t } = useTranslation()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [found, setFound] = useState<{ query: string; players: FoundPlayer[] }>({ query: '', players: [] })
  const [selected, setSelected] = useState(0)
  const [open, setOpen] = useState(false)

  const name = text.trim()
  const isSearching = !!onSearch && found.query !== name

  useEffect(() => {
    if (!onSearch || !name) return
    let current = true
    const timer = setTimeout(async () => {
      const { players = [] } = await onSearch(name)
      if (!current) return
      setFound({ query: name, players })
      setSelected(0)
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name])

  const players = name ? found.players.filter((p) => !takenUids.includes(p.uid)) : []
  const options: { key: string; player: NewPlayer; match?: FoundPlayer }[] = [
    ...players.map((match) => ({ key: match.uid, player: { uid: match.uid }, match })),
    { key: 'guest', player: { name } },
  ]

  const add = async (player: NewPlayer) => {
    if (disabled || !name) return
    if (await onAdd(player)) setText('')
    inputRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setSelected((selected + step + options.length) % options.length)
      setOpen(true)
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const showOptions = !!onSearch && open && !!name

  return (
    <Row
      as="form"
      onSubmit={(e: React.FormEvent) => {
        e.preventDefault()
        // Wait for the search, so Enter never adds a stranger or a duplicate by accident.
        if (!isSearching) void add((options[selected] ?? options[0]).player)
      }}
    >
      <div
        style={{ position: 'relative', flex: 1, minWidth: 0 }}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
      >
        <Input
          ref={inputRef}
          value={text}
          maxLength={MAX_PLAYER_NAME_LENGTH}
          placeholder={onSearch ? t('tournamentPage.searchPlayers') : t('tournamentPage.playerName')}
          aria-label={onSearch ? t('tournamentPage.searchPlayers') : t('tournamentPage.playerName')}
          autoComplete="off"
          role={onSearch && 'combobox'}
          aria-expanded={onSearch && showOptions}
          aria-controls={showOptions ? listId : undefined}
          aria-activedescendant={showOptions ? `${listId}-${selected}` : undefined}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            setText(e.target.value)
            setOpen(true)
          }}
        />
        {showOptions && (
          <Popover id={listId} role="listbox" style={{ top: '100%', left: 0, right: 0, marginTop: 4 }}>
            {options.map(({ key, player, match }, i) => (
              <ListButton
                key={key}
                id={`${listId}-${i}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={i === selected}
                selected={i === selected}
                disabled={disabled || (!match && isSearching)}
                onMouseMove={() => setSelected(i)}
                onClick={() => void add(player)}
              >
                {match ? (
                  <PlayerRow name={match.userName} country={match.countryCode} />
                ) : (
                  <Row>
                    <UserPlus size={14} style={{ flexShrink: 0 }} />
                    <Text truncate tone="muted">{t('tournamentPage.addWithoutAccount', { name })}</Text>
                  </Row>
                )}
              </ListButton>
            ))}
          </Popover>
        )}
      </div>
      <Button type="submit" variant="primary" disabled={disabled || !name || isSearching}>
        {t('tournamentPage.addPlayer')}
      </Button>
    </Row>
  )
}
