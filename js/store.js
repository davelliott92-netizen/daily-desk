// The app's data. Everything lives in one object that is saved to this
// device (localStorage) after every change, and mirrored to Firebase by
// sync.js when sync is set up.
//
// Shape:
//   tasks:       { [id]: Task }
//   habitLog:    { 'YYYY-MM-DD': { [habitId]: true, updatedAt } }
//   suggestions: { [id]: Suggestion }   ← filled by the daily Claude check (v1.5)
//   plans:       { 'day-YYYY-MM-DD': { picks, shaped, closed }, 'week-YYYY-MM-DD': { focus } }
//   settings:    see DEFAULT_SETTINGS in config.js
//
// Task: { id, title, notes, category, priority, due, column, prevColumn,
//         doneAt, createdAt, updatedAt, deleted, steps: [{ id, text, done }] }
import { DEFAULT_SETTINGS } from './config.js';

const KEY = 'dailydesk.v1';
let state;
let hook = null; // called with (kind, id, data) after every local change
const subscribers = new Set();

const clone = (o) => JSON.parse(JSON.stringify(o));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function fresh() {
  return { tasks: {}, habitLog: {}, suggestions: {}, plans: {}, settings: clone(DEFAULT_SETTINGS) };
}

function normalise(s) {
  const base = fresh();
  const out = { ...base, ...s };
  out.settings = { ...clone(DEFAULT_SETTINGS), ...(s.settings || {}) };
  out.settings.workHours = { ...DEFAULT_SETTINGS.workHours, ...(out.settings.workHours || {}) };
  out.settings.calendar = { ...DEFAULT_SETTINGS.calendar, ...(out.settings.calendar || {}) };
  for (const k of ['tasks', 'habitLog', 'suggestions', 'plans']) if (!out[k] || typeof out[k] !== 'object') out[k] = {};
  return out;
}

export function init() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* private mode or corrupt */ }
  state = normalise(saved || {});
  return state;
}

export const get = () => state;
export const subscribe = (fn) => { subscribers.add(fn); return () => subscribers.delete(fn); };
export const setHook = (fn) => { hook = fn; };

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('Could not save', e); }
}
function emit() { save(); subscribers.forEach((fn) => fn(state)); }
function touch(kind, id) { if (hook) hook(kind, id, getItem(kind, id)); }

function bucket(kind) {
  return { task: state.tasks, habitDay: state.habitLog, suggestion: state.suggestions, plan: state.plans }[kind];
}
export function getItem(kind, id) {
  return kind === 'settings' ? state.settings : bucket(kind)?.[id];
}
export function allItems() {
  const out = [['settings', 'main', state.settings]];
  for (const kind of ['task', 'habitDay', 'suggestion', 'plan']) {
    const b = bucket(kind);
    for (const id in b) out.push([kind, id, b[id]]);
  }
  return out;
}

// ── Sync entry points ────────────────────────────────────────
// Returns true if the remote copy was newer and was taken.
export function applyRemote(kind, id, data) {
  if (!data) return false;
  if (kind !== 'settings' && !bucket(kind)) return false;
  const local = getItem(kind, id);
  if (local && (local.updatedAt || 0) >= (data.updatedAt || 0)) return false;
  // Once a suggestion has been added or dismissed, it stays that way.
  if (kind === 'suggestion' && local && local.status && !data.status) return false;
  if (kind === 'settings') state.settings = normalise({ settings: data }).settings;
  else bucket(kind)[id] = data;
  return true;
}
export const remoteDone = () => emit();

// ── Tasks ────────────────────────────────────────────────────
export function addTask(fields) {
  const id = newId();
  const now = Date.now();
  state.tasks[id] = {
    id, title: '', notes: '', category: null, priority: null, due: null,
    column: 'next', prevColumn: null, doneAt: null, createdAt: now, deleted: false,
    ...fields, updatedAt: now
  };
  touch('task', id);
  emit();
  return id;
}

export function updateTask(id, patch) {
  const t = state.tasks[id];
  if (!t) return;
  if ('column' in patch && patch.column !== t.column) {
    if (patch.column === 'done') { patch.prevColumn = t.column; patch.doneAt = Date.now(); }
    else patch.doneAt = null;
  }
  Object.assign(t, patch, { updatedAt: Date.now() });
  touch('task', id);
  emit();
}

export function toggleDone(id) {
  const t = state.tasks[id];
  if (!t) return;
  if (t.column === 'done') updateTask(id, { column: t.prevColumn && t.prevColumn !== 'done' ? t.prevColumn : 'next' });
  else updateTask(id, { column: 'done' });
}

// Deleted tasks are kept as a hidden "tombstone" so the deletion syncs.
export const deleteTask = (id) => updateTask(id, { deleted: true });

// ── Habits ───────────────────────────────────────────────────
export function toggleHabit(date, habitId) {
  const day = state.habitLog[date] || (state.habitLog[date] = {});
  if (day[habitId] === true) delete day[habitId];
  else day[habitId] = true;
  day.updatedAt = Date.now();
  touch('habitDay', date);
  emit();
}
export const habitDone = (date, habitId) => state.habitLog[date]?.[habitId] === true;

// ── Suggestions (from the daily Claude check) ────────────────
// Adds suggestions collected from the helper. Ones already seen
// (accepted, dismissed or waiting) are left alone.
export function addSuggestions(list) {
  let added = 0;
  for (const s of list) {
    if (!s || !s.id || !s.title || state.suggestions[s.id]) continue;
    const now = Date.now();
    state.suggestions[s.id] = {
      id: String(s.id), title: String(s.title), reason: s.reason || '', source: s.source || '',
      category: s.category || null, priority: s.priority || null, due: s.due || null,
      column: s.column || 'next', score: Number(s.score) || 0,
      createdAt: Date.parse(s.createdAt) || now, status: null, deleted: false,
      // Stamp with the helper's time, not 'now', so a device collecting late
      // can never overwrite an Add/Dismiss made on another device.
      updatedAt: Date.parse(s.createdAt) || 0
    };
    // Not synced: every device collects these from the helper itself.
    // Only your Add / Dismiss choice (updateSuggestion) is synced.
    added++;
  }
  if (added) emit();
  return added;
}

export function updateSuggestion(id, patch) {
  const s = state.suggestions[id];
  if (!s) return;
  Object.assign(s, patch, { updatedAt: Date.now() });
  touch('suggestion', id);
  emit();
}

// ── Day & week plans ─────────────────────────────────────────
export const getPlan = (key) => state.plans[key] || null;
export function updatePlan(key, patch) {
  const p = state.plans[key] || (state.plans[key] = { id: key });
  Object.assign(p, patch, { updatedAt: Date.now() });
  touch('plan', key);
  emit();
}

// ── Settings ─────────────────────────────────────────────────
export function updateSettings(patch) {
  Object.assign(state.settings, patch, { updatedAt: Date.now() });
  touch('settings', 'main');
  emit();
}

// ── Backup ───────────────────────────────────────────────────
export const exportData = () => JSON.stringify({ app: 'daily-desk', version: 1, exportedAt: new Date().toISOString(), ...state }, null, 2);

export function importData(json) {
  const data = JSON.parse(json);
  if (!data || typeof data !== 'object' || !data.tasks) throw new Error('That file does not look like a Daily Desk backup.');
  const { app, version, exportedAt, ...rest } = data;
  state = normalise(rest);
  // Mark everything as just-changed so it wins over older synced copies.
  const now = Date.now();
  for (const [kind, id, item] of allItems()) { item.updatedAt = now; touch(kind, id); }
  emit();
}
