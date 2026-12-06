window.__ModuleLoader__.load({
  id: '@local/conversation-transcript',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'conversationTranscript'
    const VIEW_ID = 'transcript'

    const en = {
      'view.transcript': 'Transcript',
      'count.noMessages': 'No messages yet',
      'count.message.one': '1 message',
      'count.messages': '{count} messages',
      'count.tool.one': '1 tool call',
      'count.tools': '{count} tool calls',
      'action.copy': 'Copy',
      'action.copied': 'Copied',
      'action.copyFailed': 'Copy failed',
      'action.tools': 'Tools',
      'action.toolsHint': 'Show or hide tool call rows',
      'action.thinking': 'Thinking',
      'action.thinkingHint': 'Show or hide assistant reasoning',
      'action.loadEarlier': 'Load earlier messages',
      'action.loading': 'Loading…',
      'action.nothingToCopy': 'Nothing to copy',
      'history.loading': 'Loading history…',
      'history.error': 'Could not load history: {message} ({code})',
      'history.start': 'Beginning of conversation',
      'history.retry': 'Retry earlier messages',
      'role.you': 'You',
      'role.steering': 'Steering',
      'role.assistant': 'Assistant',
      'role.error': 'Error',
      'tool.ok': 'ok',
      'tool.failed': 'failed',
      'tool.running': 'running',
      'label.thinking': 'Thinking',
      'label.streaming': 'Streaming…',
      'label.interrupted': 'Interrupted',
      'label.image': '[image]',
      'note.compacted': 'Conversation compacted',
      'note.command': 'Command',
      'note.maxTokens': 'Response stopped at the output limit',
      'empty.title': 'Nothing to transcribe yet',
      'empty.body': 'Send a message to start the conversation.',
      'empty.hidden': 'Everything is hidden by the current toggles.',
      'error.unknown': 'This turn failed.',
      'error.open': 'Could not load this conversation.',
      'tool.inspectHint': 'Open tool details',
    }

    const nl = {
      'view.transcript': 'Transcriptie',
      'count.noMessages': 'Nog geen berichten',
      'count.message.one': '1 bericht',
      'count.messages': '{count} berichten',
      'count.tool.one': '1 toolaanroep',
      'count.tools': '{count} toolaanroepen',
      'action.copy': 'Kopiëren',
      'action.copied': 'Gekopieerd',
      'action.copyFailed': 'Kopiëren mislukt',
      'action.tools': 'Tools',
      'action.toolsHint': 'Toon of verberg toolregels',
      'action.thinking': 'Denkstappen',
      'action.thinkingHint': 'Toon of verberg denkstappen van de assistent',
      'action.loadEarlier': 'Eerdere berichten laden',
      'action.loading': 'Laden…',
      'action.nothingToCopy': 'Niets om te kopiëren',
      'history.loading': 'Geschiedenis laden…',
      'history.error': 'Geschiedenis kon niet worden geladen: {message} ({code})',
      'history.start': 'Begin van het gesprek',
      'history.retry': 'Eerdere berichten opnieuw laden',
      'role.you': 'Jij',
      'role.steering': 'Bijsturing',
      'role.assistant': 'Assistent',
      'role.error': 'Fout',
      'tool.ok': 'ok',
      'tool.failed': 'mislukt',
      'tool.running': 'bezig',
      'label.thinking': 'Denkstappen',
      'label.streaming': 'Streamen…',
      'label.interrupted': 'Onderbroken',
      'label.image': '[afbeelding]',
      'note.compacted': 'Gesprek gecompacteerd',
      'note.command': 'Opdracht',
      'note.maxTokens': 'Antwoord gestopt bij de uitvoerlimiet',
      'empty.title': 'Nog niets om te transcriberen',
      'empty.body': 'Stuur een bericht om het gesprek te beginnen.',
      'empty.hidden': 'Alles is verborgen door de huidige schakelaars.',
      'error.unknown': 'Deze beurt is mislukt.',
      'error.open': 'Dit gesprek kon niet worden geladen.',
      'tool.inspectHint': 'Tooldetails openen',
    }

    const CSS = `
.dsht-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  min-width: 0;
  container-type: inline-size;
  isolation: isolate;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}
.dsht-bar {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  box-sizing: border-box;
  height: 38px;
  padding: 0 28px;
  background: var(--dsw-alias-bg-layer-1);
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dsht-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.dsht-sep { color: var(--dsw-alias-border-l2); }
.dsht-actions { display: flex; align-items: center; gap: 6px; flex: none; }
.dsht-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 24px;
  min-width: 44px;
  padding: 0 9px;
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.dsht-btn:hover:not(:disabled) {
  background: var(--dsw-alias-bg-layer-2);
  border-color: var(--dsw-alias-border-l2);
}
.dsht-btn:focus-visible, .dsht-tool-link:focus-visible { outline-offset: 1px; }
.dsht-btn[aria-pressed='true'] {
  border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-brand-primary);
}
.dsht-btn:disabled { cursor: default; opacity: 0.55; }
.dsht-btn-copy { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dsht-btn-copy:disabled { border-color: var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); }
.dsht-scroll {
  flex: 1;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.dsht-list {
  box-sizing: border-box;
  max-width: calc(var(--dsh-chat-content-width, 748px) + 56px);
  margin: 0 auto;
  padding: 10px 28px calc(var(--dsh-composer-height, 152px) + 28px);
}
.dsht-earlier { display: flex; justify-content: center; padding: 6px 0 14px; }
.dsht-row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr);
  column-gap: 20px;
  padding: 12px 0 16px;
}
.dsht-row + .dsht-row { border-top: 0.5px solid var(--dsw-alias-border-l1); }
.dsht-row[data-role='tool'] {
  border-top: none;
  padding-top: 2px;
  padding-bottom: 8px;
}
.dsht-aside {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  padding-top: 1px;
  text-align: right;
}
.dsht-role { font-size: var(--dsh-content-font-size-secondary, 13px); font-weight: 600; line-height: 1.5; }
.dsht-row[data-role='user'] .dsht-role { color: var(--dsw-alias-brand-primary); }
.dsht-row[data-role='steering'] .dsht-role { color: var(--dsw-alias-state-warn-primary); }
.dsht-row[data-role='error'] .dsht-role { color: var(--dsw-alias-state-error-primary); }
.dsht-time {
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: 1.4;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
}
.dsht-content {
  min-width: 0;
  font-size: var(--dsh-content-font-size, 14px);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
.dsht-text { white-space: pre-wrap; }
.dsht-text + .dsht-text { margin-top: 10px; }
.dsht-reasoning {
  margin-top: 8px;
  padding: 2px 0 2px 10px;
  border-left: 2px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
  white-space: pre-wrap;
}
.dsht-placeholder { margin-top: 8px; color: var(--dsw-alias-label-secondary); }
.dsht-streaming {
  display: inline-block;
  margin-left: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}
.dsht-badge {
  display: inline-block;
  margin-left: 8px;
  padding: 0 6px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 18px;
}
.dsht-tool {
  display: flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: 1.7;
  color: var(--dsw-alias-label-secondary);
}
.dsht-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-state-success-primary);
  transform: translateY(-2px);
}
.dsht-tool[data-error='true'] .dsht-dot { background: var(--dsw-alias-state-error-primary); }
.dsht-tool[data-running='true'] .dsht-dot {
  background: var(--dsw-alias-state-warn-primary);
  animation: dsht-pulse 1.1s ease-in-out infinite;
}
.dsht-tool-name {
  flex: none;
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.dsht-tool-link {
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: var(--dsw-alias-border-l2);
  text-underline-offset: 2px;
}
.dsht-tool-link:hover { text-decoration-color: var(--dsw-alias-brand-primary); }
.dsht-tool-detail {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.dsht-tool-state { flex: none; margin-left: auto; }
.dsht-note {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  padding: 6px 10px;
  border: 0.5px dashed var(--dsw-alias-border-l2);
  border-radius: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}
.dsht-note-detail { color: var(--dsw-alias-label-secondary); }
.dsht-error { color: var(--dsw-alias-state-error-primary); white-space: pre-wrap; }
.dsht-error-code { margin-left: 8px; color: var(--dsw-alias-label-secondary); font-size: 11px; }
.dsht-hint {
  padding: 10px 0 14px;
  color: var(--dsw-alias-label-secondary);
  font-size: var(--dsh-content-font-size-secondary, 13px);
  text-align: center;
}
.dsht-open-error {
  margin: 10px 0 14px;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-state-error-primary);
  border-radius: 6px;
  color: var(--dsw-alias-state-error-primary);
  font-size: var(--dsh-content-font-size-secondary, 13px);
}
.dsht-empty { padding: 56px 0; text-align: center; }
.dsht-empty-title { font-size: var(--dsh-content-font-size, 14px); font-weight: 600; }
.dsht-empty-body {
  margin-top: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: var(--dsh-content-font-size-secondary, 13px);
}
.dsht-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@keyframes dsht-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}
@media (prefers-reduced-motion: reduce) {
  .dsht-tool[data-running='true'] .dsht-dot { animation: none; }
  .dsht-btn { transition: none; }
}
@container (max-width: 720px) {
  .dsht-bar { padding: 0 16px; }
  .dsht-list { padding-left: 16px; padding-right: 16px; }
  .dsht-row { grid-template-columns: 64px minmax(0, 1fr); column-gap: 14px; }
  .dsht-role, .dsht-time { font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 2px); }
}
`

    const EMPTY_CHAT = { legacy: { nodes: [], partial: null, runningCalls: [] } }
    const EMPTY_SESSION = {
      hasMore: false,
      loadingOlder: false,
      historyWasPartial: false,
      historyLoadStatus: 'idle',
      openState: 'open',
      openError: null,
    }

    const toolName = (entry) => {
      if (typeof entry.name === 'string' && entry.name !== '') return entry.name
      if (entry.call !== null && typeof entry.call === 'object'
        && typeof entry.call.name === 'string' && entry.call.name !== '') return entry.call.name
      return 'tool'
    }

    const previewArgs = (raw) => {
      if (typeof raw !== 'string') return ''
      const oneLine = raw.replace(/\s+/g, ' ').trim()
      if (oneLine === '') return ''
      return oneLine.length > 110 ? `${oneLine.slice(0, 109)}…` : oneLine
    }

    const contentText = (content) => {
      if (!Array.isArray(content)) return ''
      const parts = []
      for (const block of content) {
        if (block === null || typeof block !== 'object') continue
        if (block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
        else if (block.type === 'image') parts.push('[image]')
        else if (block.type === 'file') parts.push('[file]')
      }
      return parts.join('\n').trim()
    }

    const assistantSegments = (blocks) => {
      const segments = []
      if (!Array.isArray(blocks)) return segments
      for (const block of blocks) {
        if (block === null || typeof block !== 'object') continue
        if (block.kind === 'text' && typeof block.text === 'string' && block.text.trim() !== '') {
          segments.push({ type: 'text', text: block.text })
        } else if (block.kind === 'reasoning' && typeof block.text === 'string' && block.text.trim() !== '') {
          segments.push({ type: 'reasoning', text: block.text })
        } else if (block.kind === 'image') {
          segments.push({ type: 'image' })
        }
      }
      return segments
    }

    const commandText = (node) => {
      const name = typeof node.name === 'string' ? node.name : ''
      const args = typeof node.args === 'string' ? node.args.trim() : ''
      const head = `/${name}${args === '' ? '' : ` ${args}`}`
      const outcome = node.outcome
      if (outcome === null || typeof outcome !== 'object') return head
      const text = typeof outcome.text === 'string' ? outcome.text.trim() : ''
      return text === '' ? head : `${head} → ${text}`
    }

    const buildRows = (nodes, runningCalls) => {
      const rows = []
      for (const node of Array.isArray(nodes) ? nodes : []) {
        if (node === null || typeof node !== 'object') continue
        const seq = typeof node.seq === 'number' ? node.seq : undefined
        const key = `n${seq === undefined ? rows.length : seq}`
        switch (node.kind) {
          case 'user':
          case 'steering': {
            const text = contentText(node.content)
            if (text === '') continue
            rows.push({
              kind: 'prompt', role: node.kind, key,
              ...(seq === undefined ? {} : { seq }),
              ...(typeof node.time === 'number' ? { time: node.time } : {}),
              text,
            })
            break
          }
          case 'assistant': {
            const segments = assistantSegments(node.blocks)
            if (segments.length === 0) continue
            rows.push({
              kind: 'reply', key,
              ...(seq === undefined ? {} : { seq }),
              ...(typeof node.time === 'number' ? { time: node.time } : {}),
              segments,
              interrupted: node.interrupted === true,
            })
            break
          }
          case 'tool-result':
            rows.push({
              kind: 'tool', key,
              ...(seq === undefined ? {} : { seq }),
              ...(typeof node.time === 'number' ? { time: node.time } : {}),
              ...(typeof node.callId === 'string' ? { callId: node.callId } : {}),
              name: toolName(node),
              detail: previewArgs(node.call === null || typeof node.call !== 'object' ? '' : node.call.argsRaw),
              error: node.isError === true,
              running: false,
            })
            break
          case 'compaction':
            rows.push({
              kind: 'note', key,
              ...(seq === undefined ? {} : { seq }),
              note: 'note.compacted',
            })
            break
          case 'command': {
            const detail = commandText(node)
            rows.push({
              kind: 'note', key,
              ...(seq === undefined ? {} : { seq }),
              note: 'note.command',
              ...(detail === '' ? {} : { detail }),
            })
            break
          }
          case 'turn-error':
            rows.push({
              kind: 'error', key,
              ...(seq === undefined ? {} : { seq }),
              ...(typeof node.time === 'number' ? { time: node.time } : {}),
              text: typeof node.message === 'string' ? node.message : '',
              code: typeof node.code === 'string' ? node.code : '',
            })
            break
          case 'turn-max-tokens':
            rows.push({ kind: 'note', key, ...(seq === undefined ? {} : { seq }), note: 'note.maxTokens' })
            break
          default:
            break
        }
      }
      for (const call of Array.isArray(runningCalls) ? runningCalls : []) {
        if (call === null || typeof call !== 'object') continue
        rows.push({
          kind: 'tool',
          key: `r${typeof call.callId === 'string' ? call.callId : rows.length}`,
          ...(typeof call.time === 'number' ? { time: call.time } : {}),
          ...(typeof call.callId === 'string' ? { callId: call.callId } : {}),
          name: toolName(call),
          detail: previewArgs(call.argsRaw),
          error: false,
          running: true,
        })
      }
      return rows
    }

    const visibleSegments = (row, showThinking) => row.segments.filter(segment =>
      segment.type === 'text' || segment.type === 'image' || (segment.type === 'reasoning' && showThinking))

    const transcriptText = (rows, t, showTools, showThinking) => {
      const lines = []
      for (const row of rows) {
        if (row.kind === 'prompt') {
          const role = row.role === 'steering' ? t('role.steering') : t('role.you')
          lines.push(row.time === undefined ? role : `${role} · ${formatClock(row.time)}`)
          lines.push(row.text)
          lines.push('')
        } else if (row.kind === 'reply') {
          const segments = visibleSegments(row, showThinking)
          if (segments.length === 0) continue
          const role = t('role.assistant')
          lines.push(row.time === undefined ? role : `${role} · ${formatClock(row.time)}`)
          for (const segment of segments) {
            if (segment.type === 'text') lines.push(segment.text)
            else if (segment.type === 'reasoning') lines.push(`${t('label.thinking')}: ${segment.text}`)
            else lines.push(t('label.image'))
          }
          if (row.interrupted === true) lines.push(t('label.interrupted'))
          lines.push('')
        } else if (row.kind === 'tool') {
          if (!showTools) continue
          const status = row.running ? t('tool.running') : row.error ? t('tool.failed') : t('tool.ok')
          lines.push(`[${status}] ${row.name}${row.detail === '' ? '' : ` ${row.detail}`}`)
        } else if (row.kind === 'note') {
          lines.push(`— ${t(row.note)}${row.detail === undefined ? '' : `: ${row.detail}`} —`)
        } else if (row.kind === 'error') {
          const message = row.text === '' ? t('error.unknown') : row.text
          lines.push(`${t('role.error')}: ${message}${row.code === '' ? '' : ` (${row.code})`}`)
        }
      }
      const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
      return text === '' ? '' : `${text}\n`
    }

    const formatClock = (time) => {
      try {
        return new Date(time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
      } catch {
        return ''
      }
    }

    const formatFullTime = (time) => {
      try {
        return new Date(time).toLocaleString()
      } catch {
        return ''
      }
    }

    /** Build the Conversation View registered under `transcript`. */
    const createView = (ctx, t) => function ConversationTranscriptView(props) {
      const {
        useChat, useSession, sessionId, viewRequest, completeViewRequest, loadEarlier, inspectCall,
      } = props
      // Defensive fallbacks keep a slot entry from crashing when a provider is
      // absent; the declared client inject normally guarantees `useChat`.
      const useChatData = typeof useChat === 'function' ? useChat : selector => selector(EMPTY_CHAT)
      const useSessionData = typeof useSession === 'function' ? useSession : selector => selector(EMPTY_SESSION)

      // Subscribe to the three slices separately so unrelated Chat publication
      // (node store identity, navigation) does not re-render the transcript.
      const nodesValue = useChatData(snapshot => snapshot?.legacy?.nodes)
      const partialValue = useChatData(snapshot => snapshot?.legacy?.partial)
      const runningValue = useChatData(snapshot => snapshot?.legacy?.runningCalls)
      const nodes = Array.isArray(nodesValue) ? nodesValue : []
      const partial = partialValue === null || partialValue === undefined ? null : partialValue
      const runningCalls = Array.isArray(runningValue) ? runningValue : []
      const hasMore = useSessionData(snapshot => snapshot?.hasMore)
      const loadingOlder = useSessionData(snapshot => snapshot?.loadingOlder)
      const historyWasPartial = useSessionData(snapshot => snapshot?.historyWasPartial)
      const historyLoadStatus = useSessionData(snapshot => snapshot?.historyLoadStatus)
      const openState = useSessionData(snapshot => snapshot?.openState)
      const openError = useSessionData(snapshot => snapshot?.openError)

      const [showTools, setShowTools] = React.useState(true)
      const [showThinking, setShowThinking] = React.useState(false)
      const [copyState, setCopyState] = React.useState('idle')
      const [loadingEarlier, setLoadingEarlier] = React.useState(false)
      const [localeTick, refreshLocale] = React.useReducer(value => value + 1, 0)

      const scrollRef = React.useRef(null)
      const stickRef = React.useRef(true)
      const lastSessionRef = React.useRef(null)
      const copyTimerRef = React.useRef(null)
      const earlierAnchorRef = React.useRef(null)

      React.useEffect(() => ctx.locale.subscribe(() => { refreshLocale() }), [])
      React.useEffect(() => () => {
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      }, [])

      // Finalized rows stay referentially stable across streaming tokens; the
      // streaming reply is built separately so only its own row re-renders.
      const finalRows = React.useMemo(() => buildRows(nodes, runningCalls), [nodes, runningCalls])
      const partialRow = React.useMemo(() => {
        if (partial === null) return null
        const segments = assistantSegments(partial.blocks)
        return segments.length === 0 ? null : { kind: 'reply', key: 'partial', streaming: true, segments }
      }, [partial])
      const rows = partialRow === null ? finalRows : finalRows.concat(partialRow)

      // Follow live output only while the reader stays near the bottom.
      React.useEffect(() => {
        const switched = lastSessionRef.current !== sessionId
        lastSessionRef.current = sessionId
        if (switched) {
          stickRef.current = true
          earlierAnchorRef.current = null
        }
        if (!stickRef.current) return
        const element = scrollRef.current
        if (element !== null) element.scrollTop = element.scrollHeight
      }, [sessionId, nodes.length, loadingEarlier, partial])

      // Prepending older messages keeps the reader at the same content: offset
      // the scroll position by exactly the height the prepend added.
      React.useLayoutEffect(() => {
        const element = scrollRef.current
        const anchor = earlierAnchorRef.current
        if (element === null || anchor === null) return
        const delta = element.scrollHeight - anchor.height
        if (delta <= 0) return
        earlierAnchorRef.current = null
        element.scrollTop = anchor.top + delta
      }, [finalRows.length])

      React.useEffect(() => {
        if (viewRequest === null || viewRequest === undefined || viewRequest.view !== VIEW_ID) return
        const focus = String(viewRequest.focus)
        const element = scrollRef.current
        let target = null
        if (/^\d+$/.test(focus)) {
          target = element === null ? null : element.querySelector(`[data-seq="${focus}"]`)
        } else if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
          target = element === null ? null : element.querySelector(`[data-call-id="${CSS.escape(focus)}"]`)
        }
        if (target === null) return
        if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'center' })
        if (typeof completeViewRequest === 'function') completeViewRequest()
      }, [viewRequest, completeViewRequest, showTools, finalRows.length])

      const handleScroll = () => {
        const element = scrollRef.current
        if (element === null) return
        stickRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48
      }

      const requestEarlier = React.useCallback(async () => {
        if (loadingEarlier || typeof loadEarlier !== 'function') return
        const element = scrollRef.current
        if (element !== null) {
          earlierAnchorRef.current = { height: element.scrollHeight, top: element.scrollTop }
          stickRef.current = false
        }
        setLoadingEarlier(true)
        try {
          await loadEarlier()
        } catch (error) {
          earlierAnchorRef.current = null
          console.error('conversation-transcript: could not load earlier messages', error)
        } finally {
          setLoadingEarlier(false)
        }
      }, [loadEarlier, loadingEarlier])

      const copyTranscript = React.useCallback(async () => {
        const text = transcriptText(rows, t, showTools, showThinking)
        if (text === '') {
          setCopyState('nothing')
          if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
          copyTimerRef.current = window.setTimeout(() => {
            copyTimerRef.current = null
            setCopyState('idle')
          }, 1600)
          return
        }
        try {
          if (navigator.clipboard === undefined || typeof navigator.clipboard.writeText !== 'function') {
            throw new Error('clipboard unavailable')
          }
          await navigator.clipboard.writeText(text)
          setCopyState('copied')
        } catch (error) {
          console.error('conversation-transcript: clipboard write failed', error)
          setCopyState('failed')
        }
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null
          setCopyState('idle')
        }, 1600)
      }, [rows, t, showTools, showThinking])

      let messageCount = 0
      let toolCount = 0
      for (const row of rows) {
        if (row.kind === 'prompt' || row.kind === 'reply') messageCount += 1
        else if (row.kind === 'tool') toolCount += 1
      }
      const countLabel = messageCount === 0
        ? t('count.noMessages')
        : messageCount === 1 ? t('count.message.one') : t('count.messages', { count: messageCount })
      const toolLabel = toolCount === 0
        ? null
        : toolCount === 1 ? t('count.tool.one') : t('count.tools', { count: toolCount })
      const copyLabel = copyState === 'copied'
        ? t('action.copied')
        : copyState === 'failed' ? t('action.copyFailed')
          : copyState === 'nothing' ? t('action.nothingToCopy') : t('action.copy')

      const aside = (roleLabel, time) => h('div', { className: 'dsht-aside' },
        roleLabel === null ? null : h('span', { className: 'dsht-role' }, roleLabel),
        time === undefined ? null : h('span', { className: 'dsht-time', title: formatFullTime(time) }, formatClock(time)))

      const renderRow = (row) => {
        if (row.kind === 'prompt') {
          const role = row.role === 'steering' ? t('role.steering') : t('role.you')
          return h('div', {
            className: 'dsht-row',
            'data-role': row.role === 'steering' ? 'steering' : 'user',
            'data-seq': row.seq === undefined ? undefined : String(row.seq),
            key: row.key,
          },
          aside(role, row.time),
          h('div', { className: 'dsht-content' }, h('div', { className: 'dsht-text' }, row.text)))
        }
        if (row.kind === 'reply') {
          const segments = visibleSegments(row, showThinking)
          if (segments.length === 0) return null
          return h('div', {
            className: 'dsht-row',
            'data-role': 'assistant',
            'data-seq': row.seq === undefined ? undefined : String(row.seq),
            key: row.key,
          },
          aside(t('role.assistant'), row.time),
          h('div', { className: 'dsht-content' },
            segments.map((segment, index) => {
              if (segment.type === 'text') return h('div', { className: 'dsht-text', key: index }, segment.text)
              if (segment.type === 'reasoning') return h('div', { className: 'dsht-reasoning', key: index }, segment.text)
              return h('div', { className: 'dsht-placeholder', key: index }, t('label.image'))
            }),
            row.streaming === true ? h('span', { className: 'dsht-streaming', key: 'streaming' }, t('label.streaming')) : null,
            row.interrupted === true ? h('span', { className: 'dsht-badge', key: 'interrupted' }, t('label.interrupted')) : null))
        }
        if (row.kind === 'tool') {
          if (!showTools) return null
          const status = row.running ? t('tool.running') : row.error ? t('tool.failed') : t('tool.ok')
          const inspectable = row.callId !== undefined && typeof inspectCall === 'function'
          return h('div', {
            className: 'dsht-row',
            'data-role': 'tool',
            'data-seq': row.seq === undefined ? undefined : String(row.seq),
            'data-call-id': row.callId === undefined ? undefined : row.callId,
            key: row.key,
          },
          aside(null, row.time),
          h('div', { className: 'dsht-content' },
            h('div', {
              className: 'dsht-tool',
              'data-error': row.error ? 'true' : 'false',
              'data-running': row.running ? 'true' : 'false',
            },
            h('span', { className: 'dsht-dot', 'aria-hidden': 'true' }),
            h('span', { className: 'dsht-tool-name' }, inspectable
              ? h('button', {
                type: 'button', className: 'dsht-tool-link', title: t('tool.inspectHint'),
                onClick: () => { inspectCall(row.callId) },
              }, row.name)
              : row.name),
            row.detail === '' ? null : h('span', { className: 'dsht-tool-detail', title: row.detail }, row.detail),
            h('span', { className: 'dsht-tool-state' }, status))))
        }
        if (row.kind === 'note') {
          return h('div', {
            className: 'dsht-row',
            'data-role': 'note',
            'data-seq': row.seq === undefined ? undefined : String(row.seq),
            key: row.key,
          },
          aside(null, undefined),
          h('div', { className: 'dsht-content' },
            h('div', { className: 'dsht-note' },
              h('span', null, t(row.note)),
              row.detail === undefined ? null : h('span', { className: 'dsht-note-detail' }, row.detail))))
        }
        if (row.kind === 'error') {
          return h('div', {
            className: 'dsht-row',
            'data-role': 'error',
            'data-seq': row.seq === undefined ? undefined : String(row.seq),
            key: row.key,
          },
          aside(t('role.error'), row.time),
          h('div', { className: 'dsht-content' },
            h('div', { className: 'dsht-error' },
              row.text === '' ? t('error.unknown') : row.text,
              row.code === '' ? null : h('span', { className: 'dsht-error-code' }, row.code))))
        }
        return null
      }

      // Finalized rows are memoized as elements so a streaming token only
      // re-renders the partial reply, not hundreds of settled rows.
      const renderedFinal = React.useMemo(
        () => finalRows.map(renderRow).filter(Boolean),
        [finalRows, showTools, showThinking, localeTick, inspectCall],
      )
      const renderedPartial = partialRow === null ? null : renderRow(partialRow)
      const renderedRows = renderedPartial === null ? renderedFinal : renderedFinal.concat(renderedPartial)

      const loadingOpen = openState === 'loading' || openState === 'cold'
      const openFailed = openState === 'error'
      const openErrorText = openFailed
        ? t('history.error', {
          message: openError !== null && openError !== undefined
            && typeof openError.message === 'string' && openError.message !== ''
            ? openError.message : t('error.open'),
          code: openError !== null && openError !== undefined
            && typeof openError.code === 'string' && openError.code !== ''
            ? openError.code : 'unknown',
        })
        : null
      const hiddenByToggles = renderedRows.length === 0 && rows.length > 0 && !loadingOpen && !openFailed
      const earlierState = !hasMore
        ? 'start'
        : (loadingEarlier || loadingOlder
          || historyLoadStatus === 'loading' || historyLoadStatus === 'pendingConsumption')
          ? 'loading'
          : historyLoadStatus === 'error' ? 'error' : 'more'
      const earlierLabel = earlierState === 'start'
        ? t('history.start')
        : earlierState === 'loading' ? t('action.loading')
          : earlierState === 'error' ? t('history.retry') : t('action.loadEarlier')
      const emptyState = hiddenByToggles
        ? h('div', { className: 'dsht-empty', key: 'empty' },
          h('div', { className: 'dsht-empty-body' }, t('empty.hidden')))
        : h('div', { className: 'dsht-empty', key: 'empty' },
          h('div', { className: 'dsht-empty-title' }, t('empty.title')),
          h('div', { className: 'dsht-empty-body' }, t('empty.body')))

      const showEarlier = (hasMore || historyWasPartial) && !openFailed

      return h('div', { className: 'dsht-root', 'data-conversation-composer-overlay': '' },
        h('style', { key: 'dsht-style' }, CSS),
        h('header', { className: 'dsht-bar' },
          h('div', { className: 'dsht-meta' },
            h('span', null, countLabel),
            toolLabel === null ? null : h('span', { className: 'dsht-sep', 'aria-hidden': 'true' }, '·'),
            toolLabel === null ? null : h('span', null, toolLabel),
            h('span', { className: 'dsht-sr', role: 'status', 'aria-live': 'polite' },
              copyState === 'copied' ? t('action.copied')
                : copyState === 'failed' ? t('action.copyFailed')
                  : copyState === 'nothing' ? t('action.nothingToCopy') : '')),
          h('div', { className: 'dsht-actions' },
            h('button', {
              type: 'button', className: 'dsht-btn',
              'aria-pressed': showTools ? 'true' : 'false',
              title: t('action.toolsHint'),
              onClick: () => { setShowTools(value => !value) },
            }, t('action.tools')),
            h('button', {
              type: 'button', className: 'dsht-btn',
              'aria-pressed': showThinking ? 'true' : 'false',
              title: t('action.thinkingHint'),
              onClick: () => { setShowThinking(value => !value) },
            }, t('action.thinking')),
            h('button', {
              type: 'button', className: 'dsht-btn dsht-btn-copy',
              onClick: () => { void copyTranscript() },
              disabled: rows.length === 0,
            }, copyLabel))),
        h('div', { className: 'dsht-scroll', ref: scrollRef, onScroll: handleScroll },
          h('div', { className: 'dsht-list' },
            loadingOpen ? h('div', { className: 'dsht-hint', key: 'loading', role: 'status' }, t('history.loading')) : null,
            openFailed ? h('div', { className: 'dsht-open-error', role: 'alert', key: 'open-error' }, openErrorText) : null,
            showEarlier ? h('div', { className: 'dsht-earlier', key: 'earlier' },
              h('button', {
                type: 'button', className: 'dsht-btn',
                onClick: () => { void requestEarlier() },
                disabled: earlierState === 'start' || earlierState === 'loading',
              }, earlierLabel)) : null,
            renderedRows.length > 0 ? renderedRows : null,
            renderedRows.length === 0 && !loadingOpen && !openFailed ? emptyState : null)))
    }

    return {
      inject: ['slots', 'locale', 'sessions'],
      apply(ctx) {
        for (const [locale, dictionary] of Object.entries({ en, nl })) {
          ctx.effect(() => ctx.locale.register(NS, locale, dictionary), `conversation-transcript: ${locale} locale`)
        }
        const t = ctx.locale.bind(NS)
        const TranscriptView = createView(ctx, t)
        ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view',
          id: VIEW_ID,
          order: 20,
          label: () => t('view.transcript'),
          inject: (sessionId) => ({
            loadEarlier: async () => {
              const binding = ctx.sessions.binding(sessionId)
              if (binding === undefined) return false
              await binding.session.loadOlder()
              return true
            },
          }),
        }, TranscriptView))
      },
    }
  },
})
