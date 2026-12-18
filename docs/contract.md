# ShiftBrief v1 file contract

`examples/rehearsal.json` is a complete, importable example. Save a **JSON**
copy for editing; Markdown is deliberately a one-way summary.

| Field | Type and meaning |
| --- | --- |
| `schema` | Exactly `shiftbrief/v1` |
| `title`, `outgoing` | Brief title (100 characters) and outgoing owner or shift (80) |
| `health` | `investigating`, `monitoring`, or `stable` |
| `situation`, `watch` | Current state and next-shift signal or action, each up to 2,000 characters |
| `timeline` | Up to 120 entries; `at` is a real `YYYY-MM-DDTHH:MMZ` UTC minute, `label` is required (140), `note` is optional (1,000) |
| `followups` | Up to 120 entries; `task` is required (180), `owner` may be blank (80), `priority` is `urgent`, `normal`, or `low`, `status` is `open`, `blocked`, or `done`, `due` is a real ISO date or blank |

All named fields must be present. Unused optional text uses an empty string;
unexpected fields are rejected. File inputs must be UTF-8 JSON of at most
2 MiB. Validation rejects these errors before replacing an open brief.
Leading/trailing whitespace is trimmed and multiline text is normalized to
LF. Timestamps are explicit UTC; a due date is a calendar date, not an
automation or timestamp.

A replacement is staged and explicitly confirmed even for a valid JSON
file. A previous in-memory snapshot is not appended to exported JSON.
The original `shiftbrief/v1` JSON shape is unchanged, so drafts saved
using the earlier release can be reopened. The verified save state tracks
a matching version of the current brief in this one tab. It does not claim
to validate the location or existence of your downloaded file for you.

The readiness list asks for a title, outgoing owner, current situation,
watch instructions, at least one event, and names on all open/blocked work.
It is advisory and does not block exports. A task or event still being
edited must be saved or canceled before exporting.

Markdown lists outstanding items in priority order and timeline rows by
UTC time. Completed work is separate. Free-text markup delimiters are
escaped, rather than interpreted as trusted HTML or formatting. Review the
result in the app where you share it, especially if that app auto-links
plain text. No import or export calls a server.
