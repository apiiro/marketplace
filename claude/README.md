# Apiiro Guardian for Claude Code

Apiiro Guardian brings your organization's Apiiro application security data into Claude Code. Ask about the risks in a repository, get a fix for a finding, look up what a repository contains (APIs, dependencies, sensitive data), scan code for secrets and vulnerable dependencies, add security requirements to a coding task, or build a threat model for a design.

The plugin contains skills only. It has no hooks and no MCP server, and it changes nothing on your machine when you install it.

## Prerequisites

- Access to your organization's Apiiro
- A signed-in `apiiro` command. `apiiro login` opens your browser and saves your Apiiro credentials on this machine until you run `apiiro logout`.

`apiiro` is a separate program. This plugin does not install or update it. If you don't have it, install it from the [Apiiro docs](https://github.com/apiiro/marketplace#installation).

## Skills

- `guardian-risks`: list and inspect the security risks Apiiro found in a repository, or change a risk's status, level, due date or tags and triage findings (asks before each change)
- `guardian-fix`: get remediation guidance for a risk and apply it, or queue an Apiiro AutoFix, which pushes a branch and can open a pull request (asks before it changes code or queues a fix)
- `guardian-inventory`: list a repository's APIs, dependencies, sensitive data and technologies, or change secret validity, SBOMs, advisories, applications, teams and repository monitoring in Apiiro (asks before each change)
- `guardian-scan`: scan code for secrets and vulnerable open-source dependencies, or diff-scan a branch; it can also record builds and deployments in Apiiro and update your organization's managed Semgrep rules
- `guardian-secure-prompt`: add Apiiro security requirements to a coding task
- `guardian-threat-model`: build a STRIDE threat model for a design or feature spec, save it in Apiiro, and create risks from it (asks before it saves or creates)
- `guardian-pqc`: report post-quantum cryptography readiness: crypto posture, quantum-vulnerable and weak usages, and migration targets. The full report is saved as an HTML file on your machine, in your home directory unless you name another path
- `guardian-query`: ask Apiiro Guardian security questions about a repository or your organization
- `guardian-api`: call an Apiiro REST API endpoint that no other skill covers, or change connectors, roles, role groups, findings and engagements in Apiiro (asks before each change)

## What runs, and where data goes

The skills run `apiiro` on your machine. It sends each request to your organization's Apiiro tenant with your Apiiro sign-in and the access of your Apiiro role. Depending on the request, that includes repository names or keys, risk identifiers, the full data of a risk you ask it to fix, your security questions, task or design text, ticket keys, the files you choose to scan (by default, the files changed in Git), and any SBOM, findings report or Semgrep rules archive you import. Results come back into your Claude Code session, or go to a file on your machine when you ask for an export. Depending on what you ask for, results can include your organization's contributors, users and audit-log entries.

The skills set `APIIRO_AUTO_UPDATE=off` so `apiiro` does not update itself while a skill runs. `apiiro` reports its version and that setting to your Apiiro tenant.

## Docs, privacy and support

- Sign-in and command reference: [github.com/apiiro/marketplace](https://github.com/apiiro/marketplace) and [docs.apiiro.com](https://docs.apiiro.com)
- Privacy: [Privacy & Telemetry](https://github.com/apiiro/marketplace#privacy--telemetry) and the [Apiiro Privacy Policy](https://apiiro.com/privacy-policy/)
- Support: [support.apiiro.com](https://support.apiiro.com). Do not post credentials, code or findings in public issues.
- License: MIT for this plugin. Use of `apiiro` is subject to the [Developer Tools EULA](https://github.com/apiiro/marketplace/blob/main/Apiiro%20Developer%20Tools%20EULA.pdf).
