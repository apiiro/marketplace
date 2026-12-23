---
name: guardian-threat-model
description: "Use when the user wants an Apiiro STRIDE threat model of a design, spec, or proposed change before implementation (\"threat model this feature\", \"what could go wrong with this design\"). Existing code: guardian-query."
---

# Apiiro Threat Model

Analyze a design, feature spec, or architectural change for security threats using STRIDE methodology. This is for proactive analysis of *proposed* changes — for questions about *existing* code, use the guardian-query skill instead.

## Risks from a saved analysis

If the user has a saved document analysis ID, read it and create risks for the countermeasures they choose:

```bash
apiiro threat-model show <analysis-id>
apiiro threat-model generate-risks <analysis-id> --countermeasure <threat-id>:<countermeasure-id>
```

`show` prints the value to pass to `--countermeasure` for each countermeasure. Repeat the option to select several. In a noninteractive shell, `generate-risks` without `--yes` prints the exact selection and exits 130 without sending it. Show that selection to the user and get approval, then run the same command with `--yes`. Never choose countermeasures or add `--yes` on your own.

Relay permission, policy and conflict errors as they are. If the outcome is unknown, don't run `generate-risks` again: run `show` to see which countermeasures are confirmed and ask the user how to proceed.

## Usage

Pass the content to analyze as the first argument. For longer specs, pipe from a file or use quotes.

```bash
apiiro threat-model "Add a new REST API endpoint that accepts file uploads and stores them in S3"
apiiro threat-model "Implement OAuth2 authorization code flow with PKCE" --title "Auth redesign"
apiiro threat-model "Add webhook support for third-party integrations" -o json
apiiro threat-model "Migrate user sessions from cookies to JWT tokens" -f threat-report.md
```

Options: `-t, --title <title>` (summary of what is analyzed), `-o, --output <json|text>` (default: text), `-f, --file <path>`, `--timeout <seconds>` (default: 360).

Text output returns the analysis directly. JSON output includes `success`, `analysis`, and `error` fields.
