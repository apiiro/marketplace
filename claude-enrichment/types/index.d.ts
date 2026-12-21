export type Enrichment = { id: string; ts: string; prompt: string; enrichment: string }
export type EnrichmentEvent = { id: string; ts: string; topics: string[] }

export type EnrichmentState = {
  sessionId: string | null
  events: EnrichmentEvent[]
  total: number
  activeId: string | null
  isExpanded: boolean
  seenThrough: string | null
}

declare module 'claude-code' {
  interface PluginState {
    'guardian-enrichment': {
      state: Shaped<EnrichmentState>
    }
  }
}
