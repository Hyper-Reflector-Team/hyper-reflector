import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_PLAYER_NAME_LENGTH } from '../../tournaments/tournamentRules'
import type { FoundPlayer, TournamentSource } from '../../tournaments/tournamentSource'
import { Button, FloatingBox, Input, ListButton, PlayerRow, Row, Text } from '../../ui'

const SEARCH_DELAY_MS = 250

/** Something to do with the typed name itself. */
export type NameOption = {
  key: string
  label: (name: string) => string
  icon?: ReactNode
  /** Like onPick, returns false when it could not be done. */
  onPick: (name: string) => boolean
}

type PlayerSearchBoxProps = {
  /** Leave out to only use the typed name. */
  onSearch?: TournamentSource['searchPlayers']
  /** Players already in the tournament are not suggested. */
  takenUids: string[]
  initialText?: string
  submitLabel: string
  /** Chosen by Enter without waiting for the search. */
  firstOption?: NameOption
  lastOption?: NameOption
  /** Returns false when the player could not be used. */
  onPick?: (player: FoundPlayer) => boolean
  onType?: () => void
  onCancel?: () => void
}

/** Finds a player by name or code, or takes the name as it was typed. */
export function PlayerSearchBox({
  onSearch, takenUids, initialText = '', submitLabel, firstOption, lastOption, onPick, onType, onCancel,
}: PlayerSearchBoxProps) {
  const { t } = useTranslation()
  const listId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(initialText)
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
  const nameItem = (option: NameOption, canPick: boolean) => ({
    key: option.key,
    canPick,
    pick: () => option.onPick(name),
    content: (
      <Row>
        {option.icon}
        <Text truncate tone="muted">{option.label(name)}</Text>
      </Row>
    ),
  })
  // What follows the search results waits for them, so Enter never picks a stranger or a duplicate by accident.
  const items = [
    ...(firstOption ? [nameItem(firstOption, true)] : []),
    ...players.map((player) => ({
      key: player.uid,
      canPick: !isSearching,
      pick: () => onPick?.(player) ?? false,
      content: <PlayerRow name={player.userName} showAvatar avatar={player.userProfilePic} tag={player.tag} country={player.countryCode}>{player.tag && <Text size="sm" tone="muted">#{player.tag}</Text>}</PlayerRow>,
    })),
    ...(lastOption ? [nameItem(lastOption, !isSearching)] : []),
  ]
  const choice = items[Math.min(selected, items.length - 1)]

  const pick = (item: (typeof items)[number] | undefined) => {
    if (!name || !item?.canPick) return
    if (item.pick()) setText('')
    inputRef.current?.focus()
  }

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (items.length === 0) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setSelected((selected + step + items.length) % items.length)
      setOpen(true)
    } else if (e.key === 'Escape' && onCancel) {
      // The open list takes the first Escape for itself.
      e.preventDefault()
      onCancel()
    }
  }

  // Without an option for the name itself, there can be nothing to choose.
  const showOptions = !!onSearch && open && !!name && (items.length > 0 || !isSearching)
  const label = t(!onSearch ? 'tournamentPage.playerName' : firstOption || lastOption ? 'tournamentPage.searchPlayers' : 'tournamentPage.searchPlayersOnly')

  return (
    <Row
      as="form"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        pick(choice)
      }}
    >
      <div
        style={{ flex: 1, minWidth: 0 }}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
      >
        <Input
          ref={inputRef}
          value={text}
          autoFocus={!!initialText}
          maxLength={MAX_PLAYER_NAME_LENGTH}
          placeholder={label}
          aria-label={label}
          autoComplete="off"
          role={onSearch && 'combobox'}
          aria-expanded={onSearch && showOptions}
          aria-controls={showOptions ? listId : undefined}
          aria-activedescendant={showOptions && choice ? `${listId}-${items.indexOf(choice)}` : undefined}
          onFocus={(e) => {
            if (initialText && text === initialText) e.target.select()
            setOpen(true)
          }}
          onKeyDown={handleKeyDown}
          onChange={(e) => {
            setText(e.target.value)
            setSelected(0)
            setOpen(true)
            onType?.()
          }}
        />
        {showOptions && (
          <FloatingBox anchor={inputRef} matchWidth onClose={() => setOpen(false)}>
            <div id={listId} role="listbox">
              {items.map((item, i) => (
                <ListButton
                  key={item.key}
                  id={`${listId}-${i}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={item === choice}
                  selected={item === choice}
                  disabled={!item.canPick}
                  onMouseMove={() => setSelected(i)}
                  onClick={() => pick(item)}
                >
                  {item.content}
                </ListButton>
              ))}
              {items.length === 0 && <Text as="p" size="sm" tone="muted" style={{ padding: 8 }}>{t('tournamentPage.noPlayersFound')}</Text>}
            </div>
          </FloatingBox>
        )}
      </div>
      {onCancel && <Button type="button" onClick={onCancel}>{t('tournamentPage.cancel')}</Button>}
      <Button type="submit" variant="primary" disabled={!name || !choice?.canPick}>{submitLabel}</Button>
    </Row>
  )
}
