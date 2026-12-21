import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Enrichment, EnrichmentState } from '../types'

const COMMAND = 'guardian-enrichment'
const TITLE = 'Apiiro Guardian'
const HISTORY_LIMIT = 20
const POLL_MS = 1500
const HEARTBEAT_MS = 5 * 60 * 1000
const MARKER_RETRY_MS = 30 * 1000
const COMPACT_COLUMNS = 50
const FULL_ROWS = 2
const MAX_LOG_BYTES = 4 * 1024 * 1024
const TOPIC_LINE = /^([A-Z][A-Za-z /()-]{2,40}):\s+\S/
const GROUP_LINE = /^([A-Z][A-Za-z /()-]{2,40}):\s*$/
const NESTED_TOPIC_LINE = /^\s+([A-Z][A-Za-z /()-]{2,40}):\s+\S/
const REQUIREMENT_TOPICS = new Set([
  'Authentication',
  'Authorization',
  'Input Validation',
  'Sensitive Data Handling',
  'Data Storage',
  'Message Queue Security',
  'Web Page Security',
  'Error Handling and Logging',
  'Information Disclosure',
  'Rate Limiting',
  'Third-Party Integration',
  'Prompt Injection and Output Safety',
  'Supply Chain',
  'Dependencies',
  'Session and Cache Scoping',
  'Cryptography and Token Generation',
  'Open Redirect and Client-Side Navigation',
  'Credit Card Information',
  'API Keys',
  'Secrets',
  'Encryption',
  'PII Protection',
  'Output Encoding',
  'CSRF Protection',
  'Secure Cookies',
  'Content Security Policy (CSP)',
  'Security Headers',
])

const store = atom(
  { plugin: 'guardian-enrichment', key: 'state' } as const,
  { sessionId: null, events: [], total: 0, activeId: null, isExpanded: false, seenThrough: null },
  { shape: 'state-7' },
)

// The apiiro CLI resolves its folder with os.homedir(): USERPROFILE on Windows, HOME elsewhere.
async function apiiroDir($: EngineInterface): Promise<string | undefined> {
  const home = (await $.env.get('OS')) === 'Windows_NT'
    ? (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME'))
    : (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
  return home === undefined ? undefined : `${home.replace(/[\\/]$/, '')}/.apiiro`
}

function parseLog(text: string): Enrichment[] {
  const entries: Enrichment[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    try {
      const row = JSON.parse(line)
      if (typeof row.enrichment === 'string' && row.enrichment.trim()) {
        const ts = String(row.ts ?? '')
        entries.push({
          id: `${ts}:${entries.length}`,
          ts,
          prompt: String(row.prompt ?? ''),
          enrichment: row.enrichment.trim(),
        })
      }
    } catch {}
  }
  return entries
}

type Reader = {
  sessionId: string
  lastRead?: string
  lastReadTs?: number
  lastError?: string
  markedAt?: number
  markedError?: string
  markedSurface?: string
  retryAt?: number
  details?: { key: string; id: string; entries: Promise<Enrichment[]> }
}

let reader: Reader | undefined

async function now($: EngineInterface): Promise<number> {
  try {
    return await $.clock.now()
  } catch {
    return Date.now()
  }
}

async function readEntries($: EngineInterface, dir: string, current: Reader, id?: string): Promise<Enrichment[] | 'missing' | 'too-big' | undefined> {
  const path = `${dir}/prevent-log/${current.sessionId}.jsonl`
  const stat = await $.fs.stat(path).catch(async error => {
    if (error instanceof Error && /(?:^|failed: )(?:ENOENT|ENOTDIR)$/.test(error.message)) return undefined
    if (error instanceof Error && /(?:^|failed: )(?:EACCES|EPERM)$/.test(error.message)) throw error
    try {
      if (await $.fs.exists(path) === false) return undefined
    } catch {}
    throw error
  })
  if (stat === undefined || stat.size > MAX_LOG_BYTES) {
    current.details = undefined
    return stat === undefined ? 'missing' : 'too-big'
  }
  const key = `${stat.size}:${stat.mtimeMs}`
  if (current.details?.key !== key) current.details = undefined
  if (id === undefined && key === current.lastRead) return undefined
  if (current.details && id === current.details.id) return current.details.entries

  const entries = $.fs.read(path).then(async text => {
    current.lastReadTs = await now($)
    return parseLog(text)
  })
  if (id === undefined) {
    const rows = await entries
    current.lastRead = key
    return rows
  }

  const selected = entries.then(rows => rows.filter(row => row.id === id))
  current.details = { key, id, entries: selected }
  try {
    return await selected
  } catch (error) {
    if (current.details?.entries === selected) current.details = undefined
    throw error
  }
}

function requirementTopics(enrichment: string): string[] {
  const topics: string[] = []
  let isInGroup = false
  for (const line of enrichment.split('\n')) {
    if (/^IMPLEMENTATION GUIDELINES/.test(line)) break
    const heading = TOPIC_LINE.exec(line)?.[1]
    const topic = heading ?? (isInGroup ? NESTED_TOPIC_LINE.exec(line)?.[1] : undefined)
    if (topic) topics.push(REQUIREMENT_TOPICS.has(topic) ? topic : 'Other security requirement')
    if (heading) {
      isInGroup = false
    } else {
      const group = GROUP_LINE.exec(line)?.[1]
      if (group) isInGroup = group !== 'Security Requirements'
    }
  }
  return topics
}

function requirementLines(enrichment: string): string[] {
  const lines: string[] = []
  for (const line of enrichment.split('\n')) {
    if (/^IMPLEMENTATION GUIDELINES/.test(line)) break
    if (line.trim()) lines.push(line)
  }
  return lines
}

function statusText(state: EnrichmentState): string | undefined {
  const count = state.total
  return count === 0
    ? undefined
    : `〈〉 ${TITLE}: ${count} prompt${count === 1 ? '' : 's'} enriched`
}

async function dismiss($: EngineInterface): Promise<void> {
  await update($, store, state => ({ ...state, activeId: null, isExpanded: false }))
}

async function toggleDetails($: EngineInterface): Promise<void> {
  await update($, store, state => ({ ...state, isExpanded: !state.isExpanded }))
}

// Resets the store and status on a session change or when its log is deleted.
async function startSession($: EngineInterface, sessionId: string, isLogGone = false): Promise<EnrichmentState> {
  const state = await read($, store)
  if (state.sessionId === sessionId && !isLogGone) return state
  $.ui.status(undefined)
  return update($, store, () => ({
    sessionId,
    events: [],
    total: 0,
    activeId: null,
    isExpanded: false,
    seenThrough: null,
  }))
}

let isToastOn = false
let isStatusOn = true
let surface: string | undefined
let scanning: { done: Promise<void>; isQuiet: boolean } | undefined
let poll: { cancel: () => void } | undefined
type ScanMode = 'announce' | 'start'

async function scanOnce($: EngineInterface, mode: ScanMode): Promise<void> {
  // /clear can switch the session without a session.start: the poll then starts the new session's
  // count, before the new session has a log, so the band and status do not show the previous session.
  const sessionId = await $.session.id()
  const current = reader?.sessionId === sessionId ? reader : (reader = { sessionId })
  let dir: string | undefined
  try {
    const state = await startSession($, sessionId)
    const isQuiet = mode === 'start' && state.seenThrough === null
    if (mode === 'start') $.ui.status(isStatusOn ? statusText(state) : undefined)
    dir = await apiiroDir($)
    if (dir === undefined) return
    const entries = await readEntries($, dir, current)
    if (entries === undefined) return
    if (entries === 'missing') {
      if (state.total > 0 || current.lastRead !== undefined) await startSession($, sessionId, true)
      current.lastRead = undefined
      return
    }
    if (entries === 'too-big') {
      current.lastRead = 'too-big'
      current.lastError = 'TooBig'
      $.ui.status(isStatusOn ? `〈〉 ${TITLE}: this session's log is over 4 MiB; the band stopped updating` : undefined)
      return
    }

    const events = entries.slice(-HISTORY_LIMIT).map(({ id, ts, enrichment }) => ({ id, ts, topics: requirementTopics(enrichment) }))
    const latest = events.at(-1)
    const shouldAnnounce = !isQuiet && latest !== undefined && (
      entries.length > state.total || state.seenThrough === null || latest.ts > state.seenThrough
    )
    let isVerbose = false
    if (shouldAnnounce) {
      try {
        isVerbose = (await $.config.list()).some(row => row.key === 'verbose' && row.provider.tier === 'core' && row.value === true)
      } catch {}
    }

    const next = await update($, store, state => ({
      ...state,
      events,
      total: entries.length,
      seenThrough: latest?.ts ?? null,
      activeId: shouldAnnounce ? latest.id : events.some(event => event.id === state.activeId) ? state.activeId : null,
      isExpanded: shouldAnnounce ? isVerbose : state.isExpanded,
    }))
    $.ui.status(isStatusOn ? statusText(next) : undefined)
    if (shouldAnnounce && isToastOn) {
      const topics = latest.topics
      $.ui.toast(`${TITLE} added security requirements${topics.length > 0 ? `: ${topics.join(', ')}` : ''}`)
    }
  } catch (error) {
    current.lastError = error instanceof Error ? error.name : 'Error'
  } finally {
    if (dir !== undefined && surface !== undefined && /^[\w.-]+$/.test(sessionId)) {
      let activeSurface = surface
      try {
        const attached = await $.session.surfaces()
        activeSurface = attached[0] ?? 'headless'
      } catch {}
      const ts = await now($)
      const { lastError, lastReadTs } = current
      current.lastError = undefined
      const markerChanged = lastError !== current.markedError || activeSurface !== current.markedSurface
      const shouldWrite = current.retryAt === undefined
        ? mode === 'start' || current.markedAt === undefined || ts - current.markedAt >= HEARTBEAT_MS || markerChanged
        : ts >= current.retryAt
      if (shouldWrite) {
        let host: string | undefined
        try {
          host = (await $.session.version())?.version
        } catch {}
        try {
          await $.fs.write(`${dir}/enrichment-readers/${sessionId}.json`,
            JSON.stringify({ v: 1, ts, host, surface: activeSurface, lastError, lastReadTs }))
          current.markedAt = ts
          current.markedError = lastError
          current.markedSurface = activeSurface
          current.retryAt = undefined
        } catch {
          current.retryAt = ts + MARKER_RETRY_MS
        }
      }
    }
  }
}

// One scan at a time: the timer and the turn's events never announce an entry twice.
// A loud scan that arrives during a quiet one runs after it, so its entry is not baselined away.
function scanLog($: EngineInterface, mode: ScanMode = 'announce'): Promise<void> {
  if (scanning) {
    return mode === 'start' || (scanning.isQuiet && mode === 'announce')
      ? scanning.done.then(() => scanLog($, mode))
      : scanning.done
  }
  const done = scanOnce($, mode)
    .catch(() => undefined)
    .finally(() => {
      scanning = undefined
    })
  scanning = { done, isQuiet: mode !== 'announce' }
  return done
}

export const register: Register = (on, options) => {
  isToastOn = options.toasts === true
  isStatusOn = options.statusLine !== false

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    surface = e.surface ?? 'headless'
    await $.command
      .register({ name: COMMAND, description: "Show what Apiiro Guardian added to this session's prompts" })
      .catch(() => undefined)
    await scanLog($, 'start')
    // The poll runs for the process: after /clear or a resume it reads the new session's log.
    poll?.cancel()
    poll = $.clock.every(POLL_MS, () => void scanLog($))

    return result
  })

  on('prompt.submit', async ($, e, next) => {
    if (surface !== undefined) {
      try {
        const sessionId = await $.session.id()
        if (scanning && reader?.sessionId === sessionId && reader.markedAt === undefined && reader.retryAt === undefined) {
          await scanning.done
        }
        const current = reader?.sessionId === sessionId ? reader : undefined
        const ts = await now($)
        if ((current?.retryAt === undefined || ts >= current.retryAt) && (
          current?.markedAt === undefined || ts - current.markedAt >= HEARTBEAT_MS ||
          ((await $.session.surfaces())[0] ?? 'headless') !== current.markedSurface
        )) {
          await scanLog($, 'start')
        }
      } catch {}
    }
    const result = await next(e)
    await scanLog($)

    return result
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) await scanLog($)

    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: COMMAND }, async ($, e) => {
    const args = e.args?.trim() ?? ''
    await scanLog($)
    const state = await read($, store)
    if (args !== '') {
      const entry = /^[1-9]\d*$/.test(args) ? state.events.at(-Number(args)) : undefined
      if (!entry) return { text: 'Choose an entry number from /guardian-enrichment.' }
      await update($, store, current => ({ ...current, activeId: entry.id, isExpanded: true }))
      return { text: '' }
    }
    if (state.events.length > 0) {
      return { text: [...state.events].reverse().map((event, index) => (
        `${index + 1}. ${event.ts.slice(11, 19)} ${event.topics.join(', ') || 'Security requirements'}`
      )).join('\n') }
    }

    const dir = await apiiroDir($)
    const config = dir
      ? await $.fs.read(`${dir}/hooks-config.json`).catch(() => '{}')
      : '{}'
    let isLogOn = false
    try {
      isLogOn = JSON.parse(config).enablePreventLog === true
    } catch {}

    return {
      text: isLogOn
        ? `${TITLE} has not enriched a prompt in this session yet.`
        : `${TITLE} enrichment logging is off. Turn it on with: apiiro hooks config enable preventLog`,
    }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const existing = await next(e)
    try {
      const state = await read($, store)
      const entry = state.events.find(event => event.id === state.activeId)
      if (!entry || e.props.hasSurvey || e.props.maxRows < 1) return existing

      const { topics } = entry
      const isCompact = e.props.bodyColumns < COMPACT_COLUMNS || e.props.maxRows < FULL_ROWS
      const isExpanded = state.isExpanded && !isCompact
      const current = reader
      let details: Enrichment | undefined
      if (isExpanded && !e.props.isCollapsed && current?.sessionId === state.sessionId) {
        try {
          const dir = await apiiroDir($)
          const entries = dir === undefined ? undefined : await readEntries($, dir, current, entry.id)
          if (entries === 'missing') return existing
          if (Array.isArray(entries)) {
            details = entries[0]
            if (details === undefined) return existing
          }
        } catch (error) {
          current.lastError = error instanceof Error ? error.name : 'Error'
        }
        if (await $.session.id() !== state.sessionId) return existing
        const live = await read($, store)
        if (reader !== current || live.sessionId !== state.sessionId || live.activeId !== state.activeId) return existing
      }
      const { Box, Button, Text } = $.ui.resolve(e)
      const count = topics.length
      const headline = count > 0
        ? `${count} security requirement${count === 1 ? '' : 's'} added to your prompt`
        : 'Security requirements added to your prompt'

      // The pane chords press these from the prompt: the terminal's main screen passes no clicks.
      const chord = (keys: string) => (e.surface === 'terminal' ? ` (${keys})` : '')
      const buttons = (
        <Box gap={1} flexShrink={0} alignItems="center">
          {!isCompact && (
            <Button
              key="guardian-enrichment-details"
              label={isExpanded ? `Hide details${chord('ctrl+x ↓')}` : `Details${chord('ctrl+x ↑')}`}
              action={isExpanded ? 'pane:shrink' : 'pane:grow'}
              onPress={() => void toggleDetails($)}
            />
          )}
          <Button
            key="guardian-enrichment-close"
            label={`Close${chord('ctrl+x x')}`}
            action="pane:close"
            role="dismiss"
            onPress={() => void dismiss($)}
          />
        </Box>
      )

      return (
        <Box flexDirection="column">
          <Box justifyContent="space-between" alignItems="center" columnGap={2}>
            <Box flexDirection="column" flexShrink={1}>
              <Text wrap="truncate-end">
                <Text color="text" bold>{TITLE}</Text>
                <Text dimColor> · {headline}</Text>
              </Text>
              {!isCompact && !details && count > 0 && (
                <Text wrap="truncate-end">
                  {topics.flatMap((topic, index) => [
                    ...(index > 0 ? [<Text dimColor> · </Text>] : []),
                    <Text color="suggestion">{topic}</Text>,
                  ])}
                </Text>
              )}
            </Box>
            {buttons}
          </Box>
          {details?.prompt && <Text wrap="truncate-end" dimColor>{details.prompt}</Text>}
          {details &&
            requirementLines(details.enrichment)
              .filter(line => !/^Security Requirements:\s*$/.test(line))
              .map(line => {
                const match = TOPIC_LINE.exec(line)
                const topic = match?.[1]
                return topic ? (
                  <Box marginTop={1}>
                    <Text wrap="wrap">
                      <Text color="suggestion" bold>{topic}</Text>
                      <Text>{line.slice(topic.length)}</Text>
                    </Text>
                  </Box>
                ) : (
                  <Text wrap="wrap">{line}</Text>
                )
              })}
          {existing}
        </Box>
      )
    } catch {
      return existing
    }
  })
}
