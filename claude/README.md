# Apiiro Guardian for Claude Code

Apiiro Guardian brings your organization's Apiiro application security data into Claude Code. Ask about the risks in a repository, get a fix for a finding, look up what a repository contains (APIs, dependencies, sensitive data), scan code for secrets and vulnerable dependencies, add security requirements to a coding task, or build a threat model for a design.

The plugin contains skills only. It has no hooks and no MCP server, and it changes nothing on your machine when you install it.

## Skills

- `guardian-risks`: list and inspect the security risks Apiiro found in a repository
- `guardian-fix`: get remediation guidance for a risk and apply it, or queue an Apiiro AutoFix (asks before it changes code or queues a fix)
- `guardian-inventory`: list a repository's APIs, dependencies, sensitive data and technologies
- `guardian-scan`: scan code for secrets and vulnerable open-source dependencies, or diff-scan a branch
- `guardian-secure-prompt`: add Apiiro security requirements to a coding task
- `guardian-threat-model`: build a STRIDE threat model for a design or feature spec
- `guardian-pqc`: report post-quantum cryptography readiness: crypto posture, quantum-vulnerable and weak usages, and migration targets
- `guardian-query`: ask Apiiro Guardian security questions about a repository or your organization
- `guardian-api`: call an Apiiro REST API endpoint that no other skill covers
- `guardian-setup`: check that the Apiiro CLI is installed, sign in, and offer the optional extras below

## What runs, and where data goes

The skills run the Apiiro CLI (`apiiro`) on your machine. The CLI sends each request to your organization's Apiiro tenant with your Apiiro sign-in and the access of your Apiiro role. Depending on the request, that includes repository names or keys, risk identifiers, task or design text, and the files you choose to scan. Results come back into your Claude Code session.

## What setup changes on your machine

The `guardian-setup` skill tells you what each step changes and asks before it runs it. You can decline any step. If the Apiiro CLI is missing, setup asks you to install it from the install docs below; it does not install it for you.

- Sign in with `apiiro login`, which opens your browser and saves your Apiiro credentials on this machine until you run `apiiro logout`.
- Update the CLI with `apiiro update`.
- Install the optional prevention hooks into your coding agents (secure-prompt enrichment and commit scanning). The hooks send your prompts, the files a commit scan checks, and commit details to your Apiiro tenant; see Privacy below. In Claude Code this adds the Apiiro marketplace and enables the Apiiro prevention plugins in your Claude Code settings. It shows a dry run first, and `apiiro uninstall` removes it again.
- Add an Apiiro shield to your Claude Code status line. This writes a small script into your Claude Code folder (or appends to your existing status line script, after a backup) and edits your Claude Code settings.

## Automatic CLI updates

The Apiiro CLI does not ask before it updates. Once installed and signed in, it keeps itself on the version your organization selects in Apiiro. Most `apiiro` commands, including the ones every skill here runs, can download that version and refresh the installed prevention hooks, restoring any hook entry that is missing or outdated. This applies to whichever skill you use, with or without running setup first.

To turn automatic updates off for your account on this machine, run `apiiro update --disable` before using the skills; `apiiro update --enable` turns them back on. To remove the skills and hooks the CLI installed, run `apiiro uninstall`. Add `--remove-binary` to also remove a CLI that the install script installed; for a Homebrew or npm install, it prints the command to run instead.

## Install docs, privacy and support

- Install, sign-in and command reference: [github.com/apiiro/marketplace](https://github.com/apiiro/marketplace#installation) and [docs.apiiro.com](https://docs.apiiro.com)
- Privacy: [Privacy & Telemetry](https://github.com/apiiro/marketplace#privacy--telemetry) and the [Apiiro Privacy Policy](https://apiiro.com/privacy-policy/)
- Support: [support.apiiro.com](https://support.apiiro.com). Do not post credentials, code or findings in public issues.
- License: MIT for this plugin. Use of the Apiiro CLI is subject to the [Developer Tools EULA](https://github.com/apiiro/marketplace/blob/main/Apiiro%20Developer%20Tools%20EULA.pdf).
