import { useState, type ReactNode } from 'react'
import { useTheme } from '@emotion/react'
import { Settings } from 'lucide-react'
import {
  Avatar, Badge, Button, ChatMessage, Checkbox, Divider, Donut, ErrorText, Field, Grid, Heading, IconButton, Input, Legend,
  ListButton, Modal, Panel, PanelBody, PanelHeader, PasswordInput, PlayerRow, Popover, Row, Score, Section, Select, Spinner,
  Stack, StatCard, StatusDot, Switch, Tabs, Text, TextArea, Versus,
} from '..'

const TITLE = { title: 'Lab Monster', bgColor: '#1d3b2a', color: '#a8e6bd', border: '#3f7a58' }

function Example({ name, children }: { name: string; children: ReactNode }) {
  return (
    <Panel>
      <PanelHeader>{name}</PanelHeader>
      <PanelBody>
        <Stack gap="md">{children}</Stack>
      </PanelBody>
    </Panel>
  )
}

export function Gallery() {
  const { colors } = useTheme()
  const [tab, setTab] = useState('bracket')
  const [checked, setChecked] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [sectionOpen, setSectionOpen] = useState(true)
  const [popoverOpen, setPopoverOpen] = useState(false)
  const wins = [
    { name: 'Wins', value: 60, color: colors.accent },
    { name: 'Losses', value: 41, color: colors.muted },
  ]

  return (
    <Stack scroll grow>
      <Grid minWidth="340px">
        <Example name="Button, IconButton">
          <Row wrap>
            <Button variant="primary">primary</Button>
            <Button>secondary</Button>
            <Button variant="ghost">ghost</Button>
            <Button variant="danger">danger</Button>
          </Row>
          <Row wrap>
            <Button size="sm">sm</Button>
            <Button size="md">md</Button>
            <Button size="lg">lg</Button>
            <Button disabled>disabled</Button>
            <IconButton aria-label="Settings"><Settings size={16} /></IconButton>
          </Row>
          <Button variant="primary" block>block</Button>
        </Example>

        <Example name="Field, Input, Select, TextArea, Checkbox">
          <Field label="Name" hint="Shown to other players"><Input placeholder="Type a name" /></Field>
          <Field label="Code" error="That code has expired"><Input aria-invalid defaultValue="A1B2" /></Field>
          <Field label="Game"><Select><option>3rd Strike</option><option>Vampire Savior</option></Select></Field>
          <Field label="Notes"><TextArea /></Field>
          <Checkbox label="Mute sounds" checked={checked} onChange={setChecked} />
        </Example>

        <Example name="Text, Heading, Badge">
          <Heading>Heading</Heading>
          <Row wrap gap="md">
            <Text>text</Text><Text tone="muted">muted</Text><Text tone="accent">accent</Text>
            <Text tone="good">good</Text><Text tone="warn">warn</Text><Text tone="bad">bad</Text>
          </Row>
          <Row wrap gap="md" align="baseline">
            <Text size="xs">xs</Text><Text size="sm">sm</Text><Text size="md">md</Text>
            <Text size="lg">lg</Text><Text size="xl">xl</Text><Text bold>bold</Text>
          </Row>
          <Divider />
          <Row wrap><Badge>muted</Badge><Badge tone="accent">accent</Badge><Badge tone="good">good</Badge></Row>
        </Example>

        <Example name="PlayerRow, Versus, Score">
          <div>
            <PlayerRow name="mopar_" country="us" showAvatar>
              <Text size="sm" tone="muted">24 ms</Text>
              <Button size="sm">Challenge</Button>
            </PlayerRow>
            <PlayerRow name="Quarterlight" country="ca" showAvatar away />
          </div>
          <div>
            <Versus left="kazeki" right="Lowtide"><Score left={2} right={1} /></Versus>
            <Versus left="AVeryLongPlayerName" right="Bo"><Score left={0} right={10} /></Versus>
            <Versus left="OniGrid" right="Saffron"><Text tone="muted">vs</Text></Versus>
          </div>
        </Example>

        <Example name="ChatMessage, Avatar">
          <ChatMessage name="kazeki" title={TITLE} time="8:41">anyone up for some sets?</ChatMessage>
          <ChatMessage name="you" time="8:42" isSelf>sure, first to 3</ChatMessage>
          <Row><Avatar name="Tsubaki" size={24} /><Avatar name="Tsubaki" /><Avatar name="Tsubaki" size={56} /></Row>
        </Example>

        <Example name="Tabs, ListButton, Modal">
          <Tabs
            label="Example tabs"
            size="sm"
            active={tab}
            onChange={setTab}
            items={[{ id: 'bracket', label: 'Bracket' }, { id: 'players', label: 'Players' }, { id: 'rules', label: 'Rules' }]}
          />
          <div>
            <ListButton selected>Selected <Text size="sm" tone="muted">12</Text></ListButton>
            <ListButton>Not selected <Text size="sm" tone="muted">5</Text></ListButton>
          </div>
          <Row><Button onClick={() => setModalOpen(true)}>Open modal</Button></Row>
        </Example>

        <Example name="Section, StatCard, Donut, Legend">
          <Section title="Folds away" open={sectionOpen} onToggle={() => setSectionOpen(!sectionOpen)}>
            <Row gap="lg">
              <Donut data={wins} size={96} />
              <Legend items={wins.map(({ name, color }) => ({ label: name, color }))} />
            </Row>
          </Section>
          <Grid columns="1fr 1fr"><StatCard label="Wins" value={60} /><StatCard label="Win rate" value="59.4%" /></Grid>
        </Example>

        <Example name="Switch, PasswordInput, Popover, Spinner, StatusDot, ErrorText">
          <Row><Switch label="Mute music" checked={checked} onChange={setChecked} /><Text>Mute music</Text></Row>
          <PasswordInput showLabel="show" hideLabel="hide" placeholder="Password" />
          <Row gap="lg">
            <Spinner inline />
            <Row><StatusDot tone="good" /><Text>Connected</Text></Row>
            <Row><StatusDot tone="warn" pulsing /><Text>Connecting</Text></Row>
          </Row>
          <ErrorText>Something went wrong</ErrorText>
          <div style={{ position: 'relative' }}>
            <Button onClick={() => setPopoverOpen(!popoverOpen)}>Open popover</Button>
            {popoverOpen && <Popover style={{ left: 0, bottom: '110%', padding: 12 }}>Anything can go here</Popover>}
          </div>
        </Example>

        <Example name="Theme colors">
          <Grid minWidth="130px">
            {Object.entries(colors).map(([name, value]) => (
              <Row key={name}>
                <span style={{ width: 22, height: 22, background: value, borderRadius: 6, border: '1px solid #777' }} />
                <Text size="sm">{name}</Text>
              </Row>
            ))}
          </Grid>
        </Example>
      </Grid>

      {modalOpen && (
        <Modal
          title="Leave lobby"
          closeLabel="Close"
          onClose={() => setModalOpen(false)}
          footer={<Button variant="primary" block onClick={() => setModalOpen(false)}>Leave</Button>}
        >
          You can join again at any time.
        </Modal>
      )}
    </Stack>
  )
}
