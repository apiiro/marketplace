# Guardian Enrichment

Shows what Apiiro Guardian's secure-prompt hook added to your prompt, in the Claude Code terminal and desktop app.

When Guardian adds security requirements to a prompt, a band above the prompt names the topics it added (for example Authentication, Data Storage). Details expands the prompt preview and requirements in place. Close hides the band until the next enrichment. In the terminal the chords are `ctrl+x ↑` (details), `ctrl+x ↓` (hide) and `ctrl+x x` (close). Claude Code's verbose output setting starts new entries expanded when space allows.

`/guardian-enrichment` lists the latest 20 entries, newest first, with their entry numbers, UTC times, and topics. Use `/guardian-enrichment <n>` to open that entry in the band.

## Setup

Requires Claude Code 2.1.323 or later.

1. Install the Apiiro CLI 1.10.1 or later and install the Claude Code hooks (`apiiro hooks claude install`), or use the marketplace steps below.
2. Register the marketplace once: `/plugin marketplace add apiiro/marketplace`.
3. If using marketplace hooks, install the prevention plugin: `/plugin install apiiro-prevention@apiiro`.
4. Install the plugin: `/plugin install guardian-enrichment@apiiro`.
5. Turn on the enrichment log: `apiiro hooks config enable preventLog`.

The plugin reads the log the CLI writes under `~/.apiiro/prevent-log/`, one file per session. The log is off by default because it contains the first 200 characters of each enriched prompt and the security context added to it. Entries are redacted, retained for seven days, and readable by local processes running as your user. The plugin writes a small status file per session under `~/.apiiro/enrichment-readers/` so the CLI knows the band is reading the log, with the time, host version, surface, last read time, and last error name, and no prompt text. The plugin code makes no network requests. Claude Code may persist or sync plugin state according to its own host settings. The plugin state stores timestamps, topic labels from a fixed list, counts, and UI state. The plugin reads the log to find new entries and their topics, and shows prompt text and full requirements only when the band expands. The history command keeps prompt text out of the transcript.

The CLI writes the log only while the enrichment plugin is active in that session and your organization allows logging. Run `apiiro hooks config disable preventLog` to turn it off and delete the log.

## Options

- Toast on each enrichment: also raise a toast each time Guardian enriches a prompt. Off by default.
- Show enrichment count in the status line (`statusLine`): display the number of prompts enriched in this session. On by default.
