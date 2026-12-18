const SCHEMA = 'shiftbrief/v1';
const FILE_LIMIT = 2 * 1024 * 1024;
const RECORD_LIMIT = 120;
const FIELD_LIMITS = {
  title: 100, outgoing: 80, situation: 2000, watch: 2000,
  label: 140, note: 1000, task: 180, owner: 80,
};
const HEALTH = ['investigating', 'monitoring', 'stable'];
const PRIORITY = ['urgent', 'normal', 'low'];
const STATES = ['open', 'blocked', 'done'];

class BriefError extends Error {
  constructor(message) {
    super(message);
    this.name = 'BriefError';
  }
}

function emptyBrief() {
  return {
    schema: SCHEMA, title: '', outgoing: '', health: 'monitoring', situation: '', watch: '',
    timeline: [], followups: [],
  };
}

function objectOf(input, label, keys) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
      || Object.keys(input).length !== keys.length
      || !keys.every(key => Object.hasOwn(input, key))) {
    throw new BriefError(`${label} has fields that do not match the v1 format.`);
  }
}
function field(input, key, label, required = false) {
  const value = input[key];
  if (typeof value !== 'string' || value.length > FIELD_LIMITS[key]
      || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value)
      || (required && !value.trim())) {
    throw new BriefError(`${label}: ${key} ${required ? 'is required and ' : ''}must be text up to ${FIELD_LIMITS[key]} characters.`);
  }
  return value.replace(/\r\n?/g, '\n').trim();
}
function choice(value, options, label) {
  if (!options.includes(value)) throw new BriefError(`${label} must be ${options.join(', ')}.`);
  return value;
}
function isDate(value) {
  if (typeof value !== 'string' || value.length !== 10 || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value) || value.startsWith('0000')) {
    return false;
  }
  const ms = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}
function isUtc(value) {
  return typeof value === 'string' && value.length === 17 && /^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}Z$/.test(value)
    && isDate(value.slice(0, 10)) && Number(value.slice(11, 13)) < 24 && Number(value.slice(14, 16)) < 60;
}
function arrayBelow(value, label) {
  if (!Array.isArray(value) || value.length > RECORD_LIMIT) {
    throw new BriefError(`${label} must be a list of at most ${RECORD_LIMIT} records.`);
  }
  return value;
}

function validate(data) {
  objectOf(data, 'The brief', ['schema', 'title', 'outgoing', 'health', 'situation', 'watch', 'timeline', 'followups']);
  if (data.schema !== SCHEMA) throw new BriefError('This file uses an unsupported ShiftBrief schema.');
  const out = { schema: SCHEMA };
  for (const key of ['title', 'outgoing', 'situation', 'watch']) out[key] = field(data, key, 'The brief');
  out.health = choice(data.health, HEALTH, 'Health');
  out.timeline = arrayBelow(data.timeline, 'Timeline').map((row, index) => {
    const label = `Timeline item ${index + 1}`;
    objectOf(row, label, ['at', 'label', 'note']);
    if (!isUtc(row.at)) throw new BriefError(`${label}: expected a UTC time such as 2025-09-04T18:00Z.`);
    return { at: row.at, label: field(row, 'label', label, true), note: field(row, 'note', label) };
  });
  out.followups = arrayBelow(data.followups, 'Follow-ups').map((row, index) => {
    const label = `Follow-up ${index + 1}`;
    objectOf(row, label, ['task', 'owner', 'priority', 'status', 'due']);
    if (row.due !== '' && !isDate(row.due)) throw new BriefError(`${label}: expected a valid due date.`);
    return {
      task: field(row, 'task', label, true),
      owner: field(row, 'owner', label),
      priority: choice(row.priority, PRIORITY, label + ' priority'),
      status: choice(row.status, STATES, label + ' status'),
      due: row.due,
    };
  });
  return out;
}

function importBrief(raw) {
  let value;
  if (typeof raw !== 'string' || new TextEncoder().encode(raw).length > FILE_LIMIT) {
    throw new BriefError('Choose a JSON file no larger than 2 MiB.');
  }
  try { value = JSON.parse(raw.replace(/^\uFEFF/, '')); }
  catch { throw new BriefError('The file is not valid JSON. Your current brief was not changed.'); }
  return validate(value);
}
function exportBrief(value) {
  return JSON.stringify(validate(value), null, 2) + '\n';
}

// A download request cannot reveal whether the browser kept the file.
function backupBaseline(value, importedUnverified = false) {
  return { baseline: exportBrief(value), requested: null, importedUnverified };
}
function requestBackup(state, value) {
  return { ...state, requested: exportBrief(value) };
}
function backupStatus(state, value, hasDrafts = false) {
  const serialized = exportBrief(value);
  const changed = state.baseline !== serialized;
  const matchesRequest = state.requested !== null && state.requested === serialized;
  return {
    changed, matchesRequest, hasDrafts, importedUnverified: state.importedUnverified,
    canConfirm: matchesRequest && !hasDrafts,
    canConfirmImported: state.importedUnverified && !changed && !hasDrafts,
    hasRisk: changed || hasDrafts,
  };
}
function confirmBackup(state, value, hasDrafts = false) {
  if (!backupStatus(state, value, hasDrafts).canConfirm) {
    throw new BriefError('The current brief does not match the requested JSON copy. Export it again.');
  }
  return backupBaseline(value);
}

// A human can attest an unchanged source file, but import itself cannot.
function confirmImportedCopy(state, value, hasDrafts = false) {
  if (!backupStatus(state, value, hasDrafts).canConfirmImported) {
    throw new BriefError('Only the unchanged imported brief can use the source file as its copy. Export the current JSON instead.');
  }
  return backupBaseline(value);
}

function readiness(value) {
  const b = validate(value);
  const missing = [];
  if (!b.title) missing.push('Name the handoff.');
  if (!b.outgoing) missing.push('Name the outgoing owner or shift.');
  if (!b.situation) missing.push('Describe the current situation.');
  if (!b.watch) missing.push('Tell the incoming shift what to watch.');
  if (!b.timeline.length) missing.push('Add a timestamped event.');
  const pending = b.followups.filter(row => row.status !== 'done');
  const unowned = pending.filter(row => !row.owner).length;
  if (unowned) missing.push(`Assign an owner to ${unowned} outstanding item${unowned > 1 ? 's' : ''}.`);
  return {
    missing, unowned, pending: pending.length,
    blocked: pending.filter(row => row.status === 'blocked').length,
    events: b.timeline.length,
  };
}

// Do not turn pasted free text into Markdown headings, links, raw HTML or
// blockquotes. Export remains visible plain text rather than active markup.
function md(value) {
  return value.replace(/[\\`*_{}\[\]#+.!|~():-]/g, c => '\\' + c)
    .replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
}
function inline(value) {
  return md(value.replace(/\s*\n\s*/g, ' '));
}
function lines(value) {
  return value ? value.split('\n').map(line => inline(line.trim())).join('\n\n') : '_Not specified._';
}

function markdown(value) {
  const b = validate(value);
  const summary = readiness(b);
  const result = [
    '# ' + (b.title ? inline(b.title) : 'Untitled handoff'), '',
    `**Status:** ${b.health}  `, '**Outgoing:** ' + (b.outgoing ? inline(b.outgoing) : '_Not specified._'), '',
    '## Current situation', '', lines(b.situation), '',
    '## What the next shift should watch', '', lines(b.watch), '',
    '## Outstanding follow-ups', '',
  ];
  const ordered = b.followups.filter(row => row.status !== 'done')
    .sort((a, b) => PRIORITY.indexOf(a.priority) - PRIORITY.indexOf(b.priority));
  for (const row of ordered) {
    result.push(`- **${row.priority.toUpperCase()} · ${row.status}** ${inline(row.task)} | Owner: ${row.owner ? inline(row.owner) : 'UNASSIGNED'}${row.due ? ' | Due: ' + row.due : ''}`);
  }
  if (!ordered.length) result.push('_No outstanding follow-ups._');
  result.push('', '## Timeline (UTC)', '');
  const events = [...b.timeline].sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
  for (const row of events) {
    result.push(`- \`${row.at}\` ${inline(row.label)}${row.note ? ' — ' + inline(row.note) : ''}`);
  }
  if (!events.length) result.push('_No timeline events._');
  const done = b.followups.filter(row => row.status === 'done');
  if (done.length) {
    result.push('', '## Completed follow-ups', '', ...done.map(r => `- ${inline(r.task)}${r.owner ? ' (' + inline(r.owner) + ')' : ''}`));
  }
  if (summary.missing.length) result.push('', '## Check before handing off', '', ...summary.missing.map(m => '- ' + m));
  return result.join('\n') + '\n';
}

export { SCHEMA, FILE_LIMIT, FIELD_LIMITS, RECORD_LIMIT, HEALTH, PRIORITY, STATES,
         BriefError, emptyBrief, validate, importBrief, exportBrief, readiness, markdown,
         backupBaseline, requestBackup, backupStatus, confirmBackup, confirmImportedCopy };
