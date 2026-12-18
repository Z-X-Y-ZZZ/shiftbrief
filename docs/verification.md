# Pre-release verification scope

The release candidate is exercised with a local `file://` page in Linux
Chromium. Normal use has no network or install requirements. Reproducing
the browser tests requires a local test browser and Playwright, as described
in [the README](../README.md). No Windows/macOS browser, Firefox, Safari,
mobile device, GitHub-hosted workflow or real team's data was certified.

- Source tests check the data format, rejection of invalid data, markdown
  output, backup status, editor drafts, and the distinction between opened
  snapshots and retained copies.
- Browser tests cover the actual chooser and downloads, draft/undo behavior,
  same-name previews, and close warnings in a browser that allows them.
- Use [offline recovery](recovery-rehearsal.md) for the separate two-copy
  and missing-original replays. Use [the two-shift rehearsal](two-shift-rehearsal.md)
  for the older end-to-end workflow that still applies. The sample data are
  fictitious. Historical private logs are not included.

The app cannot inspect a retained file after export, prove that storage
persisted, or recover a closed memory-only session. Treat the current release
as a beta/RC, not an audit trail or a backup service.
