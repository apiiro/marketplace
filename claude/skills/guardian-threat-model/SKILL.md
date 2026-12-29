---
name: guardian-threat-model
description: "Use when the user wants an Apiiro threat model of a design, spec, ticket, or proposed change before implementation (\"threat model this feature\", \"threat model PAY-412\", \"what could go wrong with this design\"). Existing code: guardian-query."
---

**In the Apiiro plugin for Claude Code, CLI updates and hook setup stay with the user.**

- Run every `apiiro` command with automatic updates off: set `APIIRO_AUTO_UPDATE=off` for that command only, and leave the shell's own environment as it was (in bash or zsh: `APIIRO_AUTO_UPDATE=off apiiro ...`). The command then runs the installed CLI: it downloads no new version and changes no installed hooks
- Update the CLI only when the user asks for it: they run `apiiro update`, or you run it after they agree. Tell them first that an update also refreshes the hook files they installed. `apiiro update` is the one command to run without `APIIRO_AUTO_UPDATE=off`, because it does nothing while updates are off
- Do not run `apiiro init`, `apiiro agents install`, or an `apiiro hooks` install command. They change coding-agent or git settings outside this plugin. If the user wants the Apiiro prevention hooks or a git commit hook, point them to https://github.com/apiiro/marketplace#installation and let them run the command themselves

# Apiiro Threat Model

Threat model a design, feature spec, or architectural change. If saving is disabled or the Apiiro version doesn't support it, the text is analyzed without saving, except with application targets. When `analysis.saved` is false, tell the user it wasn't saved and don't offer risk creation or a link. This is for proactive analysis of *proposed* changes — for questions about *existing* code, use the guardian-query skill instead.

## Risks from a saved analysis

If the user has a saved document analysis ID, read it and create risks for the countermeasures they choose:

```bash
apiiro threat-model show <analysis-id>
apiiro threat-model generate-risks <analysis-id> --countermeasure <threat-id>:<countermeasure-id>
```

`show` prints the value to pass to `--countermeasure` for each countermeasure. Repeat the option to select several. In a noninteractive shell, `generate-risks` without `--yes` prints the exact selection and exits 130 without sending it. Show that selection to the user and get approval, then run the same command with `--yes`. Never choose countermeasures or add `--yes` on your own.

Relay permission, policy and conflict errors as they are. If the outcome is unknown, don't run `generate-risks` again: run `show` to see which countermeasures are confirmed and ask the user how to proceed.

## Tickets

If the user gives a Jira or Azure DevOps ticket, pass its key, work item number (`60663` or `AB#60663`) or link. Prefer the link when the user gave one, because Apiiro uses the site or organization to distinguish tickets with the same ID.

```bash
apiiro threat-model --ticket PAY-412 --yes
apiiro threat-model --ticket "https://dev.azure.com/acme/Payments/_workitems/edit/60663" -o json --yes
```

Show the user the exact command and get approval before running it with `--yes`: a ticket without a current threat model starts an analysis that counts toward the daily ticket quota. The CLI sends the key, number or link you approved, and Apiiro finds the repositories from the linked pull requests. `--repository-key`, `--application-key` and `--title` don't apply. If the user named a repository or application, tell them it can't be applied.

Show the returned threats, countermeasures and link. If `analysis.status` is `Pending`, tell the user the analysis is still running and that running the same command later returns the result. If the outcome is unknown, running the same command again is safe while the analysis is pending, but ask the user first.

If the command says ticket analysis is unavailable, or reports a denial, quota, ambiguous ID or ineligible ticket, relay that and stop. Don't pass the ticket's key, link or text as a description instead unless the user asks for that.

## Usage

Pass the description to analyze as the first argument. Describe what the feature does, the data it handles, who uses it and the components it touches.

```bash
apiiro threat-model "Add a REST API endpoint that accepts file uploads and stores them in S3" --yes
apiiro threat-model "Implement OAuth2 authorization code flow with PKCE for the mobile app" --title "Auth redesign" --yes
apiiro threat-model "Send signed webhooks to third-party integrations when an invoice is paid" --repository-key <key> --yes
apiiro threat-model "Add a partner billing export to the finance service" --application-key <key> -o json --yes
```

Use `-t, --title <title>` to name the analysis. Otherwise, the name uses the first eight words of the description (up to 64 characters) and a short random suffix. Use `-o, --output <json|text>` to choose the format (default text), `-f, --file <path>` to write the result to a file and `--timeout <seconds>` to override the default of 390 seconds.

Show the user the exact command, including any repository or application key, and get approval before running it with `--yes`. Saving counts toward the environment's daily threat-model budget. A noninteractive shell without `--yes` exits 130 without sending the description.

If threat modeling is not enabled, or saving is unavailable for an application target, the command says so and exits 1. Relay that and stop. Specify only one of `--repository-key` and `--application-key`. If Apiiro rejects a link, get approval before removing it.

The CLI prints the saved link to stderr before waiting for results. If the wait is interrupted, the file write fails or the status is still `Pending` or `Running`, share the link and don't submit again.

Show the returned threats, countermeasures and link. JSON output includes `success`, `analysis` (with `analysisId`, `status`, `analysisUrl` and, when complete, `threats`) and `error`. If the command says the analysis may still have been saved, ask the user to check the Threat Modeling page before running it again. Relay quota, permission and AI-consent errors as they are.
