import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BriefError, emptyBrief, validate, importBrief, exportBrief, readiness, markdown, backupBaseline, requestBackup, backupStatus, confirmBackup, confirmImportedCopy } from '../src/model.mjs';

const sample = () => JSON.parse(readFileSync(new URL('../examples/rehearsal.json', import.meta.url), 'utf8'));
const task = (overrides = {}) => ({ task: 'Check file arrival', owner: '', priority: 'normal',
  status: 'open', due: '', ...overrides });

test('rehearsal has a real handoff blocker: the urgent owner is missing', () => {
  const r = readiness(sample());
  assert.equal(r.pending, 1);
  assert.equal(r.events, 2);
  assert.deepEqual(r.missing, ['Assign an owner to 1 outstanding item.']);
});

test('complete brief becomes ready once an owner is assigned, without closing the item', () => {
  const b = sample();
  b.followups[0].owner = 'Riley';
  const r = readiness(b);
  assert.equal(r.pending, 1);
  assert.equal(r.unowned, 0);
  assert.deepEqual(r.missing, []);
});

test('blocked and unassigned are independent; completed unowned tasks are ignored', () => {
  const b = sample();
  b.followups = [task({ status: 'blocked', owner: 'Riley' }), task({ status: 'done' })];
  const r = readiness(b);
  assert.equal(r.blocked, 1);
  assert.equal(r.pending, 1);
  assert.equal(r.unowned, 0);
});

test('a new brief enumerates the fields still needed for handoff', () => {
  assert.equal(readiness(emptyBrief()).missing.length, 5);
  assert.match(markdown(emptyBrief()), /Untitled handoff/);
});

test('round-trip normalizes CRLF and whitespace but not content', () => {
  const b = sample();
  b.situation = '  café ☕\r\nStill monitoring.  ';
  const after = importBrief('\uFEFF' + exportBrief(b));
  assert.equal(after.situation, 'café ☕\nStill monitoring.');
  assert.equal(exportBrief(after), exportBrief(b));
  assert.notStrictEqual(after, b);
});

test('import rejects malformed, unknown-version, oversized and unexpected fields', () => {
  for (const raw of ['{}', '[]', '{', JSON.stringify({ ...sample(), schema: 'shiftbrief/v2' }),
                    JSON.stringify({ ...sample(), extra: true }), 'x'.repeat(2_097_153)]) {
    assert.throws(() => importBrief(raw), BriefError);
  }
});

test('validation rejects invisible controls and blank required task details', () => {
  assert.throws(() => validate({ ...sample(), title: 'test\x01status' }), BriefError);
  assert.throws(() => validate({ ...sample(), followups: [task({ task: '   ' })] }), BriefError);
  assert.throws(() => validate({ ...sample(), followups: [task({ status: 'hidden' })] }), BriefError);
  assert.throws(() => validate({ ...sample(), followups: Array.from({length: 121}, () => task()) }), BriefError);
});

test('UTC time and due date require real calendar values and exact forms', () => {
  for (const x of ['2025-02-29T10:00Z', '2025-09-04T24:00Z', '2024-02-29T10:00+00:00',
    '2025-09-04T18:60Z', '2025-09-04T20:00Z\n']) {
    assert.throws(() => validate({ ...sample(), timeline: [{ label: 'Label', at: x, note: '' }] }));
  }
  assert.equal(validate({ ...sample(), followups: [task({ due: '2024-02-29' })] }).followups[0].due, '2024-02-29');
});

test('Markdown carries owners, priorities and sorted timeline, without reordering the model', () => {
  const b = sample();
  b.timeline.reverse();
  b.followups = [task({ task: 'Low task', priority: 'low' }),
                 task({ task: 'Urgent task', owner: 'Riley', priority: 'urgent', status: 'blocked' })];
  const out = markdown(b);
  assert.ok(out.indexOf('Urgent task') < out.indexOf('Low task'));
  assert.ok(out.indexOf('17:48Z') < out.indexOf('18:06Z'));
  assert.match(out, /URGENT · blocked.*Owner: Riley/);
  assert.match(out, /Owner: UNASSIGNED/);
  assert.equal(b.timeline[0].at, '2025-09-04T18:06Z');
});

test('free text does not become active HTML or Markdown list/link syntax', () => {
  const b = sample();
  b.situation = "<img src=x>\n- [Link](javascript:bad) 'quote'";
  const out = markdown(b);
  assert.doesNotMatch(out, /<img/);
  assert.ok(out.includes('&lt;img src=x&gt;'));
  assert.ok(out.includes('\\- \\[Link\\]'));
  assert.ok(out.includes('&#39;quote&#39;'));
});

test('completed follow-up details appear in a separate section', () => {
  assert.match(markdown(sample()), /## Completed follow-ups\n\n- Record the alert and retry in the exercise log \(Quinn\)/);
});

test('asking the browser to download is not proof the changed brief was saved', () => {
  const initial = sample();
  const changed = { ...initial, title: 'Owner verified export' };
  const state = requestBackup(backupBaseline(initial), changed);
  assert.deepEqual(backupStatus(state, changed), {
    changed: true, matchesRequest: true, hasDrafts: false, canConfirm: true, hasRisk: true,
    importedUnverified: false, canConfirmImported: false,
  });
  assert.equal(backupStatus(confirmBackup(state, changed), changed).hasRisk, false);
});

test('an older download cannot verify new edits', () => {
  const initial = sample();
  const earlier = { ...initial, title: 'Earlier' };
  const latest = { ...earlier, title: 'Latest' };
  const state = requestBackup(backupBaseline(initial), earlier);
  assert.equal(backupStatus(state, latest).canConfirm, false);
  assert.throws(() => confirmBackup(state, latest), BriefError);
});

test('a pending editor draft remains at risk even when the saved board is unchanged', () => {
  const b = sample();
  const start = requestBackup(backupBaseline(b), b);
  assert.equal(backupStatus(start, b, true).changed, false);
  assert.equal(backupStatus(start, b, true).hasRisk, true);
  assert.throws(() => confirmBackup(start, b, true), BriefError);
});


test('reading a source file is not attesting a retained copy', () => {
  const b = sample();
  const loaded = backupBaseline(b, true);
  assert.equal(backupStatus(loaded, b).importedUnverified, true);
  assert.equal(backupStatus(loaded, b).canConfirmImported, true);
  assert.equal(backupStatus(loaded, b, true).canConfirmImported, false);
  assert.throws(() => confirmImportedCopy(loaded, b, true), BriefError);
  assert.throws(() => confirmImportedCopy(loaded, {...b, title:'Changed board'}), BriefError);
  assert.equal(backupStatus(confirmImportedCopy(loaded,b), b).importedUnverified, false);
  assert.equal(backupStatus(confirmBackup(requestBackup(loaded,b),b), b).importedUnverified, false);
});
