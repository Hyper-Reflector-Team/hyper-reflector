import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Send } from 'lucide-react'
import type { V2User } from '../../types'
import { Button, Input, ListButton, Popover, Row, Stack, Text } from '../../ui'

const MAX_LENGTH = 120

type ChatInputProps = { users: V2User[]; currentUserUid?: string; onSend: (text: string) => boolean }

export function ChatInput({ users, currentUserUid, onSend }: ChatInputProps) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [mentionIndex, setMentionIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const suggestions =
    mentionQuery === null
      ? []
      : users
          .filter((u) => u.uid !== currentUserUid && u.userName.toLowerCase().startsWith(mentionQuery.toLowerCase()))
          .slice(0, 6)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    const beforeCursor = value.slice(0, e.target.selectionStart ?? value.length)
    setText(value)
    setMentionQuery(beforeCursor.match(/@(\S*)$/)?.[1] ?? null)
    setMentionIndex(0)
  }

  const selectMention = (userName: string) => {
    const cursor = inputRef.current?.selectionStart ?? text.length
    setText(text.slice(0, cursor).replace(/@\S*$/, () => `@${userName} `) + text.slice(cursor))
    setMentionQuery(null)
    setMentionIndex(0)
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  const send = () => {
    const message = text.trim()
    if (message && onSend(message)) {
      setText('')
      setMentionQuery(null)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (suggestions.length > 0) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const step = e.key === 'ArrowDown' ? 1 : suggestions.length - 1
        setMentionIndex((i) => (i + step) % suggestions.length)
        return
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault()
        selectMention(suggestions[mentionIndex].userName)
        return
      }
      if (e.key === 'Escape') {
        setMentionQuery(null)
        return
      }
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (text.trim()) send()
      else inputRef.current?.blur()
    }
  }

  return (
    <Stack grow gap="xs" style={{ position: 'relative' }}>
      {suggestions.length > 0 && (
        <Popover style={{ left: 0, right: 0, bottom: 'calc(100% + 4px)' }}>
          {suggestions.map((user, i) => (
            <ListButton
              key={user.uid}
              type="button"
              selected={i === mentionIndex}
              onMouseEnter={() => setMentionIndex(i)}
              onMouseDown={(e) => {
                e.preventDefault()
                selectMention(user.userName)
              }}
            >
              <span><Text tone="accent">@</Text>{user.userName}</span>
            </ListButton>
          ))}
        </Popover>
      )}
      <Row>
        <Input
          ref={inputRef}
          value={text}
          maxLength={MAX_LENGTH}
          aria-label={t('chatPanel.typeMessage')}
          placeholder={t('chatPanel.typeMessage')}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={() => setTimeout(() => setMentionQuery(null), 150)}
        />
        <Button type="button" variant="primary" aria-label={t('chatPanel.send')} disabled={!text.trim()} onClick={send}>
          <Send size={15} />
        </Button>
      </Row>
      {text.length > MAX_LENGTH * 0.8 && (
        <Text size="xs" tone={text.length >= MAX_LENGTH ? 'bad' : 'muted'} style={{ textAlign: 'right' }}>
          {t('chatPanel.charsRemaining', { count: MAX_LENGTH - text.length })}
        </Text>
      )}
    </Stack>
  )
}
