import { expect, mock, test } from 'claude-code/testing'
import type { Register } from 'claude-code'

const BAND = {
  plugin: 'guardian-enrichment',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 20,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 19 },
    view: {},
  },
} as const


const LOG_PATH = '/home/me/.apiiro/prevent-log/s1.jsonl'
const MARKER_PATH = '/home/me/.apiiro/enrichment-readers/s1.json'
const START_MS = Date.parse('2026-11-03T10:00:00.000Z')
const ENRICHMENT =
  'Security Requirements:\nAuthentication: Authenticate callers.\n\nData Storage: Use parameterized queries.\n\nIMPLEMENTATION GUIDELINES - Follow these principles:\nOrganization guidelines: scan packages'
const GROUPED_ENRICHMENT =
  'Security Requirements:\nAuthentication: Authenticate callers using the existing framework middleware.\nAuthorization: Enforce object-level ownership checks for the exported records.\nInput Validation: Validate input with the existing validation library.\nSensitive Data Handling:\n  PII Protection: Redact email values from logs and audit-log access to this export.\n  API Keys: Read the export key from the existing secret store.\nWeb Page Security:\n  Output Encoding: Neutralize CSV formula injection in exported cells.\n  Content Security Policy (CSP): Keep the existing policy header on the export page.\nError Handling and Logging: Log via the existing logger without sensitive values.\nIMPLEMENTATION GUIDELINES - Follow these principles:\nOrganization guidelines:\n- Avoid hardcoded secrets: Never hardcode secrets.'

function line(ts: string, enrichment: string, prompt = 'add login') {
  return JSON.stringify({ ts, session_id: 's1', prompt, enrichment })
}

type On = Parameters<Register>[0]

type Gate = { reached: () => void; release: Promise<void> }
type EngineOptions = {
  env?: Record<string, string>
  size?: number
  session?: { id: string }
  gate?: Gate
  readGate?: Gate
  readError?: Error
  writeError?: Error
  surfaces?: ('terminal' | 'desktop')[]
  onSubmit?: () => void
}

function engine(on: On, files: Record<string, string>, options: EngineOptions = {}) {
  const env = options.env ?? { HOME: '/home/me' }
  const seen = {
    toasts: [] as string[],
    opened: [] as unknown[],
    status: [] as (string | undefined)[],
    reads: [] as string[],
    writes: [] as { path: string; text: string }[],
    states: [] as unknown[],
    time: mock.clock(on, { now: START_MS }),
  }
  on('env.get', (_, e) => ({ value: env[e.name] }))
  const session = options.session ?? { id: 's1' }
  on('session.id', () => ({ value: session.id }))
  on('session.version', () => ({ value: { version: '2.1.323' } }))
  let startedSurfaces: ('terminal' | 'desktop')[] = []
  on('session.surfaces', () => ({ value: options.surfaces ?? startedSurfaces }))
  let gate = options.gate
  on('fs.stat', async (_, e) => {
    const text = files[e.path]
    if (gate) {
      const held = gate
      gate = undefined
      held.reached()
      await held.release
    }
    if (text === undefined) throw new Error('stat failed')
    return { value: { kind: 'file', size: options.size ?? text.length, mtimeMs: text.length, isLink: false } }
  })
  on('fs.read', async (_, e) => {
    seen.reads.push(e.path)
    const text = files[e.path]
    if (text === undefined) throw new Error('ENOENT')
    if (options.readGate && e.path === LOG_PATH) {
      options.readGate.reached()
      await options.readGate.release
    }
    if (options.readError && e.path === LOG_PATH) throw options.readError
    return { value: text }
  })
  on('fs.exists', (_, e) => ({ value: files[e.path] !== undefined }))
  on('fs.write', (_, e) => {
    seen.writes.push({ path: e.path, text: e.text })
    if (options.writeError) throw options.writeError
    return { value: undefined }
  })
  on('state.set', (_, e, next) => {
    seen.states.push(e.value)
    return next(e)
  })
  on('command.register', () => ({ value: { command: 'guardian-enrichment' } }))
  on('ui.open', (_, e) => {
    seen.opened.push(e)
    return { value: { isPlaced: true } }
  })
  on('ui.close', () => ({ value: {} }))
  on('ui.panes', () => ({ value: [] }))
  on('ui.toast', (_, e) => {
    seen.toasts.push(String(e.text))
    return { value: {} }
  })
  on('ui.status', (_, e) => {
    seen.status.push(e.text)
    return { value: {} }
  })
  on('session.start', (_, e) => {
    startedSurfaces = e.surface === 'terminal' || e.surface === 'desktop' ? [e.surface] : []
    return { cwd: e.cwd }
  })
  on('prompt.submit', (_, e) => {
    options.onSubmit?.()
    return { text: e.text }
  })
  on('tool.call', () => ({ result: {} }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  return seen
}

test('a new enrichment draws the band and status quietly, on terminal and desktop', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })

  expect(seen.toasts).toHaveLength(0)
  expect(seen.opened).toHaveLength(0)
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /2 security requirements added to your prompt/ })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Data Storage/ }))?.text).toBe('Authentication · Data Storage')
    await ui.unmount()
  }
})

test('the toast option raises a toast per enrichment', { options: { toasts: true } }, async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })

  expect(seen.toasts).toEqual(['Apiiro Guardian added security requirements: Authentication, Data Storage'])
})

test('grouped requirements use their child topics everywhere', { options: { toasts: true } }, async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', GROUPED_ENRICHMENT)
  await $.prompt.submit({ text: 'add export' })

  expect(seen.toasts).toEqual([
    'Apiiro Guardian added security requirements: Authentication, Authorization, Input Validation, PII Protection, API Keys, Output Encoding, Content Security Policy (CSP), Error Handling and Logging',
  ])
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: '8 security requirements added to your prompt' })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /Error Handling and Logging/ }))?.text).toBe(
    'Authentication · Authorization · Input Validation · PII Protection · API Keys · Output Encoding · Content Security Policy (CSP) · Error Handling and Logging',
  )
  await ui.unmount()

  expect(await $.command.run({ command: 'guardian-enrichment' })).toMatchObject({
    text: '1. 10:00:00 Authentication, Authorization, Input Validation, PII Protection, API Keys, Output Encoding, Content Security Policy (CSP), Error Handling and Logging',
  })
})

test('an entry the hook writes later is picked up by the poll', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await $.prompt.submit({ text: 'add login' })
  expect(seen.status.at(-1)).toBeUndefined()

  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT)
  await seen.time.advance(1500)
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')
})

test('session start writes one reader marker', async ($, on) => {
  const seen = engine(on, {})

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(seen.writes).toHaveLength(1)
  expect(seen.writes[0].path).toBe(MARKER_PATH)
  expect(JSON.parse(seen.writes[0].text)).toEqual({ v: 1, ts: START_MS, host: '2.1.323', surface: 'desktop' })
})

test('a failed session start marker write retries after thirty seconds', async ($, on) => {
  const options: EngineOptions = { readError: new Error('EACCES'), writeError: new Error('EACCES') }
  const seen = engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT) }, options)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(seen.writes).toHaveLength(1)

  options.writeError = undefined
  await seen.time.advance(29_999)
  expect(seen.writes).toHaveLength(1)

  await seen.time.advance(1)
  expect(seen.writes).toHaveLength(2)
  expect(JSON.parse(seen.writes[1].text)).toMatchObject({ ts: START_MS + 30_000, lastError: 'HooksError' })

  await seen.time.advance(1500)
  expect(seen.writes).toHaveLength(2)
})

for (const started of [false, true]) {
  test(`prompt scans only after forwarding ${started ? 'during marker backoff' : 'before session start'}`, async ($, on) => {
    const files: Record<string, string> = {}
    const readsAtForward: number[] = []
    const seen = engine(on, files, {
      writeError: started ? new Error('EACCES') : undefined,
      onSubmit: () => readsAtForward.push(seen.reads.length),
    })
    if (started) {
      await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
      expect(seen.writes).toHaveLength(1)
    }
    files[LOG_PATH] = line(ts(1), ENRICHMENT)

    await $.prompt.submit({ text: 'add login' })

    expect(readsAtForward).toEqual([0])
    expect(seen.reads).toEqual([LOG_PATH])
  })
}

test('the poll marks a new session id after /clear without a session start', async ($, on) => {
  const session = { id: 's1' }
  const seen = engine(on, {}, { session })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await $.session.end({ reason: 'clear', sessionId: 's1' } as never)
  session.id = 's2'
  await seen.time.advance(1500)

  expect(seen.writes.map(write => write.path)).toEqual([MARKER_PATH, '/home/me/.apiiro/enrichment-readers/s2.json'])
  expect(JSON.parse(seen.writes[1].text)).toMatchObject({ ts: START_MS + 1500, surface: 'terminal' })
})

for (const inFlight of [false, true]) {
  test(`an immediate submit after /clear marks the new session before forwarding (old scan ${inFlight ? 'pending' : 'finished'})`, async ($, on) => {
    const session = { id: 's1' }
    const submittedWith: (string | undefined)[] = []
    const reached = Promise.withResolvers<void>()
    const release = Promise.withResolvers<void>()
    const seen = engine(on, {}, {
      session,
      gate: inFlight ? { reached: reached.resolve, release: release.promise } : undefined,
      onSubmit: () => submittedWith.push(seen.writes.at(-1)?.path),
    })
    const starting = $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
    await (inFlight ? reached.promise : starting)
    await $.session.end({ reason: 'clear', sessionId: 's1' } as never)
    session.id = 's2'
    const submitting = $.prompt.submit({ text: 'add login' })
    release.resolve()
    const [, result] = await Promise.all([starting, submitting])

    expect(result).toMatchObject({ text: 'add login' })
    expect(submittedWith).toEqual(['/home/me/.apiiro/enrichment-readers/s2.json'])
    expect(JSON.parse(seen.writes.at(-1)!.text)).toMatchObject({ ts: START_MS, surface: 'terminal' })
  })
}

test('a reader preflight error forwards the prompt once', async ($, on) => {
  let fail = false
  let failures = 0
  const submittedAfter: number[] = []
  engine(on, {}, {
    session: { get id() {
      if (fail) {
        failures++
        throw new Error('session id unavailable')
      }
      return 's1'
    } },
    onSubmit: () => submittedAfter.push(failures),
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  fail = true

  expect(await $.prompt.submit({ text: 'add login' })).toMatchObject({ text: 'add login' })
  expect(submittedAfter).toEqual([1])
})

test('a changed attached surface refreshes the marker before the heartbeat', async ($, on) => {
  const options: EngineOptions = { surfaces: ['terminal'] }
  const seen = engine(on, {}, options)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  options.surfaces = []
  await seen.time.advance(1500)
  expect(JSON.parse(seen.writes[1].text)).toMatchObject({ ts: START_MS + 1500, surface: 'headless' })

  options.surfaces = ['desktop']
  await seen.time.advance(1500)
  expect(JSON.parse(seen.writes[2].text)).toMatchObject({ ts: START_MS + 3000, surface: 'desktop' })
})

test('prompt forwarding sees the new reader surface after detach and attach', async ($, on) => {
  const forwardedSurfaces: string[] = []
  const options: EngineOptions = {
    surfaces: ['terminal'],
    onSubmit: () => forwardedSurfaces.push(JSON.parse(seen.writes.at(-1)!.text).surface),
  }
  const seen = engine(on, {}, options)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  options.surfaces = []
  await $.prompt.submit({ text: 'add login' })
  options.surfaces = ['desktop']
  await $.prompt.submit({ text: 'add logout' })

  expect(forwardedSurfaces).toEqual(['headless', 'desktop'])
})

test('the reader heartbeat waits five minutes and includes the last successful read time', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT)
  await seen.time.advance(1500)
  await seen.time.advance(5 * 60 * 1000 - 1501)
  expect(seen.writes).toHaveLength(1)

  await seen.time.advance(1)

  expect(seen.writes).toHaveLength(2)
  expect(seen.writes[1].path).toBe(MARKER_PATH)
  expect(JSON.parse(seen.writes[1].text)).toMatchObject({ ts: START_MS + 5 * 60 * 1000, lastReadTs: START_MS + 1500 })
})

test('a swallowed log read error records only its name in the marker', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files, { readError: new TypeError('private log path') })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT)

  await seen.time.advance(1500)

  expect(seen.writes).toHaveLength(2)
  expect(JSON.parse(seen.writes[1].text)).toEqual({ v: 1, ts: START_MS + 1500, host: '2.1.323', surface: 'terminal', lastError: 'HooksError' })
})

test('a persistent read error and a failed marker write avoid retries on every poll', async ($, on) => {
  const options: EngineOptions = { readError: new Error('EACCES') }
  const seen = engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT) }, options)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await seen.time.advance(5 * 60 * 1000 - 1)
  expect(seen.writes).toHaveLength(1)
  expect(JSON.parse(seen.writes[0].text)).toMatchObject({ lastError: 'HooksError' })

  options.writeError = new Error('EACCES')
  await seen.time.advance(1)
  expect(seen.writes).toHaveLength(2)
  await seen.time.advance(3000)
  expect(seen.writes).toHaveLength(2)
})

test('a good log read clears the marker error on the next poll', async ($, on) => {
  const options: EngineOptions = { readError: new Error('EACCES') }
  const seen = engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT) }, options)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  expect(JSON.parse(seen.writes[0].text)).toMatchObject({ lastError: 'HooksError' })

  options.readError = undefined
  await seen.time.advance(1500)
  expect(seen.writes).toHaveLength(2)
  expect(JSON.parse(seen.writes[1].text)).toEqual({
    v: 1, ts: START_MS + 1500, host: '2.1.323', surface: 'terminal', lastReadTs: START_MS + 1500,
  })

  await seen.time.advance(1500)
  expect(seen.writes).toHaveLength(2)
})

test('a narrow or short band draws one line', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, bodyColumns: 40 } })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Data Storage/ })).toBeUndefined()
  await ui.unmount()
})

test('entries already in the log at session start are not announced', async ($, on) => {
  const seen = engine(on, { [LOG_PATH]: line('2026-11-03T09:00:00.000Z', ENRICHMENT) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'hello' })

  expect(seen.toasts).toHaveLength(0)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})

test('a new session does not reuse the previous session history or cursor', async ($, on) => {
  const files: Record<string, string> = {}
  const session = { id: 's1' }
  const seen = engine(on, files, { session })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT, 'first prompt')
  await $.prompt.submit({ text: 'first prompt' })
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')

  session.id = 's2'
  const secondPath = '/home/me/.apiiro/prevent-log/s2.jsonl'
  files[secondPath] = line('2026-11-03T09:00:00.500Z', 'Input Validation: Validate every field.', 'second prompt')
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const result = await $.command.run({ command: 'guardian-enrichment' })
  expect(result).toMatchObject({ text: '1. 09:00:00 Input Validation' })
})

test('closing the band hides it', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await ui.press({ key: 'guardian-enrichment-close' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})

test('the command says how to turn logging on when it is off', async ($, on) => {
  engine(on, { '/home/me/.apiiro/hooks-config.json': '{"disableEnrichPrompt":false}' })

  const result = await $.command.run({ command: 'guardian-enrichment' })
  expect(result).toMatchObject({
    text: expect.stringContaining('apiiro hooks config enable preventLog'),
  })
})

test('the band expands and collapses the full requirements in place, on terminal and desktop', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line('2026-11-03T10:00:00.500Z', ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /^Authentication:/ })).toBeUndefined()

    await ui.press({ key: 'guardian-enrichment-details' })
    expect((await ui.find({ type: 'Text', text: /^Authentication:/ }))?.text).toBe('Authentication: Authenticate callers.')
    expect(await ui.find({ type: 'Text', text: /IMPLEMENTATION/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: / · Data Storage/ })).toBeUndefined()

    await ui.press({ key: 'guardian-enrichment-details' })
    expect(await ui.find({ type: 'Text', text: /^Authentication:/ })).toBeUndefined()
    await ui.unmount()
  }
  expect(seen.opened).toHaveLength(0)
})

test('expanded renders share one log read until the file changes', async ($, on) => {
  const files = { [LOG_PATH]: line(ts(1), ENRICHMENT) }
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'guardian-enrichment', args: '1' })
  const before = seen.reads.length

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: 'Authentication: Authenticate callers.' })).toBeDefined()
    await ui.unmount()
  }
  expect(seen.reads.slice(before)).toEqual([LOG_PATH])

  files[LOG_PATH] = line(ts(1), 'Authentication: Authenticate every caller.')
  const collapsed = await $.ui.mount({ ...BAND, surface: 'terminal', props: { ...BAND.props, isCollapsed: true } })
  await collapsed.unmount()
  expect(seen.reads.slice(before)).toEqual([LOG_PATH])

  const updated = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await updated.find({ type: 'Text', text: 'Authentication: Authenticate every caller.' })).toBeDefined()
  expect(seen.reads.slice(before)).toEqual([LOG_PATH, LOG_PATH])
  await updated.unmount()
})

test('an expanded band shows topics when the log grows beyond 4 MiB', async ($, on) => {
  const options: EngineOptions = {}
  engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT) }, options)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'guardian-enrichment', args: '1' })
  options.size = 5 * 1024 * 1024

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Data Storage/ }))?.text).toBe('Authentication · Data Storage')
  await ui.unmount()
})

test('the history list contains only entry numbers, times, and topics', async ($, on) => {
  engine(on, { [LOG_PATH]: [
    line('2026-11-03T09:00:00.000Z', 'Input Validation: Validate every field.', 'first prompt'),
    line('2026-11-03T10:00:00.500Z', ENRICHMENT, 'second prompt'),
  ].join('\n') })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const result = await $.command.run({ command: 'guardian-enrichment' })
  expect(result).toMatchObject({ text: '1. 10:00:00 Authentication, Data Storage\n2. 09:00:00 Input Validation' })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeUndefined()
  await ui.unmount()
})

test('listing history before the poll announces the new entry', { options: { toasts: true } }, async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT)

  expect(await $.command.run({ command: 'guardian-enrichment' })).toMatchObject({ text: '1. 10:00:01 Authentication, Data Storage' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeDefined()
  await ui.unmount()

  await seen.time.advance(1500)
  expect(seen.toasts).toEqual(['Apiiro Guardian added security requirements: Authentication, Data Storage'])
})

test('a history entry number opens that entry expanded in the band', async ($, on) => {
  const first = line('2026-11-03T10:00:00.500Z', 'Input Validation: Validate every field.', 'first prompt')
  const second = line('2026-11-03T10:00:00.500Z', ENRICHMENT, 'second prompt')
  const files = { [LOG_PATH]: `${first}\n${second}` }
  engine(on, files)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(await $.command.run({ command: 'guardian-enrichment', args: '2' })).toMatchObject({ text: '' })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /^Input Validation:/ }))?.text).toBe('Input Validation: Validate every field.')
  expect(await ui.find({ type: 'Text', text: 'first prompt' })).toBeDefined()
  await ui.unmount()

  await $.command.run({ command: 'guardian-enrichment', args: '1' })
  files[LOG_PATH] = first
  const afterRemoval = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await afterRemoval.find({ type: 'Text', text: /requirements added/ })).toBeUndefined()
  await afterRemoval.unmount()
})

const ts = (n: number) => new Date(START_MS + n * 1000).toISOString()

test('an invalid history entry number returns one error line', async ($, on) => {
  engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT) })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  for (const args of ['no', '0', '2', '1.0', '1 1']) {
    expect(await $.command.run({ command: 'guardian-enrichment', args })).toMatchObject({
      text: 'Choose an entry number from /guardian-enrichment.',
    })
  }
})

test('an invalid history entry number still announces a new enrichment before the poll', { options: { toasts: true } }, async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT)

  expect(await $.command.run({ command: 'guardian-enrichment', args: '0' })).toMatchObject({
    text: 'Choose an entry number from /guardian-enrichment.',
  })
  expect(seen.toasts).toEqual(['Apiiro Guardian added security requirements: Authentication, Data Storage'])
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeDefined()
  await ui.unmount()
})

test('the enrichment atom stores only event metadata', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT, 'private prompt preview')

  await $.prompt.submit({ text: 'private prompt preview' })

  expect(seen.states.at(-1)).toMatchObject({ value: { events: [{ ts: ts(1), topics: ['Authentication', 'Data Storage'] }] } })
  expect(JSON.stringify(seen.states)).not.toContain('private prompt preview')
  expect(JSON.stringify(seen.states)).not.toContain('Authenticate callers.')
})

test('two unknown headings still count separately in the expanded band', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), 'Security Requirements:\nAuthentication: Authenticate callers.\nAcme Payments Rollout: Require access checks.\nAcme Reporting: Check access before exports.')

  await $.prompt.submit({ text: 'add login' })

  await $.command.run({ command: 'guardian-enrichment', args: '1' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  const headline = await ui.find({ type: 'Text', text: /security requirements added to your prompt/ })
  await ui.unmount()
  expect(headline?.text).toContain('3 security requirements added to your prompt')
  expect(seen.states.at(-1)).toMatchObject({ value: { events: [{ topics: ['Authentication', 'Other security requirement', 'Other security requirement'] }] } })
  expect(JSON.stringify(seen.states)).not.toContain('Acme')
})

test('deleting the session log clears the band, status, and state on the next poll', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')

  delete files[LOG_PATH]
  await seen.time.advance(1500)

  expect(seen.status.at(-1)).toBeUndefined()
  expect(seen.states.at(-1)).toMatchObject({ value: { events: [], total: 0, activeId: null, isExpanded: false, seenThrough: null } })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeUndefined()
  await ui.unmount()
})

test('an existing but unreadable session log keeps the band, status, and state', async ($, on) => {
  const options: EngineOptions = {}
  const files: Record<string, string> = {}
  const seen = engine(on, files, options)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })
  const state = seen.states.at(-1)

  files[LOG_PATH] += `\n${line(ts(2), ENRICHMENT)}`
  options.readError = new Error('EACCES')
  await seen.time.advance(1500)

  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')
  expect(seen.states.at(-1)).toEqual(state)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeDefined()
  await ui.unmount()
})

test('Claude Code verbose output expands a new band entry', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files)
  on('config.list', () => ({ value: [{
    key: 'verbose', value: true, kind: 'boolean', label: 'Verbose output', provider: { plugin: 'engine', tier: 'core' }, isLocked: false,
  }] }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT)

  await $.prompt.submit({ text: 'add login' })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: 'Authentication: Authenticate callers.' })).toBeDefined()
  await ui.unmount()
})

test('disabling statusLine clears the status while the band still draws', { options: { statusLine: false } }, async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT)

  await $.prompt.submit({ text: 'add login' })

  expect(seen.status.length).toBeGreaterThan(0)
  expect(seen.status.every(text => text === undefined)).toBe(true)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeDefined()
  await ui.unmount()
})

test('a host without config.list still draws a collapsed band', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files)
  on('config.list', () => { throw new TypeError('config.list is not a function') })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT)

  await $.prompt.submit({ text: 'add login' })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Authentication:/ })).toBeUndefined()
  await ui.unmount()
})

test('past the 20 kept entries nothing is announced twice and the session total still counts', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  files[LOG_PATH] = Array.from({ length: 25 }, (_, n) => line(ts(n), ENRICHMENT, `prompt ${n}`)).join('\n')
  await $.prompt.submit({ text: 'prompt 24' })
  await $.prompt.submit({ text: 'again' })
  await $.prompt.submit({ text: 'and again' })

  expect(seen.status.filter(text => text !== undefined).at(-1)).toBe('〈〉 Apiiro Guardian: 25 prompts enriched')
  const result = await $.command.run({ command: 'guardian-enrichment' })
  const history = result.text.split('\n')
  expect(history).toHaveLength(20)
  expect(history[0]).toBe('1. 10:00:24 Authentication, Data Storage')
  expect(history.at(-1)).toBe('20. 10:00:05 Authentication, Data Storage')
})

test('malformed and empty log lines are skipped', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files)
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  files[LOG_PATH] = ['{not json', '', JSON.stringify({ ts: ts(1), prompt: 'x', enrichment: '   ' }), line(ts(2), ENRICHMENT)].join('\n')
  await $.prompt.submit({ text: 'add login' })

  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')
})

test('with no HOME it reads the log under USERPROFILE', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files, { env: { USERPROFILE: '/profiles/me/' } })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  files['/profiles/me/.apiiro/prevent-log/s1.jsonl'] = line(ts(1), ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')
})

test('with neither HOME nor USERPROFILE the prompt goes through and nothing is drawn', async ($, on) => {
  const seen = engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT) }, { env: {} })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const result = await $.prompt.submit({ text: 'add login' })
  expect(result).toMatchObject({ text: 'add login' })
  expect(seen.status.at(-1)).toBeUndefined()
})

test('a log over 4 MiB leaves the prompt alone and says so in the status line', async ($, on) => {
  const seen = engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT) }, { size: 5 * 1024 * 1024 })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  const result = await $.prompt.submit({ text: 'add login' })
  expect(result).toMatchObject({ text: 'add login' })
  expect(seen.status.at(-1)).toContain('over 4 MiB')
  expect(JSON.parse(seen.writes[0].text)).toMatchObject({ lastError: 'TooBig' })
})

test('on Windows the log is read under USERPROFILE even when HOME is set', async ($, on) => {
  const files: Record<string, string> = {}
  const seen = engine(on, files, { env: { OS: 'Windows_NT', HOME: '/msys/home/me', USERPROFILE: '/profiles/me' } })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  files['/msys/home/me/.apiiro/prevent-log/s1.jsonl'] = line(ts(1), 'Wrong Place: not this one.')
  files['/profiles/me/.apiiro/prevent-log/s1.jsonl'] = line(ts(1), ENRICHMENT)
  await $.prompt.submit({ text: 'add login' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Data Storage/ }))?.text).toBe('Authentication · Data Storage')
  await ui.unmount()
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')
})

test('after /clear the poll reads the new session log', async ($, on) => {
  const files: Record<string, string> = {}
  const session = { id: 's1' }
  const seen = engine(on, files, { session })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await $.session.end({ reason: 'clear', sessionId: 's1' } as never)
  session.id = 's2'
  files['/home/me/.apiiro/prevent-log/s2.jsonl'] = line(ts(1), ENRICHMENT)
  await seen.time.advance(1500)
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')
})

test('after /clear without a session start the new session counts only its own entries', async ($, on) => {
  const files: Record<string, string> = {}
  const session = { id: 's1' }
  const seen = engine(on, files, { session })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(10), ENRICHMENT)
  await $.prompt.submit({ text: 'first' })
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')

  await $.session.end({ reason: 'clear', sessionId: 's1' } as never)
  session.id = 's2'
  files['/home/me/.apiiro/prevent-log/s2.jsonl'] = [line(ts(1), ENRICHMENT), line(ts(2), ENRICHMENT)].join('\n')
  await seen.time.advance(1500)
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 2 prompts enriched')
})

test('after /clear without a session start or a new log the previous session is not shown', async ($, on) => {
  const files: Record<string, string> = {}
  const session = { id: 's1' }
  const seen = engine(on, files, { session })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(10), ENRICHMENT, 'old prompt')
  await $.prompt.submit({ text: 'old prompt' })
  expect(seen.status.at(-1)).toBe('〈〉 Apiiro Guardian: 1 prompt enriched')

  await $.session.end({ reason: 'clear', sessionId: 's1' } as never)
  session.id = 's2'
  await seen.time.advance(1500)
  expect(seen.status.at(-1)).toBeUndefined()

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeUndefined()
  await ui.unmount()

  const result = await $.command.run({ command: 'guardian-enrichment' })
  expect(result).not.toMatchObject({ text: expect.stringContaining('old prompt') })
})

test('an expanded read that finishes after /clear hides the old session before the poll', async ($, on) => {
  const session = { id: 's1' }
  const options: EngineOptions = { session }
  engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT, 'old prompt') }, options)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.command.run({ command: 'guardian-enrichment', args: '1' })

  let reached!: () => void
  let release!: () => void
  const isReached = new Promise<void>(resolve => (reached = resolve))
  options.readGate = { reached, release: new Promise<void>(resolve => (release = resolve)) }
  const rendering = $.ui.mount({ ...BAND, surface: 'terminal' })
  await isReached

  await $.session.end({ reason: 'clear', sessionId: 's1' } as never)
  session.id = 's2'
  release()

  const ui = await rendering
  expect(await ui.find({ type: 'Text', text: 'old prompt' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: 'Authentication: Authenticate callers.' })).toBeUndefined()
  await ui.unmount()
})

test('a topic with a hyphen is named in the band', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), 'Security Requirements:\nThird-Party Integration: Pin vendor SDKs.\n\nAuthentication: Authenticate callers.')
  await $.prompt.submit({ text: 'add login' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Third-Party/ }))?.text).toBe('Third-Party Integration · Authentication')
  await ui.unmount()
})

test('an entry that lands while the start-up baseline runs is still announced', async ($, on) => {
  const files: Record<string, string> = {}
  let reached!: () => void
  let release!: () => void
  const isReached = new Promise<void>(resolve => (reached = resolve))
  engine(on, files, { gate: { reached, release: new Promise<void>(resolve => (release = resolve)) } })
  const starting = $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await isReached
  files[LOG_PATH] = line(ts(1), ENRICHMENT)
  const submitting = $.prompt.submit({ text: 'add login' })
  release()
  await Promise.all([starting, submitting])

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'engine' })).toBeDefined()
  await ui.unmount()
})

test('a closed band comes back for the next enrichment', async ($, on) => {
  const files: Record<string, string> = {}
  engine(on, files)
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  files[LOG_PATH] = line(ts(1), ENRICHMENT)
  await $.prompt.submit({ text: 'first' })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  await ui.press({ key: 'guardian-enrichment-close' })
  expect(await ui.find({ type: 'Text', text: /requirements added/ })).toBeUndefined()
  await ui.unmount()

  files[LOG_PATH] = [line(ts(1), ENRICHMENT), line(ts(2), ENRICHMENT)].join('\n')
  await $.prompt.submit({ text: 'second' })
  const again = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await again.find({ type: 'Text', text: /requirements added/ })).toBeDefined()
  await again.unmount()
})

test('a value an earlier version stored is taken as a fresh start, quietly', async ($, on) => {
  on('state.get', () => ({ value: { value: { events: [], activeTs: 'x' }, version: 1 } }))
  const seen = engine(on, { [LOG_PATH]: line(ts(1), ENRICHMENT) })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.prompt.submit({ text: 'hello' })

  expect(seen.toasts).toHaveLength(0)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  await ui.unmount()
})
