// Included after model.mjs in the generated, offline HTML.
let board = emptyBrief();
let backup = backupBaseline(board);
let previous = null;
let proposal = null;
let importTicket = 0;
let previewTrigger = null;
let overviewInvalid = false;
let editingTask = -1;
let editingEvent = -1;
const byId = id => document.getElementById(id);
const overview = byId('overview-form');
const taskForm = byId('task-form');
const eventForm = byId('event-form');
const notice = byId('notice');
const markdownField = byId('markdown');
const importInput = byId('import-file');
const replacement = byId('replacement');
const replacementFile = byId('replacement-file');
const replacementContent = byId('replacement-content');
const overviewFields = ['title', 'outgoing', 'health', 'situation', 'watch'];
const taskFields = ['task', 'owner', 'priority', 'status', 'due'];
const eventFields = ['at', 'label', 'note'];

function say(text, bad = false) {
  notice.textContent = text;
  notice.classList.toggle('error', bad);
  if (bad && notice.getBoundingClientRect().bottom < 0) notice.scrollIntoView({ block: 'nearest' });
}
function report(error) {
  say(error instanceof BriefError ? error.message : 'That operation did not complete. The brief is unchanged.', true);
}
function get(form, name) { return form.elements.namedItem(name).value; }
function set(form, name, value) { form.elements.namedItem(name).value = value; }
function node(tag, content, className) {
  const result = document.createElement(tag);
  if (content !== undefined) result.textContent = content;
  if (className !== undefined) result.className = className;
  return result;
}
function updateOverview() {
  for (const key of overviewFields) set(overview, key, board[key]);
}
function updateReview() {
  const check = readiness(board);
  byId('metric-pending').textContent = String(check.pending);
  byId('metric-blocked').textContent = String(check.blocked);
  byId('metric-events').textContent = String(check.events);
  byId('readiness-label').textContent = check.missing.length
    ? `${check.missing.length} item${check.missing.length === 1 ? '' : 's'} to review`
    : 'Required handoff details are present.';
  byId('readiness').replaceChildren(...check.missing.map(item => node('li', item)));
  const tag = byId('health-tag');
  tag.textContent = board.health;
  tag.classList.toggle('hot', board.health === 'investigating');
  markdownField.value = markdown(board);
}
function control(label, detail, callback) {
  const button = node('button', label);
  button.type = 'button';
  button.setAttribute('aria-label', label + ' ' + detail);
  button.addEventListener('click', callback);
  return button;
}
function editTask(index) {
  if (taskDraft() && !window.confirm('Discard the current follow-up edit?')) return;
  editingTask = index;
  for (const key of taskFields) set(taskForm, key, board.followups[index][key]);
  byId('task-submit').textContent = 'Save follow-up';
  byId('task-cancel').hidden = false;
  updateSafety();
  taskForm.elements.namedItem('task').focus();
}
function editEvent(index) {
  if (eventDraft() && !window.confirm('Discard the current timeline edit?')) return;
  editingEvent = index;
  const row = board.timeline[index];
  set(eventForm, 'at', row.at.slice(0, -1));
  set(eventForm, 'label', row.label);
  set(eventForm, 'note', row.note);
  byId('event-submit').textContent = 'Save event';
  byId('event-cancel').hidden = false;
  updateSafety();
  eventForm.elements.namedItem('label').focus();
}
function taskDraft() {
  return editingTask !== -1 || Boolean(get(taskForm, 'task').trim() || get(taskForm, 'owner').trim()
    || get(taskForm, 'due') || get(taskForm, 'priority') !== 'normal' || get(taskForm, 'status') !== 'open');
}
function eventDraft() {
  return editingEvent !== -1 || Boolean(get(eventForm, 'at') || get(eventForm, 'label').trim()
    || get(eventForm, 'note').trim());
}
function resetTask() {
  editingTask = -1;
  taskForm.reset();
  byId('task-submit').textContent = 'Add follow-up';
  byId('task-cancel').hidden = true;
}
function resetEvent() {
  editingEvent = -1;
  eventForm.reset();
  byId('event-submit').textContent = 'Add event';
  byId('event-cancel').hidden = true;
}
function changeArray(field, entries) {
  board = validate({ ...board, [field]: entries });
  render();
}
function renderTasks() {
  const filter = byId('task-filter').value;
  const output = board.followups.map((row, index) => ({ row, index }))
    .filter(({ row }) => filter === 'all' || (filter === 'done' ? row.status === 'done' : row.status !== 'done'))
    .sort((a, b) => Number(a.row.status === 'done') - Number(b.row.status === 'done')
                  || PRIORITY.indexOf(a.row.priority) - PRIORITY.indexOf(b.row.priority))
    .map(({ row, index }) => {
      const item = node('li', undefined, 'record');
      item.append(node('h3', row.task), node('p',
        `${row.priority.toUpperCase()} · ${row.status} · ${row.owner || 'Unassigned'}${row.due ? ' · Due ' + row.due : ''}`));
      const actions = node('div', undefined, 'record-buttons');
      actions.append(control('Edit', row.task, () => editTask(index)),
        control('Remove', row.task, () => {
          if (taskDraft()) { say('Save or cancel the current follow-up before removing another.', true); return; }
          if (!window.confirm('Remove this follow-up from the brief?')) return;
          changeArray('followups', board.followups.filter((_, i) => i !== index));
          taskForm.elements.namedItem('task').focus();
          say('Follow-up removed.');
        }));
      item.append(actions);
      return item;
    });
  byId('tasks').replaceChildren(...(output.length ? output : [node('li', 'No follow-ups in this view.', 'empty')]));
}
function renderEvents() {
  const output = board.timeline.map((row, index) => ({ row, index }))
    .sort((a, b) => a.row.at < b.row.at ? -1 : a.row.at > b.row.at ? 1 : 0)
    .map(({ row, index }) => {
      const item = node('li', undefined, 'record');
      item.append(node('p', row.at.replace('T', ' ').replace('Z', ' UTC')), node('h3', row.label));
      if (row.note) item.append(node('p', row.note));
      const actions = node('div', undefined, 'record-buttons');
      actions.append(control('Edit', row.label, () => editEvent(index)),
        control('Remove', row.label, () => {
          if (eventDraft()) { say('Save or cancel the current timeline edit before removing another.', true); return; }
          if (!window.confirm('Remove this event from the timeline?')) return;
          changeArray('timeline', board.timeline.filter((_, i) => i !== index));
          eventForm.elements.namedItem('label').focus();
          say('Timeline event removed.');
        }));
      item.append(actions);
      return item;
    });
  byId('events').replaceChildren(...(output.length ? output : [node('li', 'No timeline events yet.', 'empty')]));
}
function draftLabels() {
  const labels = [];
  if (overviewInvalid) labels.push('an incomplete overview edit');
  if (taskDraft()) labels.push('a follow-up draft');
  if (eventDraft()) labels.push('a timeline draft');
  return labels;
}
function updateSafety() {
  const drafts = draftLabels();
  const state = backupStatus(backup, board, drafts.length > 0);
  byId('save-state').textContent = state.matchesRequest && (state.changed || state.importedUnverified)
    ? 'Download requested; this JSON copy is not yet verified as saved.'
    : state.changed ? 'Current board has unverified changes.'
    : state.importedUnverified ? 'Imported snapshot only. Compare a retained copy with this brief, or export JSON before closing.'
    : 'No changes beyond the loaded or verified copy.';
  byId('draft-state').textContent = drafts.length
    ? 'Not included in a JSON export yet: ' + drafts.join(', ') + '.' : '';
  byId('undo-state').textContent = previous?.hasRisk
    ? 'The previous brief holds unverified work in this tab. Restore it before closing if you need it.' : '';
  byId('confirm-save').hidden = !state.canConfirm;
  byId('confirm-source').hidden = !state.canConfirmImported || state.matchesRequest;
  byId('undo-replacement').hidden = previous === null;
  byId('task-cancel').hidden = !taskDraft();
  byId('task-cancel').textContent = editingTask === -1 ? 'Clear follow-up draft' : 'Cancel follow-up edit';
  byId('event-cancel').hidden = !eventDraft();
  byId('event-cancel').textContent = editingEvent === -1 ? 'Clear timeline draft' : 'Cancel timeline edit';
}
function render() {
  renderTasks();
  renderEvents();
  updateReview();
  updateSafety();
}
function capture() {
  const raw = (form, names) => Object.fromEntries(names.map(key => [key, get(form, key)]));
  return {
    board: structuredClone(board), backup: { ...backup }, editingTask, editingEvent,
    overviewInvalid, overview: raw(overview, overviewFields),
    task: raw(taskForm, taskFields), event: raw(eventForm, eventFields),
    filter: byId('task-filter').value,
    hasRisk: backupStatus(backup, board, draftLabels().length > 0).hasRisk,
  };
}
function restore(snapshot) {
  board = snapshot.board;
  backup = snapshot.backup;
  overviewInvalid = snapshot.overviewInvalid;
  resetTask();
  resetEvent();
  editingTask = snapshot.editingTask;
  editingEvent = snapshot.editingEvent;
  for (const [key, value] of Object.entries(snapshot.overview)) set(overview, key, value);
  for (const [key, value] of Object.entries(snapshot.task)) set(taskForm, key, value);
  for (const [key, value] of Object.entries(snapshot.event)) set(eventForm, key, value);
  byId('task-submit').textContent = editingTask === -1 ? 'Add follow-up' : 'Save follow-up';
  byId('event-submit').textContent = editingEvent === -1 ? 'Add event' : 'Save event';
  byId('task-filter').value = snapshot.filter;
}
function stage(next, source, restoreFrom = null, trigger = document.activeElement, fromFile = false) {
  const data = validate(next);
  proposal = { data, source, restoreFrom, fromFile };
  previewTrigger = trigger;
  replacementFile.open = false;
  replacementFile.hidden = !fromFile;
  replacementContent.textContent = fromFile ? exportBrief(data) : '';
  const nextReady = readiness(data);
  const title = data.title || 'Untitled brief';
  const current = board.title || 'Untitled brief';
  const outgoing = brief => fromFile ? ' · Outgoing: ' + (brief.outgoing || 'not specified') : '';
  byId('replacement-summary').textContent =
    `${source}: “${title}”${outgoing(data)} · ${nextReady.pending} outstanding follow-up(s), ${nextReady.events} timeline event(s). Current: “${current}”${outgoing(board)}.`;
  const drafts = draftLabels();
  const flags = [];
  if (fromFile && exportBrief(board) !== exportBrief(emptyBrief())) {
    const changed = [];
    if (overviewFields.some(key => board[key] !== data[key])) changed.push('overview');
    if (JSON.stringify(board.followups) !== JSON.stringify(data.followups)) changed.push('follow-ups');
    if (JSON.stringify(board.timeline) !== JSON.stringify(data.timeline)) changed.push('timeline');
    if (changed.length) flags.push('This JSON differs from the current brief. ShiftBrief cannot tell which copy is newer. Changed sections: ' + changed.join(', ') + '.');
  }
  if (backupStatus(backup, board).changed) flags.push('The current board has unverified changes.');
  if (backup.importedUnverified) flags.push('The current imported snapshot has no checked retained copy. Keep it and export JSON if you need to preserve it.');
  if (drafts.length) flags.push('The current board has ' + drafts.join(', ') + '.');
  if (previous && !restoreFrom) flags.push('Replacing again will discard the older recovery copy.');
  byId('replacement-risk').textContent = flags.join(' ') || 'The current brief stays as-is until you confirm.';
  byId('replacement-confirm').textContent = restoreFrom ? 'Restore this brief' : 'Replace brief';
  if (!replacement.open) replacement.showModal();
  byId('replacement-cancel').focus();
}
function closePreview() {
  const trigger = previewTrigger;
  proposal = null;
  previewTrigger = null;
  replacementFile.open = false;
  replacementContent.textContent = '';
  replacementFile.hidden = true;
  replacement.close();
  if (trigger?.isConnected && !trigger.hidden) trigger.focus();
}
function keepCurrent() {
  closePreview();
  say('Current brief kept.');
}
function applyReplacement() {
  if (!proposal) return;
  const { data, source, restoreFrom, fromFile } = proposal;
  const former = capture();
  closePreview();
  if (restoreFrom) {
    restore(restoreFrom);
  } else {
    board = data;
    backup = backupBaseline(data, fromFile && exportBrief(data) !== exportBrief(emptyBrief()));
    overviewInvalid = false;
    resetTask();
    resetEvent();
    byId('task-filter').value = 'all';
    updateOverview();
  }
  previous = former;
  render();
  say(restoreFrom ? 'Previous brief and its editor drafts restored.' : source + ' opened. Previous brief can be restored in this tab.');
}
replacement.addEventListener('cancel', event => {
  event.preventDefault();
  keepCurrent();
});
byId('replacement-cancel').addEventListener('click', keepCurrent);
byId('replacement-confirm').addEventListener('click', applyReplacement);

function overviewValue() {
  const next = { ...board };
  for (const key of overviewFields) next[key] = get(overview, key);
  return validate(next);
}
function canExport() {
  try { board = overviewValue(); overviewInvalid = false; }
  catch (error) { overviewInvalid = true; updateSafety(); report(error); return false; }
  if (taskDraft() || eventDraft()) {
    say('Save or cancel the unfinished follow-up or timeline edit before exporting.', true);
    return false;
  }
  return true;
}
function download(text, ext, mime) {
  const slug = board.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'shiftbrief';
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = node('a');
  anchor.href = url;
  anchor.download = slug + '.' + ext;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

overview.addEventListener('submit', event => event.preventDefault());
overview.addEventListener('input', () => {
  try {
    board = overviewValue();
    overviewInvalid = false;
    updateReview();
  } catch (error) { overviewInvalid = true; report(error); }
  updateSafety();
});
taskForm.addEventListener('input', updateSafety);
eventForm.addEventListener('input', updateSafety);
taskForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const row = Object.fromEntries(taskFields.map(key => [key, get(taskForm, key)]));
    const tasks = [...board.followups];
    if (editingTask === -1) tasks.push(row);
    else tasks[editingTask] = row;
    changeArray('followups', tasks);
    resetTask();
    byId('task-filter').value = 'all';
    renderTasks();
    updateSafety();
    taskForm.elements.namedItem('task').focus();
    say('Follow-up saved to the brief.');
  } catch (error) { report(error); }
});
eventForm.addEventListener('submit', event => {
  event.preventDefault();
  try {
    const row = { at: get(eventForm, 'at') + 'Z', label: get(eventForm, 'label'), note: get(eventForm, 'note') };
    const events = [...board.timeline];
    if (editingEvent === -1) events.push(row);
    else events[editingEvent] = row;
    changeArray('timeline', events);
    resetEvent();
    updateSafety();
    eventForm.elements.namedItem('at').focus();
    say('Timeline event saved to the brief.');
  } catch (error) { report(error); }
});
byId('task-cancel').addEventListener('click', () => {
  resetTask(); updateSafety(); taskForm.elements.namedItem('task').focus(); say('Follow-up draft cleared.');
});
byId('event-cancel').addEventListener('click', () => {
  resetEvent(); updateSafety(); eventForm.elements.namedItem('at').focus(); say('Timeline draft cleared.');
});
byId('task-filter').addEventListener('change', renderTasks);
byId('load-demo').addEventListener('click', () => {
  importTicket++;
  stage(REHEARSAL, 'Rehearsal');
});
byId('new-brief').addEventListener('click', () => {
  importTicket++;
  stage(emptyBrief(), 'New blank brief');
});
byId('undo-replacement').addEventListener('click', () => {
  importTicket++;
  if (previous) stage(previous.board, 'Restore point', previous);
});
byId('import-open').addEventListener('click', () => { importTicket++; importInput.click(); });
importInput.addEventListener('change', async () => {
  const ticket = ++importTicket;
  const file = importInput.files?.[0];
  importInput.value = '';
  if (!file) return;
  try {
    if (file.size > FILE_LIMIT) throw new BriefError('Choose a JSON file no larger than 2 MiB.');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    if (ticket === importTicket) stage(importBrief(text), 'JSON file ' + file.name, null, byId('import-open'), true);
  } catch (error) {
    if (ticket === importTicket) report(error);
  }
});
byId('export-json').addEventListener('click', () => {
  if (!canExport()) return;
  download(exportBrief(board), 'json', 'application/json');
  backup = requestBackup(backup, board);
  updateSafety();
  say('JSON download requested. Open the downloaded file and check that its contents match the current brief before marking it saved.');
});
byId('confirm-save').addEventListener('click', () => {
  try {
    backup = confirmBackup(backup, board, draftLabels().length > 0);
    updateSafety();
    say('Current JSON copy marked verified by you. ShiftBrief does not monitor the file.');
  } catch (error) { report(error); }
});
byId('confirm-source').addEventListener('click', () => {
  try {
    backup = confirmImportedCopy(backup, board, draftLabels().length > 0);
    updateSafety();
    say('Matching retained JSON marked verified by you. ShiftBrief does not monitor the file.');
  } catch (error) { report(error); }
});
byId('save-md').addEventListener('click', () => {
  if (!canExport()) return;
  download(markdown(board), 'md', 'text/markdown');
  say('Markdown download requested.');
});
byId('copy-md').addEventListener('click', async () => {
  if (!canExport()) return;
  try {
    await navigator.clipboard.writeText(markdown(board));
    say('Markdown copied.');
  } catch {
    markdownField.focus();
    markdownField.select();
    say('Preview selected. Use your usual copy shortcut or download the Markdown file.');
  }
});
window.addEventListener('beforeunload', event => {
  const current = backupStatus(backup, board, draftLabels().length > 0);
  if (current.hasRisk || current.importedUnverified || previous?.hasRisk) {
    event.preventDefault();
    event.returnValue = '';
  }
});
updateOverview();
render();
