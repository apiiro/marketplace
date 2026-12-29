---
name: guardian-query
description: "Use for freeform security questions about code (\"is this code secure?\", attack surface, auth flows) or org-wide posture (\"top risks across the org\", --global), answered by the Apiiro Guardian AI agent. One repo's risks: guardian-risks."
---

**In the Apiiro plugin for Claude Code, CLI updates and hook setup stay with the user.**

- Run every `apiiro` command with automatic updates off: set `APIIRO_AUTO_UPDATE=off` for that command only, and leave the shell's own environment as it was (in bash or zsh: `APIIRO_AUTO_UPDATE=off apiiro ...`). The command then runs the installed CLI: it downloads no new version and changes no installed hooks
- Update the CLI only when the user asks for it: they run `apiiro update`, or you run it after they agree. Tell them first that an update also refreshes the hook files they installed. `apiiro update` is the one command to run without `APIIRO_AUTO_UPDATE=off`, because it does nothing while updates are off
- Do not run `apiiro init`, `apiiro agents install`, or an `apiiro hooks` install command. They change coding-agent or git settings outside this plugin. If the user wants the Apiiro prevention hooks or a git commit hook, point them to https://github.com/apiiro/marketplace#installation and let them run the command themselves

# Apiiro Guardian

Ask security questions and get AI-powered analysis about your repository.

## Query

Auto-detects the current git repository for context (like `risks` does). No need to specify a repo explicitly — Guardian picks it up from the git remote (`origin`, or the first remote if there's no `origin`). If the repo has several remotes pointing at different providers, target one with `--remote <name>`. If it still shows `[✗ Not Monitored by Apiiro]`, pass the repository key directly with `--repository-key <key>`.

**Important:** Before running a query, consider whether the question is repo-specific or org-wide:
- **Repo-specific** (default): questions about the current repo's code, risks, auth flows, dependencies, etc.
- **Org-wide** (`--global`): questions about the org's policies, top risks across all repos, general security posture, or anything not tied to a specific codebase.

If the question is clearly about the org as a whole (e.g. "top risks last week", "what are our policies"), use `--global`. If it's unclear, ask the user: _"Should I scope this to the current repo, or across your whole org?"_

```bash
apiiro ask                                    # Interactive chat; empty line or EOF exits
apiiro ask "what risks exist in this repo"
apiiro ask "deep analysis of auth flow" --model normal
apiiro ask "what is STRIDE?" --global          # General security question
apiiro ask "top risks across the org last week" --global
apiiro ask "what are our org security policies?" --global
apiiro ask "detailed analysis" --timeout 120   # wait longer between responses
apiiro ask "first question" --session-id <new-uuid>
apiiro ask "follow up" --session-id <same-uuid>
apiiro ask "what risks exist here" --remote gh  # use the 'gh' remote, not origin
apiiro ask "risk analysis" -f analysis.md
```

Interactive chat keeps one session id between questions. For one-shot calls, use a new id per conversation and reuse it for follow-ups.

On `unknown command 'ask'` (older CLI), use `apiiro guardian query` and omit `--session-id`.

Options: `--model <fast|normal>` (default: `fast`), `-g, --global`, `--remote <name>`, `--repository-key <key>`, `--timeout <seconds>` (default: 60, measured as max inactivity between responses), `--session-id <id>`, `-f, --file <path>`.

In TTY mode, a progress spinner shows the agent's status while it works, then the full answer is rendered once as markdown.

## Repository Management

```bash
apiiro repositories --detect          # Detect and verify repo in Apiiro
apiiro repositories --clear           # Clear cached repo info
apiiro repositories --clear --global  # Clear all cached repos
```

Detection results are cached for 24 hours.
