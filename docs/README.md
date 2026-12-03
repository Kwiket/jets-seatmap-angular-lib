# Docs map

Rules:

- One owner doc per fact. Other docs link to it, never copy it.
- A new doc gets a row in this table.

| Doc | What it is / when to read it |
|---|---|
| [`README.md`](../README.md) | Repo page: install, integration, inputs and outputs, testing, CI. Start here. |
| [`projects/seatmap-lib/README.md`](../projects/seatmap-lib/README.md) | Library README shipped to npm: full API reference, colour themes, accessibility. |
| [`AGENTS.md`](../AGENTS.md) | Rules for coding agents. Read before any change. |
| [`CLAUDE.md`](../CLAUDE.md) | Agent entry file; it only loads `AGENTS.md`. |
| [`docs/CONTRIBUTING.md`](CONTRIBUTING.md) | How to contribute: setup, branch, checks, commits, PRs. |
| [`docs/changelog/`](changelog/README.md) | Change history, one short file per PR. Read the README before adding an entry. |
| [`CHANGELOG.md`](../CHANGELOG.md) | Pointer to `docs/changelog/` and GitHub Releases. |
| [`docs/ACR.md`](ACR.md) | Accessibility Conformance Report (WCAG 2.2 A + AA) for the widget. |
| [`SECURITY.md`](../SECURITY.md) | How to report a security issue. |
| [`INSTRUCTIONS_FOR_ADMIN.md`](../INSTRUCTIONS_FOR_ADMIN.md) | npm publishing checklist for repo admins. |
| `projects/seatmap-demo/e2e/*/README.md` | One per Playwright suite: what the suite checks. Read when changing that suite. |
| [`.claude/skills/verify-screenshots/`](../.claude/skills/verify-screenshots/SKILL.md) | Agent skill: check that e2e screenshots show the intended config change. |
| [`LICENSE`](../LICENSE) | Apache License 2.0. |
