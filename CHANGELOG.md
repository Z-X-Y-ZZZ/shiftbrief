# Changelog

## 0.2.0rc3

- Inspect the actual selected JSON snapshot before confirming an import.
- Treat imported memory as separate from a retained backup; an unchanged
  import can be acknowledged by checking the retained matching file, or
  it can be exported and acknowledged with the existing manual workflow.
- Explain after export that the retained JSON must match the current brief,
  rather than merely existing on disk. The UI acknowledgement is not file monitoring.
- Replay both recovery interactions on offline HTML.

## 0.2.0rc2

- Show outgoing shifts on file-import previews, and identify sections that
  differ when replacing an existing brief. Do not guess which copy is newer.
- Say that tabs do not sync and a refresh or reopen starts blank.
- Exercise cancel, restore, verified downloads, and reload/close in two
  offline tabs with different backups sharing the same filename and title.

## 0.2.0rc1

- Require a preview and explicit confirmation before imports, new briefs,
  rehearsal loading, and single-step restoration.
- Restore one in-memory previous board including open editors.
- Treat JSON downloads as requests; only acknowledge a saved copy matching
  the current board, and don't omit active editor drafts.
- Verify the reproduced legacy blocked-download loss and the corrected
  browser warning behavior.

## 0.1.0

- Document a local shift with a UTC timeline and owner-tracked follow-ups.
- Export editable JSON and shareable Markdown using a single offline HTML file.
