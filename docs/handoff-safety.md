# ShiftBrief 0.2.0rc1: handoff safety evidence

The RC preserves the same `shiftbrief/v1` JSON file format. It changes how
the page replaces and considers a brief saved, without adding a service,
credentials, network requests, or automatic browser storage.

## Reproduced and verified

On Linux / Node 24.24.0 / Chromium 158.0.8127.0 with the browser context
offline, the previous version allowed this actual sequence:

1. Type an edit in a loaded example.
2. Request a JSON download; the browser rejects the file.
3. Close the tab. **No unsaved alert appeared.**

With the RC, the same rejected download leaves the current changes marked
unverified, and Chromium showed a close-tab warning even when no further
edit occurred. A successful download likewise stays unverified until the
user opens the retained file, checks that its contents match the current
brief, and clicks **I verified the JSON copy**. A filename or existence
check is not content verification. Changing the brief afterwards
invalidates the older acknowledgement opportunity.

Tests also checked:

- A valid incoming JSON displays its name and review information before
  any replacement. Escape preserves the current brief. Enter with the
  default focus also preserves it.
- Replacement preserves one previous board in memory. Restoring it recovers
  the actual filled follow-up and timeline editors, not only saved records.
- An unfinished editor cannot be silently omitted from a JSON export.
- The tool warns before a further replacement discards the older restore point.
- A real JSON download reopened in a separate page with the expected
  owner, blocked status, and UTC event. The offline run made no HTTP or
  HTTPS requests. The review dialog fit at a 360-pixel viewport.

Run `npm test` and `npm run test:browser` using the README's Playwright
setup. To reproduce the old behavior separately after installing the
test browser, run:

```sh
node examples/verify-legacy-loss.cjs /path/to/shiftbrief-0.1.0/shiftbrief.html
```

## Remaining limits

The program cannot prove that a download was retained on disk. Verification
is a user acknowledgement for the current saved content, not a filesystem
check. The restore point exists only while this specific tab stays open. Forced
closure, a crash, or power loss can close it without a prompt.
One further confirmed replacement can overwrite the older restore point.
Browsers may suppress close warnings, especially for hard shutdowns, no
user interaction, or mobile lifecycle changes. Save and confirm a JSON
file before relying on recovery; no Firefox or Safari run was performed
for this candidate.
