import { Button, Row } from '../../ui'

export type MockTools = { onSpectate?: () => void; onRecord?: () => void; onRelay?: () => void }

/** Debug buttons for the mock pair. SHOW_MATCH_TOOLS in debug/mockLobby.ts turns them on. */
export function MockMatchTools({ onSpectate, onRecord, onRelay }: MockTools) {
  return (
    <>
      <Row>
        {onSpectate && (
          <Button
            type="button"
            size="sm"
            block
            title="Debug: launches this match for real (two local bot processes) plus a third process watching it via the spectate relay."
            onClick={onSpectate}
          >
            Emulator spectate
          </Button>
        )}
        {onRecord && (
          <Button
            type="button"
            size="sm"
            block
            title="Debug: launches this match for real (two local games) and records it with the replay appliance set up in the Lab."
            onClick={onRecord}
          >
            Record
          </Button>
        )}
      </Row>
      {onRelay && (
        <Button
          type="button"
          size="sm"
          block
          title="Debug: launches this match for real (two local games) with every packet going through Cloudflare, then reports the data used."
          onClick={onRelay}
        >
          Play through Cloudflare
        </Button>
      )}
    </>
  )
}
