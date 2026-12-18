# ShiftBrief

**Release candidate (beta):** verified with Linux Chromium. Firefox, Safari, mobile devices and real team deployments have not been verified.

[Two-shift rehearsal / 双班交接演练](docs/two-shift-rehearsal.md) · [Offline recovery / 离线恢复](docs/recovery-rehearsal.md)

**Turn the last shift's notes into a handoff the next shift can act on.**

ShiftBrief is a single offline HTML file. Record the situation and the next
check, put evidence on a UTC timeline, and give outstanding work an owner.
Download a Markdown summary for your team and a JSON copy that the incoming
shift can reopen. No account, web server, install, or automatic upload.

[简体中文](docs/zh-CN.md) · [Data format](docs/contract.md) · [Release notes](RELEASE.md)

## A five-minute rehearsal

1. Open **`shiftbrief.html`** from the downloaded release in a modern browser.
2. Select **Load rehearsal**, review the next brief and confirm **Replace brief**.
   A delayed billing export is being monitored, but
   the check after the next export has nobody assigned to it.
3. Edit **Confirm the next billing export lands**. Assign **Riley**, mark it
   **Blocked**, and save. The owner reminder disappears; the blocker stays
   visible. Add a UTC timeline event so the next shift knows when Riley took over.
4. Select **Download .md** to get the handoff text. Select **Export JSON** to keep
   the editable source. Open the actual downloaded JSON and compare its
   contents with the current brief, including Riley and the UTC event. Only
   after confirming they match, click **I verified the JSON copy**. Open a fresh copy of the HTML file, import
   and confirm replacement, then verify Riley and the UTC event are still there.

The demo is fictitious. You can also import `examples/rehearsal.json`.
A valid import is previewed before it replaces the current brief. An invalid
import leaves the active brief untouched. You can keep the current brief,
or explicitly replace it and retain one previous state in this tab.

## Use the handoff effectively

- **Current situation** is what the next shift needs to accept as the starting
  point. Use the watch field for a concrete signal, time or escalation threshold.
- **Outstanding and blocked** are counts, not approvals. Assign each open item
  an accountable person or role. Mark completed items done to move them out
  of the outstanding section of the Markdown.
- **Timeline** uses minute-precision UTC. The date/time field is labelled UTC;
  don't type local wall time unless it matches UTC.
- **Markdown** is the shareable draft, not an editable backup. JSON is the
  editable source. Browser clipboard availability varies; .md download is
  always available through the app in browsers permitting local downloads.

## Avoid losing work during a handoff

- The board doesn't infer that a download succeeded. Open the retained JSON file
  and check that its contents match the current brief before marking it
  saved. A matching filename, location or date is not enough. A download for older content does not
  let you mark more recent edits saved.
- Loading JSON opens a snapshot, not a verified backup. If the brief is
  unchanged and has no open drafts, you can open the retained file and
  compare its contents before clicking
  **I checked the retained JSON matches this brief**. If the file is gone,
  or the brief changed, export and verify this version instead.
- The replacement preview names both briefs and flags any unverified changes
  and open follow-up or timeline drafts. Its default focused action keeps
  the current brief; Escape cancels the preview.
- **Restore previous brief** recovers one in-memory snapshot, including
  filled editor fields that weren't submitted. Replacing again can discard
  the older recovery point. Browser-native incomplete date controls may not
  expose their partial value. Undo is not a backup across tabs or reloads.
- The close warning is a best effort, not a guarantee for forced closes,
  crashes, power loss, or browser policies. The tab has no autosave or crash
  recovery. Keep a checked JSON copy and reopen it manually in a new session.

[Verified reproduction and browser boundaries](docs/handoff-safety.md).

## Data and limits

There is no server, sync, account, autosave, encryption, or scheduled
notification. A session lives in browser memory. Keep the JSON file if you
want the brief back after closing the tab. Exported files contain the text
you entered and aren't encrypted by ShiftBrief. Only share them with the
intended recipients. Review summaries before sending them; a green
completeness check does not mean an incident is resolved.

The app is made for asynchronous handoffs. It does not replace a multi-user
incident system or keep a permanent audit trail. See
[the v1 data contract](docs/contract.md) for import limits and export rules.

## Develop from the source

Node.js 22+ is required **only** for the build and tests, not normal use.

```sh
npm run build
npm test
```

For browser end-to-end tests, the CI workflow installs Playwright and its
headless Chromium separately:

```sh
npm install --no-save --package-lock=false playwright@1.62.1
npx playwright install --only-shell chromium
npm run test:browser
```

On Linux you may need the OS dependencies described by the Playwright
installer. Tests can use an existing Chromium executable through
`CHROMIUM_PATH`. The rebuild needs no network and should leave the
checked-in HTML unchanged.

[MIT License](LICENSE) · [Contributing](CONTRIBUTING.md)
