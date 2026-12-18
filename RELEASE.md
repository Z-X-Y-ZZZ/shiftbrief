# ShiftBrief 0.2.0rc3 · pre-release (beta)

This isolated candidate addresses two distinct recovery failures found in
actual offline Chromium. Backups with equal names, sizes, timestamps and
summary fields can differ in a single owner. The import dialog now exposes
the selected snapshot as read-only text before replacement, and default
focus stays on Keep current. It does not determine which file is newer.

Importing into memory does not prove a usable disk copy remains. Open the retained JSON and compare its contents with the unchanged
imported brief, or export a fresh copy, open it and compare. The check is
yours; the app does not inspect the disk copy. Unsaved drafts still block such acknowledgement.
The browser can warn on normal close before the check; it cannot guarantee
recovery after a forced close, crash, or power loss. The app does not inspect or monitor a path
and does not claim to detect deletion. There is no autosave, sync, encryption, silent replacement, or file
schema change. Exported JSON and Markdown are plaintext: share them only
with the intended recipients.

Use [the replay and handoff guide](docs/recovery-rehearsal.md) for both real
browser reproductions. The checks were run in Linux Chromium (offline file://). Firefox, Safari,
mobile devices, hosted CI, and a real team deployment were not verified.
Treat this as an opt-in release candidate, not production incident storage.
