import { createContext, useContext, useEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type ReactNode, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { useTheme } from '@emotion/react'
import styled from '@emotion/styled'
import {
  Background, BaseEdge, Handle, MiniMap, Position, ReactFlow, ReactFlowProvider, useReactFlow, useViewport,
  type Edge, type EdgeProps, type Node, type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/base.css'
import { Crosshair, Maximize2, Minimize2, Minus, Plus, Scan } from 'lucide-react'
import { CARD, ROUND_GAP, layoutBracket } from '../../tournaments/bracketLayout'
import type { TournamentMatch } from '../../types'
import { Button, Heading, IconButton, Panel, PanelHeader, Row, Stack, Text } from '../../ui'
import { FindPlayer } from './FindPlayer'
import { findCurrentMatch } from '../../tournaments/pools'
import { MatchCell, type BracketInfo } from './MatchCell'
import { PlacementsButton } from './PlacementsButton'
import { PopOutButton } from './PopOutButton'

const MIN_ZOOM = 0.15
const MAX_ZOOM = 1.5
const MARGIN = 16
const MATCHES_FOR_MINIMAP = 16

type MatchNode = Node<{ match: TournamentMatch }, 'match'>
type LabelNode = Node<{ textKey: string; round?: number }, 'label'>

const InfoContext = createContext<BracketInfo | null>(null)

const handleStyle = { width: 1, height: 1, minWidth: 0, minHeight: 0, border: 0, opacity: 0 }

function MatchNodeView({ data }: NodeProps<MatchNode>) {
  return (
    <>
      <MatchCell {...useContext(InfoContext)!} match={data.match} />
      <Handle type="target" position={Position.Left} isConnectable={false} style={handleStyle} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={handleStyle} />
    </>
  )
}

function LabelNodeView({ data }: NodeProps<LabelNode>) {
  const { t } = useTranslation()
  const text = t(data.textKey, { number: data.round })
  return data.round === undefined
    ? <Heading as="h3" style={{ whiteSpace: 'nowrap' }}>{text}</Heading>
    : <Text size="sm" tone="muted" style={{ whiteSpace: 'nowrap' }}>{text}</Text>
}

/** Turns right before the next round, so a line never crosses a match. */
function BracketEdge({ sourceX, sourceY, targetX, targetY, style }: EdgeProps) {
  // Whole pixels, so that two lines meeting at a match lie exactly on top of each other.
  const [y1, y2] = [Math.round(sourceY), Math.round(targetY)]
  // Starts and ends just inside the border of the match, so there is no gap.
  const [x1, x2] = [Math.floor(sourceX), Math.ceil(targetX)]
  const turn = x2 - ROUND_GAP / 2
  const corner = Math.min(6, Math.abs(y2 - y1) / 2)
  const down = y2 > y1 ? corner : -corner
  const path = y1 === y2
    ? `M${x1},${y1} H${x2}`
    : `M${x1},${y1} H${turn - corner} Q${turn},${y1} ${turn},${y1 + down} V${y2 - down} Q${turn},${y2} ${turn + corner},${y2} H${x2}`
  return <BaseEdge path={path} style={style} interactionWidth={0} />
}

const nodeTypes = { match: MatchNodeView, label: LabelNodeView }
const edgeTypes = { bracket: BracketEdge }

const Frame = styled(Panel)`
  &[data-full] {
    position: fixed;
    inset: 0;
    z-index: 50;
    border: 0;
    border-radius: 0;
  }
  &[data-fill] { flex: 1; border: 0; border-radius: 0; }
  &[data-full] .bracket-window, &[data-fill] .bracket-window { flex: 1; height: auto !important; }

  .react-flow {
    --xy-background-color: ${({ theme }) => theme.colors.panel};
    --xy-minimap-background-color: ${({ theme }) => theme.colors.background};
    --xy-minimap-mask-background-color: ${({ theme }) => `color-mix(in srgb, ${theme.colors.raised} 70%, transparent)`};
    --xy-attribution-background-color: ${({ theme }) => theme.colors.panel};
  }
  .react-flow__attribution a { color: ${({ theme }) => theme.colors.muted}; }
  .react-flow__minimap { overflow: hidden; border-radius: ${({ theme }) => theme.radius.md}; }
  @media (max-width: 900px) {
    &:not([data-full]) .react-flow__minimap { display: none; }
  }
`

const EDGE_PAN_ZONE = 48
const EDGE_PAN_SPEED = 6

/** Moves the bracket while a player is held near an edge that hides more of it. */
function useEdgePan(active: boolean, windowRef: RefObject<HTMLDivElement | null>, width: number, height: number) {
  const { getViewport, setViewport } = useReactFlow()
  useEffect(() => {
    if (!active) return
    let pointer: { x: number; y: number } | null = null
    let frame = 0
    const onMove = (e: PointerEvent) => { pointer = { x: e.clientX, y: e.clientY } }
    const push = (at: number, start: number, end: number, contentStart: number, contentEnd: number) => {
      if (at < start + EDGE_PAN_ZONE && contentStart < start) return EDGE_PAN_SPEED * (1 - (at - start) / EDGE_PAN_ZONE)
      if (at > end - EDGE_PAN_ZONE && contentEnd > end) return -EDGE_PAN_SPEED * (1 - (end - at) / EDGE_PAN_ZONE)
      return 0
    }
    const step = () => {
      const box = windowRef.current?.getBoundingClientRect()
      if (pointer && box && pointer.x >= box.left && pointer.x <= box.right && pointer.y >= box.top && pointer.y <= box.bottom) {
        const bottom = Math.min(box.bottom, window.innerHeight)
        const { x, y, zoom } = getViewport()
        const [left, top] = [box.left + x, box.top + y]
        const dx = push(pointer.x, box.left, box.right, left, left + width * zoom)
        const dy = push(pointer.y, box.top, bottom, top, top + height * zoom)
        if (dx || dy) void setViewport({ x: x + dx, y: y + dy, zoom })
      }
      frame = requestAnimationFrame(step)
    }
    window.addEventListener('pointermove', onMove)
    frame = requestAnimationFrame(step)
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
    }
  }, [active, windowRef, width, height, getViewport, setViewport])
}

type ToolbarProps = {
  isFull: boolean
  onCenter: () => void
  onToggleFull?: () => void
  onPopOut?: () => void
}

function Toolbar({ isFull, onCenter, onToggleFull, onPopOut }: ToolbarProps) {
  const { t } = useTranslation()
  const { zoom } = useViewport()
  const { zoomIn, zoomOut, zoomTo, fitView } = useReactFlow()
  const tool = (key: string, icon: ReactNode, onClick: () => void, disabled = false) => (
    <IconButton type="button" size="sm" variant="ghost" title={t(key)} aria-label={t(key)} disabled={disabled} onClick={onClick}>
      {icon}
    </IconButton>
  )
  return (
    <Row gap="xs">
      {tool('tournamentPage.zoomOut', <Minus size={14} />, () => void zoomOut({ duration: 150 }), zoom <= MIN_ZOOM)}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        title={t('tournamentPage.actualSize')}
        style={{ width: 52 }}
        onClick={() => void zoomTo(1, { duration: 150 })}
      >
        {Math.round(zoom * 100)}%
      </Button>
      {tool('tournamentPage.zoomIn', <Plus size={14} />, () => void zoomIn({ duration: 150 }), zoom >= MAX_ZOOM)}
      {tool('tournamentPage.centerBracket', <Crosshair size={14} />, onCenter)}
      {tool('tournamentPage.fitToScreen', <Scan size={14} />, () =>
        void fitView({ padding: `${MARGIN}px`, maxZoom: 1, duration: 250 }))}
      {onPopOut && <PopOutButton onClick={onPopOut} />}
      {onToggleFull && (isFull
        ? tool('tournamentPage.closeFullView', <Minimize2 size={14} />, onToggleFull)
        : tool('tournamentPage.openFullView', <Maximize2 size={14} />, onToggleFull))}
    </Row>
  )
}

/** A new object each time, so that asking for the same match again also works. */
export type BracketTarget = { matchId: string; uid?: string }

type BracketCanvasProps = {
  title: string
  info: BracketInfo
  /** The part of the bracket to show. */
  shown: TournamentMatch[]
  /** Takes all the space there is. */
  fill?: boolean
  onPopOut?: () => void
  /** A match to move into view, once it is among those shown. */
  target: BracketTarget | null
  /** Shows a match, which can be in another part of the bracket. */
  onShowMatch: (target: BracketTarget) => void
  /** Between the title and the bracket. */
  header: ReactNode
  /** Like the header, but only in full view, where the rest of the page is hidden. */
  fullHeader?: ReactNode
}

function CanvasContent({ title, info, shown, fill, onPopOut, target, onShowMatch, header, fullHeader }: BracketCanvasProps) {
  const theme = useTheme()
  const [isFull, setFull] = useState(false)
  const windowRef = useRef<HTMLDivElement>(null)
  const pathStyle = useRef<HTMLStyleElement>(null)
  const foundUid = useRef<string | undefined>(undefined)
  const shownTarget = useRef<BracketTarget | null>(null)
  const shownPart = useRef<number | string | undefined>(undefined)
  const { setCenter, setViewport, getZoom } = useReactFlow()
  const layout = useMemo(() => layoutBracket(shown), [shown])
  useEdgePan(info.draggedUid !== null, windowRef, layout.width, layout.height)

  const nodes = useMemo<(MatchNode | LabelNode)[]>(() => [
    ...layout.labels.map(({ id, x, y, textKey, round }): LabelNode => (
      { id: `label-${id}`, type: 'label', position: { x, y }, data: { textKey, round } }
    )),
    ...layout.matches.map(({ match, x, y }): MatchNode => (
      { id: match.id, type: 'match', position: { x, y }, width: CARD.width, height: CARD.height, data: { match } }
    )),
  ], [layout])
  const edges = useMemo<Edge[]>(() => layout.links.map(({ from, to }) => ({
    id: `${from.id}-${to}`,
    source: from.id,
    target: to,
    type: 'bracket',
    className: from.winnerUid ? `won-${from.winnerUid}` : undefined,
    style: { stroke: theme.colors.raisedHover, strokeWidth: 2 },
  })), [layout, theme])

  useEffect(() => {
    if (!isFull) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) setFull(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isFull])

  const showMatch = (matchId: string) => {
    const place = layout.matches.find((p) => p.match.id === matchId)
    if (!place) return
    windowRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    void setCenter(place.x + CARD.width / 2, place.y + CARD.height / 2, { zoom: Math.max(getZoom(), 0.9), duration: 400 })
  }

  const centerBracket = () =>
    void setCenter(layout.width / 2, layout.height / 2, { zoom: getZoom(), duration: 250 })

  /** Keeps up with someone moving through the matches with the Tab key. */
  const followFocus = (e: FocusEvent<HTMLDivElement>) => {
    const card = e.target.closest<HTMLElement>('[data-match]')
    if (!card || !e.target.matches(':focus-visible')) return
    const [box, view] = [card.getBoundingClientRect(), windowRef.current!.getBoundingClientRect()]
    const isVisible = box.left >= view.left && box.right <= view.right && box.top >= view.top && box.bottom <= view.bottom
    if (!isVisible) showMatch(card.dataset.match!)
  }

  // Written straight to the page, because drawing a large bracket again on every mouse move would be slow.
  const showPath = (uid = foundUid.current) => {
    const id = uid && CSS.escape(uid)
    const css = id
      ? `[data-player="${id}"] { background: ${theme.colors.raised}; }
         .react-flow__edge.won-${id} path { stroke: ${theme.colors.accent} !important; }
         svg:has(> .react-flow__edge.won-${id}) { z-index: 1 !important; }`
      : ''
    if (pathStyle.current!.textContent !== css) pathStyle.current!.textContent = css
  }

  const part = shown[0]?.pool ?? 'rest'
  useEffect(() => {
    const isNewPart = shownPart.current !== undefined && shownPart.current !== part
    shownPart.current = part
    if (target && target !== shownTarget.current && layout.matches.some((p) => p.match.id === target.matchId)) {
      shownTarget.current = target
      foundUid.current = target.uid
      showPath()
      // The canvas has no size yet in the moment it appears.
      const frame = requestAnimationFrame(() => showMatch(target.matchId))
      return () => cancelAnimationFrame(frame)
    }
    if (isNewPart) void setViewport({ x: MARGIN, y: MARGIN, zoom: 1 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, layout, part])

  const showHoveredPath = (e: MouseEvent) =>
    showPath((e.target as Element).closest<HTMLElement>('[data-player]')?.dataset.player)

  const findPlayer = (uid: string | null) => {
    foundUid.current = uid ?? undefined
    showPath()
    const match = findCurrentMatch(info.matches, uid)
    if (match) onShowMatch({ matchId: match.id, uid: uid! })
  }

  return (
    <Frame data-full={isFull ? '' : undefined} data-fill={fill ? '' : undefined}>
      <PanelHeader>
        {title}
        <Row wrap justify="end">
          <FindPlayer players={info.registrations} onFind={findPlayer} />
          {/* Once it is over, the button is beside the champion instead, which full view hides. */}
          {info.tournament.format !== 'round-robin' && (isFull || info.tournament.status !== 'completed') && (
            <PlacementsButton size="sm" matches={info.matches} />
          )}
          <Toolbar
            isFull={isFull}
            onCenter={centerBracket}
            onToggleFull={fill ? undefined : () => setFull(!isFull)}
            onPopOut={onPopOut}
          />
        </Row>
      </PanelHeader>
      <Stack gap="sm" style={{ flexShrink: 0, padding: '4px 16px 12px' }}>
        {(isFull || fill) && fullHeader}
        {header}
      </Stack>
      <style ref={pathStyle} />
      <div
        ref={windowRef}
        className="bracket-window"
        style={{ height: `min(${layout.height + MARGIN * 2}px, max(320px, 100vh - 360px))` }}
        onFocus={followFocus}
        onMouseOver={showHoveredPath}
        onMouseLeave={() => showPath()}
      >
        <InfoContext.Provider value={info}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            defaultViewport={{ x: MARGIN, y: MARGIN, zoom: 1 }}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            panOnScroll
            panOnDrag={[0, 1]}
            zoomOnDoubleClick={false}
            nodesDraggable={false}
            nodesConnectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            elementsSelectable={false}
            deleteKeyCode={null}
            selectionKeyCode={null}
            multiSelectionKeyCode={null}
            panActivationKeyCode={null}
            attributionPosition="bottom-left"
          >
            <Background color={`color-mix(in srgb, ${theme.colors.muted} 40%, transparent)`} gap={20} size={2} />
            {layout.matches.length >= MATCHES_FOR_MINIMAP && (
              <MiniMap
                pannable
                zoomable
                style={{ width: 160, height: 100 }}
                nodeColor={(node) => {
                  const match = (node as MatchNode | LabelNode).type === 'match' ? (node as MatchNode).data.match : null
                  if (!match) return 'transparent'
                  return match.status === 'ready' ? theme.colors.good : theme.colors.muted
                }}
              />
            )}
          </ReactFlow>
        </InfoContext.Provider>
      </div>
    </Frame>
  )
}

/** The whole bracket on a canvas that can be moved and zoomed. */
export function BracketCanvas(props: BracketCanvasProps) {
  return (
    <ReactFlowProvider>
      <CanvasContent {...props} />
    </ReactFlowProvider>
  )
}
