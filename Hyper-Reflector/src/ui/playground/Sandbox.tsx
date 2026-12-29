import {
  Button, ChatMessage, Grid, Input, ListButton, Panel, PanelBody, PanelFooter, PanelHeader, PlayerRow, Score, Text,
  Versus,
} from '..'

export function Sandbox() {
  return (
    <Grid columns="190px 1fr 300px" grow>
      <Panel>
        <PanelHeader>Lobbies</PanelHeader>
        <PanelBody>
          <ListButton selected>Hyper Reflector <Text size="sm" tone="muted">12</Text></ListButton>
          <ListButton>Vampire Savior <Text size="sm" tone="muted">5</Text></ListButton>
        </PanelBody>
        <PanelFooter>
          <Button variant="primary" block>Find match</Button>
        </PanelFooter>
      </Panel>

      <Panel clear>
        <PanelHeader>Hyper Reflector</PanelHeader>
        <PanelBody>
          <ChatMessage name="kazeki" time="8:41">anyone up for some sets?</ChatMessage>
        </PanelBody>
        <PanelFooter>
          <Input aria-label="Message" placeholder="Message" />
          <Button variant="primary">Send</Button>
        </PanelFooter>
      </Panel>

      <Panel>
        <PanelHeader>Players</PanelHeader>
        <PanelBody>
          <Versus left="kazeki" right="Lowtide"><Score left={2} right={1} /></Versus>
          <PlayerRow name="mopar_" country="us">
            <Text size="sm" tone="muted">24 ms</Text>
            <Button size="sm">Challenge</Button>
          </PlayerRow>
        </PanelBody>
      </Panel>
    </Grid>
  )
}
