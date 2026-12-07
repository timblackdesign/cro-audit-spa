---
name: project-cli-roadmap
description: CLI feature ideas discussed for the triage CLI, to be built after MVP
metadata:
  type: project
---

CLI feature backlog (discussed 2026-12-04, not yet built):

- **Direct SPA link on sync** — blocked by SPA not supporting deep linking to individual audits (`/#` only). Requires adding audit-level routing to SPA first. [[build-progress]]
- **`triage push [audit-dir]`** — manually push a past local audit that wasn't synced (network down, key not set, etc.)
- **`triage ls --remote`** — fetch and display audit list from `GET /api/audits` in the terminal. Requires building that GET endpoint.
- **Resume prompt** — after audit completes, ask "Open in triage app? (y/n)" and launch browser. Blocked by deep linking.
- **`triage continue`** — pick up remaining manual checks from CLI interactively.
- **Revenue/pricing summary in terminal** — requires client revenue data the CLI doesn't collect yet.

- **Theme-aware audit + agent fix** — if CLI detects a Shopify theme directory (`config/settings_schema.json` or `sections/`), read relevant theme files alongside the live audit. Each failed check gains `themeFile` + `themeSetting` pointing to exactly where the fix lives. Options: (a) print a ready-to-paste Claude Code prompt per failing check, or (b) launch a Claude Code subagent that makes the edit and shows a diff before applying. Biggest effort: per-check theme file mapping for all 60 items — one-time authoring job. AI part is straightforward once mapping exists.

**Why:** these improve the dev workflow so they can do more without leaving the terminal.
**How to apply:** revisit when SPA is being rebuilt as Laravel app — deep linking is easier there, and the API layer will be more stable. Theme-aware audit is a strong differentiator and worth prototyping independently.
