---
name: guardian-secure-prompt
description: "Use when the user is about to implement a coding task and wants Apiiro security requirements added to it (\"make this prompt more secure\", \"what security should I consider\"). Full STRIDE report on a design: guardian-threat-model."
---

**In the Apiiro plugin for Claude Code, CLI updates and hook setup stay with the user.**

- Run every `apiiro` command with automatic updates off: set `APIIRO_AUTO_UPDATE=off` for that command only, and leave the shell's own environment as it was (in bash or zsh: `APIIRO_AUTO_UPDATE=off apiiro ...`). The command then runs the installed CLI: it downloads no new version and changes no installed hooks
- Update the CLI only when the user asks for it: they run `apiiro update`, or you run it after they agree. Tell them first that an update also refreshes the hook files they installed. `apiiro update` is the one command to run without `APIIRO_AUTO_UPDATE=off`, because it does nothing while updates are off
- Do not run `apiiro init`, `apiiro agents install`, or an `apiiro hooks` install command. They change coding-agent or git settings outside this plugin. If the user wants the Apiiro prevention hooks or a git commit hook, point them to https://github.com/apiiro/marketplace#installation and let them run the command themselves

# Apiiro Secure Prompt

Takes a coding task and returns it with security requirements injected. The enhanced prompt preserves the original business intent while adding targeted security considerations based on the repository context.

This is different from `apiiro threat-model` — secure-prompt enhances a task you're about to code, while threat-model produces a standalone STRIDE analysis report.

## Usage

Requires a repository monitored by Apiiro: auto-detects it from the current git repository, or pass `--repository-key <key>`.

```bash
apiiro secure-prompt "implement user authentication with JWT"
apiiro secure-prompt "add file upload endpoint"
apiiro secure-prompt "build payment processing module" -o json
apiiro secure-prompt "implement OAuth flow" -f enhanced.txt
apiiro secure-prompt "build payment module" --force   # Bypass classifier gate
```

On `unknown command 'secure-prompt'` (older CLI), use `apiiro guardian secure-prompt` with the same arguments.

Options: `--repository-key <key>`, `--force` (bypass classifier gate), `-o, --output <json|text>` (default: text), `-f, --file <path>`.

If the task is for a Jira or Azure DevOps ticket, keep its key or link in the prompt. When the organization has ticket countermeasures turned on, the result also lists the open countermeasures from the threat model of that ticket, its epic or its parent. A Jira key in the current branch name works too, unless you pass `--repository-key`.

Text output returns the original prompt followed by the security requirements (or the prompt unchanged when there's nothing to add). JSON output includes `success`, `enrichment`, `gate_decision`, and `error` fields.
