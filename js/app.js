// Daily Desk — screens and interactions.
// Each screen is a function that returns HTML. Buttons carry
// data-action="…" and are handled in one place at the bottom.
import * as store from './store.js';
import { COLUMNS, PRIORITIES, CATEGORY_COLOURS, THEMES, firebaseConfig } from './config.js';
import { parseQuick } from './parse.js';
import { today, addDays, friendly, diffDays, ymd, parseYmd, mondayOf } from './dates.js';
import { startSync } from './sync.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const S = () => store.get().settings;
const APP_VERSION = '2.2.1';

// ── Per-device view preferences (not synced) ─────────────────
const UI_KEY = 'dailydesk.ui';
const ui = Object.assign(
  { filter: 'all', scope: 'today', filtersOpen: false, boardCol: 'next', habitRange: 28, mustsExpanded: false, suggExpanded: false },
  (() => { try { return JSON.parse(localStorage.getItem(UI_KEY)) || {}; } catch { return {}; } })()
);
// A new day resets the per-day view choices.
if (ui.day !== today()) Object.assign(ui, { day: today(), elseOpen: undefined, shapeAll: false, mustsExpanded: false });
function setUi(patch) {
  Object.assign(ui, patch);
  try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* ignore */ }
  render();
}

let syncApi = null;
let syncStatus = { state: 'off' };
let calendar = { state: 'idle', events: [], errors: [] };

// ── Icons (inline SVG, inherit text colour) ──────────────────
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const ICON = {
  tick: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="2.6"'),
  moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>', 'stroke-width="2"'),
  star: svg('<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  filter: svg('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>')
};

// ── Helpers ──────────────────────────────────────────────────
const PRIO_RANK = { must: 0, should: 1, could: 2 };
const prioLabel = (p) => PRIORITIES.find((x) => x.id === p)?.label || '';
const colLabel = (c) => COLUMNS.find((x) => x.id === c)?.label || c;
const catOf = (id) => S().categories.find((c) => c.id === id);
const dot = (color) => `<span class="dot" style="background:var(--cat-${esc(color || 'grey')})"></span>`;

function workHiddenNow() {
  const s = S();
  if (!s.hideWorkOutsideHours) return false;
  const now = new Date();
  const h = now.getHours() + now.getMinutes() / 60;
  const inHours = s.workHours.days.includes(now.getDay()) && h >= s.workHours.start && h < s.workHours.end;
  return !inHours;
}

function visibleTasks({ ignoreFilter = false } = {}) {
  const hideWork = workHiddenNow();
  return Object.values(store.get().tasks).filter((t) =>
    !t.deleted &&
    !(hideWork && t.category === 'work') &&
    (ignoreFilter || ui.filter === 'all' || t.category === ui.filter)
  );
}

const byPriority = (a, b) =>
  (PRIO_RANK[a.priority] ?? 3) - (PRIO_RANK[b.priority] ?? 3) ||
  (a.due || '9999').localeCompare(b.due || '9999') ||
  a.createdAt - b.createdAt;

// A small message at the bottom. `actions` can be one {label, run} or a list.
function toast(msg, actions) {
  const list = actions ? [].concat(actions) : [];
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${list.map((a, i) => `<button type="button" class="toast-action" data-i="${i}">${esc(a.label)}</button>`).join('')}`;
  el.classList.toggle('has-action', list.length > 0);
  el.querySelectorAll('.toast-action').forEach((b) => { b.onclick = () => { el.classList.remove('show'); list[Number(b.dataset.i)].run(); }; });
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), list.length ? 6000 : 2200);
}

// ── Daily rhythm: today's closed list ("Today's 3") ──────────
const dayKey = (d = today()) => `day-${d}`;
const weekKey = (d = today()) => `week-${mondayOf(d)}`;
const todayPlan = () => store.getPlan(dayKey()) || {};
const pickCap = () => S().dayPickCount || 3;
const liveTask = (id) => { const x = store.get().tasks[id]; return x && !x.deleted ? x : null; };
const pickedIds = (d = today()) => ((store.getPlan(dayKey(d)) || {}).picks || []).filter(liveTask);
const openPickCount = (d = today()) => pickedIds(d).filter((id) => liveTask(id).column !== 'done').length;

// Add/remove a task from a day's list. Only unfinished picks count towards
// the limit: finish one and there's room for another.
function togglePick(id, d = today()) {
  const plan = store.getPlan(dayKey(d)) || {};
  const picks = plan.picks || [];
  if (picks.includes(id)) { store.updatePlan(dayKey(d), { picks: picks.filter((x) => x !== id) }); return true; }
  if (openPickCount(d) >= pickCap()) {
    if (d === today()) toast(`Today's ${pickCap()} is full — finish or swap one first`);
    return false;
  }
  store.updatePlan(dayKey(d), { picks: [...picks, id] });
  const t = liveTask(id);
  if (d === today() && t && t.due && t.due < today()) store.updateTask(id, { due: today() });
  return true;
}

const fromDay = (d) => (diffDays(d, today()) === -1 ? 'yesterday' : friendly(d));
const isVague = (title) => String(title || '').trim().split(/\s+/).filter(Boolean).length <= 2;
const nextStepOf = (t) => (t.steps || []).find((s) => !s.done);

// ── Swipe to delete (touch screens) ──────────────────────────
// Wraps a row or card. Swipe left to reveal Delete; swipe far to delete.
const swipeWrap = (id, html) =>
  `<div class="swipe" data-swipe="${id}"><button type="button" class="swipe-delete" data-action="swipe-delete" data-id="${id}" tabindex="-1">Delete</button><div class="swipe-body">${html}</div></div>`;

function deleteWithUndo(id) {
  const t = store.get().tasks[id];
  if (!t) return;
  store.deleteTask(id);
  toast(`Deleted "${t.title.length > 28 ? t.title.slice(0, 26) + '…' : t.title}"`, { label: 'Undo', run: () => store.updateTask(id, { deleted: false }) });
}

// ── Shared pieces ────────────────────────────────────────────
const filterButton = () => `<button type="button" class="icon-btn ${ui.filter !== 'all' ? 'active' : ''}" data-action="filters-toggle" aria-expanded="${!!ui.filtersOpen}" aria-label="Filter by category">${ICON.filter}</button>`;
const filterArea = () => (ui.filtersOpen || ui.filter !== 'all' ? filterChips() : '');

function filterChips() {
  const items = [{ id: 'all', name: 'All' }, ...S().categories];
  const hideWork = workHiddenNow();
  return `<div class="chips scroll-x" role="group" aria-label="Filter by category">${items
    .filter((c) => !(hideWork && c.id === 'work'))
    .map((c) => `<button type="button" class="chip ${ui.filter === c.id ? 'on' : ''}" data-action="filter" data-id="${esc(c.id)}" aria-pressed="${ui.filter === c.id}">${c.id !== 'all' ? dot(c.color) : ''}${esc(c.name)}</button>`)
    .join('')}</div>`;
}

const prioTag = (p) => (p ? `<span class="prio prio-${p}">${prioLabel(p)}</span>` : '');

function pickButton(t) {
  const on = pickedIds().includes(t.id);
  return `<button type="button" class="pick-btn ${on ? 'on' : ''}" data-action="pick" data-id="${t.id}" aria-pressed="${on}" aria-label="${on ? 'Remove from' : 'Add to'} today's ${pickCap()}: ${esc(t.title)}">${ICON.star}</button>`;
}

function stepLine(t) {
  const steps = t.steps || [];
  const next = nextStepOf(t);
  if (!steps.length || !next || t.column === 'done') return '';
  return `<span class="row-step">Next: ${esc(next.text)} <span class="count">${steps.filter((s) => s.done).length}/${steps.length}</span></span>`;
}

function taskRow(t, { showDue = true, pickable = false } = {}) {
  const c = catOf(t.category);
  const done = t.column === 'done';
  const hasNext = !done && nextStepOf(t);
  const meta = [c?.name, showDue && t.due ? friendly(t.due) : null, t.column === 'doing' ? 'Doing' : null].filter(Boolean).join(' · ');
  return swipeWrap(t.id, `<div class="row ${done ? 'is-done' : ''}">
    <button type="button" class="check ${done ? 'on' : ''}" data-action="toggle-done" data-id="${t.id}" aria-label="${done ? 'Mark not done' : hasNext ? 'Tick off the next step' : 'Mark done'}: ${esc(t.title)}">${done ? ICON.tick : ''}</button>
    <button type="button" class="row-main" data-action="edit" data-id="${t.id}">
      <span class="row-title">${esc(t.title)}</span>
      ${stepLine(t)}
      ${meta ? `<span class="row-meta">${c ? dot(c.color) : ''}${esc(meta)}</span>` : ''}
    </button>
    ${done ? '' : prioTag(t.priority)}
    ${pickable && !done ? pickButton(t) : ''}
  </div>`);
}

function habitChips(habits, date = today()) {
  return habits.map((h) => {
    const on = store.habitDone(date, h.id);
    return `<button type="button" class="habit ${on ? 'on' : ''}" data-action="habit" data-habit="${esc(h.id)}" aria-pressed="${on}">${esc(h.name)}</button>`;
  }).join('');
}

function calendarStrip() {
  if (!S().calendar.url) return '';
  if (calendar.state === 'error') return `<button type="button" class="cal cal-fix" data-action="go" data-id="settings">Calendar not checked today — tap to fix</button>`;
  if (calendar.state !== 'ok') return '';
  const events = calendar.events;
  const warn = calendar.errors.map((e) => `<button type="button" class="cal-warn" data-action="go" data-id="settings">${esc(e.calendar)} calendar not checked — tap to fix</button>`).join('');
  return `<div class="cal">
    <span class="label">Today's calendar</span>
    ${events.length
      ? `<ul class="cal-list">${events.map((e) => `<li><span class="cal-time">${e.allDay ? 'All day' : esc(e.start)}</span><span>${esc(e.title)}</span>${e.calendar ? `<span class="cal-src">${esc(e.calendar)}</span>` : ''}</li>`).join('')}</ul>`
      : '<span class="muted">Nothing in the calendar today.</span>'}
    ${warn}
  </div>`;
}

const normTitle = (t) => String(t || '').trim().toLowerCase().replace(/\s+/g, ' ');
const hasTaskTitled = (title) => Object.values(store.get().tasks).some((t) => !t.deleted && normTitle(t.title) === normTitle(title));

function openSuggestions() {
  const now = Date.now();
  return Object.values(store.get().suggestions)
    .filter((x) => !x.deleted && !x.status && now - (x.createdAt || 0) < 3 * 864e5 && !hasTaskTitled(x.title))
    .sort((a, b) => (b.score || 0) - (a.score || 0) || (a.createdAt || 0) - (b.createdAt || 0));
}

function suggestionTray({ collapsed = false } = {}) {
  const list = openSuggestions();
  if (!list.length) return '';
  if (collapsed && !ui.suggExpanded) {
    return `<button type="button" class="sugg-collapsed" data-action="sugg-expand">${list.length} suggestion${list.length > 1 ? 's' : ''} from your inbox & calendar</button>`;
  }
  const shown = ui.suggExpanded ? list : list.slice(0, 5);
  return `<section class="sugg" aria-label="Suggested tasks">
    <div class="section-head"><span class="label">Suggested</span><span class="count">${list.length}</span></div>
    ${shown.map((x) => {
      const c = catOf(x.category);
      const meta = [c?.name, x.priority ? prioLabel(x.priority) : null, x.due ? friendly(x.due) : null].filter(Boolean).join(' · ');
      return `<div class="sugg-item">
        <div class="sugg-text">
          <span class="row-title">${esc(x.title)}</span>
          ${x.reason ? `<span class="sugg-reason">${esc(x.reason)}</span>` : ''}
          ${meta ? `<span class="row-meta">${c ? dot(c.color) : ''}${esc(meta)}${x.source ? ` · ${esc(x.source)}` : ''}</span>` : ''}
        </div>
        <div class="sugg-actions">
          <button type="button" class="btn small primary" data-action="sugg-accept" data-id="${esc(x.id)}">Add</button>
          <button type="button" class="btn small ghost" data-action="sugg-dismiss" data-id="${esc(x.id)}">Dismiss</button>
        </div>
      </div>`;
    }).join('')}
    ${list.length > 5 && !ui.suggExpanded ? `<button type="button" class="more" data-action="sugg-expand">+${list.length - 5} more, lower confidence</button>` : ''}
  </section>`;
}

// ── TIME LISTS (This week · Beyond · All) ────────────────────
const SCOPES = [['today', 'Today'], ['week', 'This week'], ['beyond', 'Beyond'], ['all', 'All']];
function scopeTabs() {
  return `<div class="seg" role="tablist" aria-label="Which tasks" style="--n:${SCOPES.length}">${SCOPES.map(([v, l]) =>
    `<button type="button" role="tab" class="${ui.scope === v ? 'on' : ''}" aria-selected="${ui.scope === v}" data-action="scope" data-id="${v}">${l}</button>`).join('')}</div>`;
}

function dayHeading(d) {
  const n = diffDays(d, today());
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  return parseYmd(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
}
const monthHeading = (d) => parseYmd(d).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

function groupBy(list, keyFn) {
  const out = [];
  for (const x of list) {
    const k = keyFn(x);
    const last = out[out.length - 1];
    if (last && last.key === k) last.items.push(x); else out.push({ key: k, items: [x] });
  }
  return out;
}

function listSection(title, items, { showDue = true } = {}) {
  if (!items.length) return '';
  return `<section class="list" aria-label="${esc(title)}">
    <div class="section-head group"><span class="label">${esc(title)}</span><span class="count">${items.length}</span></div>
    ${items.map((x) => taskRow(x, { showDue, pickable: true })).join('')}
  </section>`;
}

function listBody(scope) {
  const t = today();
  const weekEnd = addDays(t, 6);
  const open = visibleTasks().filter((x) => x.column !== 'done' && !(x.column === 'ideas' && !x.due && !S().showIdeas));
  const byDue = (a, b) => (a.due || '').localeCompare(b.due || '') || byPriority(a, b);
  let html = '';
  if (scope === 'week') {
    const list = open.filter((x) => x.due && x.due >= t && x.due <= weekEnd).sort(byDue);
    html = groupBy(list, (x) => x.due).map((g) => listSection(dayHeading(g.key), g.items, { showDue: false })).join('');
  } else if (scope === 'beyond') {
    const list = open.filter((x) => x.due && x.due > weekEnd).sort(byDue);
    html = groupBy(list, (x) => x.due.slice(0, 7)).map((g) => listSection(monthHeading(g.items[0].due), g.items)).join('');
  } else {
    html = [
      listSection('Carried over', open.filter((x) => x.due && x.due < t).sort(byDue)),
      listSection('Today', open.filter((x) => x.due === t).sort(byPriority), { showDue: false }),
      listSection('This week', open.filter((x) => x.due && x.due > t && x.due <= weekEnd).sort(byDue)),
      listSection('Later', open.filter((x) => x.due && x.due > weekEnd).sort(byDue)),
      listSection('No date', open.filter((x) => !x.due).sort(byPriority))
    ].join('');
  }
  const empty = { week: 'Nothing due in the next 7 days.', beyond: 'Nothing scheduled beyond this week.', all: 'No open tasks. Enjoy it.' }[scope];
  return html || `<p class="empty">${empty}</p>`;
}

// ── TODAY ────────────────────────────────────────────────────
// Device-local "last opened" day, used to spot a return after a gap.
const LAST_OPEN_KEY = 'dailydesk.lastOpen';
let gapDays = 0;
function noteOpen() {
  try {
    const last = localStorage.getItem(LAST_OPEN_KEY);
    if (last && last !== today()) gapDays = diffDays(today(), last);
    localStorage.setItem(LAST_OPEN_KEY, today());
  } catch { /* ignore */ }
}

function weekFocusLine() {
  const focus = ((store.getPlan(weekKey()) || {}).focus || []).filter(Boolean);
  if (!focus.length) return '';
  return `<p class="week-focus"><span class="label">This week</span> ${focus.map(esc).join(' · ')}</p>`;
}

const resetDue = () => {
  const s = S();
  const d = new Date().getDay();
  const rd = s.resetDay ?? 0;
  return (d === rd || d === (rd + 1) % 7) && (!s.lastReset || diffDays(today(), s.lastReset) >= 5);
};
const shutdownDue = () => S().shutdownHour != null && new Date().getHours() >= S().shutdownHour && !todayPlan().closed && ui.shutdownSnoozed !== today();

function banner(msg, buttons) {
  return `<div class="nudge" role="status"><span>${esc(msg)}</span><div class="nudge-actions">${buttons.map(([a, l], i) =>
    `<button type="button" class="btn small ${i === 0 ? 'tint' : 'ghost'}" data-action="${a}">${l}</button>`).join('')}</div></div>`;
}

// At most one gentle prompt at a time, most useful first.
function nudgeBanner() {
  const t = today();
  const open = visibleTasks({ ignoreFilter: true }).filter((x) => x.column !== 'done');
  const carried = open.filter((x) => x.due && x.due < t).length;
  if (ui.nudgeDismissed !== t && (gapDays >= 3 || carried >= 5)) {
    const msg = gapDays >= 3
      ? `Welcome back. ${carried ? `${carried} thing${carried > 1 ? 's' : ''} carried over — no rush.` : 'Nothing has piled up.'}`
      : `Looks like a heavy stretch — ${carried} things have carried over.`;
    return banner(msg, [['busy-on', 'Busy mode'], ['reset-open', 'Tidy up'], ['nudge-dismiss', 'Not now']]);
  }
  if (resetDue() && ui.resetSnoozed !== t) return banner('Weekly reset · about 10 minutes', [['reset-open', 'Start'], ['reset-snooze', 'Later']]);
  if (shutdownDue()) return banner('Evening · close the day in 2 minutes', [['shutdown-open', 'Close the day'], ['shutdown-snooze', 'Later']]);
  if (todayPlan().closed) return `<div class="nudge quiet"><span>Day closed ✓</span><button type="button" class="btn small ghost" data-action="shutdown-open">View</button></div>`;
  return '';
}

function todayHead() {
  const now = new Date();
  return `<header class="head">
    <div>
      <div class="eyebrow">${now.toLocaleDateString('en-GB', { weekday: 'long' })}</div>
      <h1>${now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</h1>
    </div>
    <div class="head-actions">
      ${filterButton()}
      <button type="button" class="icon-btn" data-action="theme" aria-label="Switch day or night">${effectiveTheme() === 'night' ? ICON.sun : ICON.moon}</button>
      <button type="button" class="btn" data-action="busy-on">Busy</button>
    </div>
  </header>`;
}

// ── Shape my day ─────────────────────────────────────────────
function pickReason(x, yesterday) {
  const t = today();
  if (yesterday.has(x.id)) return "From yesterday's list";
  if (x.due && x.due < t) return `Carried over from ${fromDay(x.due)}`;
  if (x.due === t) return 'Due today';
  if (x.due) return `Due ${friendly(x.due)}`;
  if (x.column === 'doing') return 'In progress';
  if (x.priority === 'must') return 'Must';
  return catOf(x.category)?.name || '';
}

function shapeBody() {
  const t = today();
  const cap = pickCap();
  const picks = new Set(pickedIds());
  const yesterday = new Set(pickedIds(addDays(t, -1)).filter((id) => liveTask(id).column !== 'done'));
  const allOpen = visibleTasks({ ignoreFilter: true }).filter((x) => x.column !== 'done' && x.column !== 'ideas');
  const score = (x) => (yesterday.has(x.id) ? 0 : 10) + (x.due && x.due <= t ? 1 : x.due ? 3 : 5) + (PRIO_RANK[x.priority] ?? 3);
  const relevant = (x) => picks.has(x.id) || yesterday.has(x.id) || (x.due && x.due <= addDays(t, 2)) || x.column === 'doing' || x.priority === 'must';
  const list = (ui.shapeAll ? allOpen : allOpen.filter(relevant)).sort((a, b) => score(a) - score(b) || byPriority(a, b));
  const chosen = [...picks].filter((id) => liveTask(id).column !== 'done').length;
  return `<section class="shape" aria-label="Shape your day">
    <h2 class="shape-title">What are today's ${cap}?</h2>
    <p class="muted">Pick what today can really hold. Everything else stays safe for another day.</p>
    ${weekFocusLine()}
    <div class="shape-count" aria-live="polite">${chosen} of ${cap} chosen</div>
    <div class="shape-list">
      ${list.length ? list.map((x) => {
        const on = picks.has(x.id);
        return `<button type="button" class="shape-row ${on ? 'on' : ''}" data-action="pick" data-id="${x.id}" aria-pressed="${on}">
          <span class="shape-box">${on ? ICON.tick : ''}</span>
          <span class="shape-text"><span class="row-title">${esc(x.title)}</span><span class="row-meta">${esc(pickReason(x, yesterday))}</span></span>
          ${prioTag(x.priority)}
        </button>`;
      }).join('') : '<p class="empty">Nothing waiting. Add something below — or enjoy a lighter day.</p>'}
    </div>
    ${!ui.shapeAll && allOpen.length > list.length ? `<button type="button" class="more" data-action="shape-all">Show all open tasks (${allOpen.length})</button>` : ''}
    <form class="dump" data-form="shape-new" autocomplete="off">
      <label class="sr-only" for="shape-new">Something new for today</label>
      <input id="shape-new" name="q" placeholder="Something new for today…" enterkeyhint="done">
      <button type="submit" class="capture-add" aria-label="Add for today">${ICON.plus}</button>
    </form>
    <button type="button" class="btn primary wide" data-action="shape-done">Start my day</button>
  </section>`;
}

function viewToday() {
  const s = S();
  if (s.busyMode) return viewBusy();
  const t = today();
  const plan = todayPlan();
  if (ui.scope === 'today' && !plan.shaped && !plan.closed) return todayHead() + shapeBody();
  if (ui.scope !== 'today') return todayHead() + scopeTabs() + filterArea() + listBody(ui.scope);

  const tasks = visibleTasks();
  const open = tasks.filter((x) => x.column !== 'done');
  const pickIds = pickedIds();
  const pickSet = new Set(pickIds);
  const inFilter = (x) => ui.filter === 'all' || x.category === ui.filter;
  const picks = pickIds.map(liveTask).filter(inFilter);
  const picksOpen = picks.filter((x) => x.column !== 'done');
  const picksDone = picks.filter((x) => x.column === 'done');
  const dueToday = open.filter((x) => !pickSet.has(x.id) && (x.due === t || (x.column === 'doing' && !(x.due && x.due > t)))).sort(byPriority);
  const carried = open.filter((x) => !pickSet.has(x.id) && x.due && x.due < t && x.column !== 'doing').sort((a, b) => a.due.localeCompare(b.due));
  const doneOther = tasks.filter((x) => x.column === 'done' && !pickSet.has(x.id) && x.doneAt && ymd(new Date(x.doneAt)) === t);
  const upcoming = open.filter((x) => x.due && x.due > t && diffDays(x.due, t) <= 7).sort((a, b) => a.due.localeCompare(b.due) || byPriority(a, b));
  const habitsDone = s.habits.filter((h) => store.habitDone(t, h.id)).length;
  const elseCount = dueToday.length + carried.length + doneOther.length;
  const elseOpen = ui.elseOpen ?? picks.length === 0;
  const cap = pickCap();

  return `${todayHead()}
  ${scopeTabs()}
  ${nudgeBanner()}
  ${weekFocusLine()}
  ${calendarStrip()}
  ${suggestionTray()}
  ${filterArea()}
  <section class="habits-slim" aria-label="Habits">
    <div class="section-head"><span class="label">Habits</span><span class="count">${habitsDone} / ${s.habits.length}</span></div>
    <div class="habit-row">${habitChips(s.habits)}</div>
  </section>
  <section class="list" aria-label="Today's ${cap}">
    <div class="section-head line"><span class="label">Today's ${cap}</span><span class="head-right"><span class="count">${picksDone.length} / ${picks.length}</span><button type="button" class="link" data-action="shape-open">Change</button></span></div>
    ${picks.length
      ? picksOpen.map((x) => taskRow(x, { pickable: true })).join('') + picksDone.map((x) => taskRow(x)).join('')
      : `<button type="button" class="empty-pick" data-action="shape-open">Choose up to ${cap} things for today</button>`}
    ${picks.length && !picksOpen.length ? '<p class="win">All done. Anything more today is a bonus.</p>' : ''}
  </section>
  ${elseCount ? `<section class="else" aria-label="If there's time">
    <button type="button" class="disclosure" data-action="else-toggle" aria-expanded="${elseOpen}"><span class="label">If there's time</span><span class="count">${elseCount}</span><span class="chev ${elseOpen ? 'open' : ''}" aria-hidden="true">›</span></button>
    ${elseOpen ? `<div class="list">
      ${dueToday.map((x) => taskRow(x, { showDue: false, pickable: true })).join('')}
      ${carried.map((x) => swipeWrap(x.id, `<div class="carried">
        <button type="button" class="carried-title" data-action="edit" data-id="${x.id}">${esc(x.title)}<span class="row-meta">Carried over from ${esc(fromDay(x.due))}</span></button>
        ${pickButton(x)}
        <button type="button" class="btn small ghost" data-action="let-go" data-id="${x.id}">Let go</button>
      </div>`)).join('')}
      ${doneOther.map((x) => taskRow(x)).join('')}
    </div>` : ''}
  </section>` : ''}
  ${upcoming.length ? `<section aria-label="Coming up">
    <div class="section-head"><span class="label">Coming up</span><button type="button" class="link" data-action="scope" data-id="week">This week ›</button></div>
    ${upcoming.slice(0, 3).map((x) => `<button type="button" class="upcoming" data-action="edit" data-id="${x.id}"><span>${esc(x.title)}</span><span class="muted">${esc(friendly(x.due))}</span></button>`).join('')}
  </section>` : ''}`;
}

// ── WEEKLY RESET ─────────────────────────────────────────────
const reset = { step: 0, queue: [], i: 0 };
function staleTasks() {
  const t = today();
  return visibleTasks({ ignoreFilter: true }).filter((x) => x.column !== 'done' &&
    ((x.due && x.due < t) || (!x.due && x.column !== 'ideas' && Date.now() - (x.updatedAt || x.createdAt || 0) > 10 * 864e5)))
    .sort((a, b) => (a.due || '0').localeCompare(b.due || '0'));
}

function viewReset() {
  const t = today();
  const back = `<button type="button" class="back" data-action="go" data-id="today">${ICON.back}Today</button>`;
  const dots = `<div class="step-dots" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<span class="${i <= reset.step ? 'on' : ''}"></span>`).join('')}</div>`;
  if (reset.step === 0) {
    const n = staleTasks().length;
    return `${back}${dots}<header class="ritual-head"><h1>Weekly reset</h1>
      <p class="muted">About 10 minutes. Tidy what's gone stale, glance at your habits, then choose what matters this week.</p></header>
      <p>${n ? `${n} task${n > 1 ? 's have' : ' has'} gone stale or slipped past their date.` : 'Nothing has gone stale. Nice.'}</p>
      <button type="button" class="btn primary wide" data-action="reset-begin">Begin</button>`;
  }
  if (reset.step === 1) {
    while (reset.i < reset.queue.length && !(liveTask(reset.queue[reset.i]) && liveTask(reset.queue[reset.i]).column !== 'done')) reset.i++;
    if (reset.i >= reset.queue.length) {
      return `${back}${dots}<header class="ritual-head"><h1>All tidy</h1><p class="muted">Every stale task has a decision.</p></header>
        <button type="button" class="btn primary wide" data-action="reset-next">Next: habits</button>`;
    }
    const x = liveTask(reset.queue[reset.i]);
    const c = catOf(x.category);
    const overdue = x.due && x.due < t;
    return `${back}${dots}<header class="ritual-head"><h1>Tidy up</h1><p class="muted">${reset.i + 1} of ${reset.queue.length} · decide quickly, there's no wrong answer.</p></header>
      <div class="reset-card">
        <div class="row-title big">${esc(x.title)}</div>
        <div class="row-meta">${c ? dot(c.color) + esc(c.name) + ' · ' : ''}${overdue ? `was due ${esc(friendly(x.due))}` : `untouched for ${diffDays(t, ymd(new Date(x.updatedAt || x.createdAt)))} days`}</div>
        ${stepLine(x)}
      </div>
      <div class="reset-actions">
        <button type="button" class="btn" data-action="reset-act" data-do="keep" data-id="${x.id}">${overdue ? 'Keep, no date' : 'Keep'}</button>
        <button type="button" class="btn" data-action="reset-act" data-do="tomorrow" data-id="${x.id}">Tomorrow</button>
        <button type="button" class="btn" data-action="reset-act" data-do="nextweek" data-id="${x.id}">Next week</button>
        <button type="button" class="btn" data-action="reset-act" data-do="someday" data-id="${x.id}">Someday</button>
        <button type="button" class="btn" data-action="reset-act" data-do="letgo" data-id="${x.id}">Let go</button>
        <label class="btn date-btn">Pick date<input type="date" data-change="reset-date" data-id="${x.id}" min="${t}"></label>
      </div>
      <button type="button" class="more" data-action="reset-rest">Move the rest to Someday (Ideas)</button>`;
  }
  if (reset.step === 2) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
    return `${back}${dots}<header class="ritual-head"><h1>Your week of habits</h1><p class="muted">No scores. Just notice. Tap a square to fix a day.</p></header>
      ${S().habits.map((h) => `<div class="habit-week"><span class="habit-name">${esc(h.name)}</span>
        <div class="grid" style="--cols:7">${days.map((d) => {
          const on = store.habitDone(d, h.id);
          return `<button type="button" class="cell ${on ? 'on' : ''}" data-action="habit" data-habit="${esc(h.id)}" data-date="${d}" aria-pressed="${on}" aria-label="${esc(h.name)}, ${parseYmd(d).toLocaleDateString('en-GB', { weekday: 'long' })}"></button>`;
        }).join('')}</div></div>`).join('')}
      <div class="week-days">${days.map((d) => `<span>${parseYmd(d).toLocaleDateString('en-GB', { weekday: 'narrow' })}</span>`).join('')}</div>
      <button type="button" class="btn primary wide" data-action="reset-next">Next: this week</button>`;
  }
  if (reset.step === 3) {
    const focus = (store.getPlan(weekKey()) || {}).focus || [];
    return `${back}${dots}<header class="ritual-head"><h1>This week</h1><p class="muted">Up to 3 things that would make this week feel good. They'll sit quietly at the top of Today.</p></header>
      <form class="stack" data-form="reset-focus" autocomplete="off">
        ${[0, 1, 2].map((i) => `<label class="field"><span class="sr-only">Focus ${i + 1}</span><input name="f${i}" value="${esc(focus[i] || '')}" placeholder="${['e.g. Sort the home office', 'e.g. Two strength sessions', 'e.g. Proper evening with family'][i]}"></label>`).join('')}
        <button type="submit" class="btn primary wide">Finish</button>
      </form>`;
  }
  return `<div class="ritual-done">${ICON.tick}<h1>Week reset.</h1><p class="muted">Fresh start. Everything has a place.</p>
    <button type="button" class="btn primary wide" data-action="go" data-id="today">Back to Today</button></div>`;
}

// ── EVENING CLOSE-DOWN ───────────────────────────────────────
function viewShutdown() {
  const t = today();
  const plan = todayPlan();
  const back = `<button type="button" class="back" data-action="go" data-id="today">${ICON.back}Today</button>`;
  if (plan.closed) {
    return `<div class="ritual-done night">${ICON.moon}<h1>Day closed.</h1><p class="muted">Shutdown complete. Tomorrow's list will be ready when you are.</p>
      <button type="button" class="btn primary wide" data-action="go" data-id="today">Back to Today</button>
      <button type="button" class="more" data-action="day-reopen">Reopen the day</button></div>`;
  }
  const tasks = visibleTasks({ ignoreFilter: true });
  const pickSet = new Set(pickedIds());
  const open = tasks.filter((x) => x.column !== 'done' && x.column !== 'ideas' && (pickSet.has(x.id) || (x.due && x.due <= t) || x.column === 'doing'))
    .sort((a, b) => Number(pickSet.has(b.id)) - Number(pickSet.has(a.id)) || byPriority(a, b));
  const done = tasks.filter((x) => x.column === 'done' && x.doneAt && ymd(new Date(x.doneAt)) === t);
  return `${back}<header class="ritual-head"><h1>Close the day</h1><p class="muted">Two minutes. Nothing carries over unless you decide it should.</p></header>
    <section class="settings-block">
      <div class="section-head"><span class="label">Done today</span><span class="count">${done.length}</span></div>
      ${done.length ? `<ul class="done-list">${done.map((x) => `<li>${ICON.tick}<span>${esc(x.title)}</span></li>`).join('')}</ul>` : '<p class="muted small">Nothing ticked off — that\'s allowed. Some days are like that.</p>'}
    </section>
    <section class="settings-block">
      <div class="section-head"><span class="label">Still open</span><span class="count">${open.length}</span></div>
      ${open.length ? open.map((x) => `<div class="close-row">
        <div class="close-title">${esc(x.title)}${pickSet.has(x.id) ? ` <span class="pill">Today's ${pickCap()}</span>` : ''}</div>
        <div class="close-actions">
          <button type="button" class="btn small tint" data-action="close-act" data-do="tomorrow" data-id="${x.id}">Tomorrow</button>
          <label class="btn small date-btn">Later<input type="date" data-change="close-date" data-id="${x.id}" min="${addDays(t, 1)}"></label>
          <button type="button" class="btn small ghost" data-action="close-act" data-do="letgo" data-id="${x.id}">Let go</button>
        </div>
      </div>`).join('') : '<p class="muted small">Nothing left open. Lovely.</p>'}
    </section>
    <section class="settings-block">
      <div class="label">Habits — tick any you forgot</div>
      <div class="habits">${habitChips(S().habits)}</div>
    </section>
    <form class="stack" data-form="close-day" autocomplete="off">
      <label class="field"><span class="label">Anything on your mind? (one per line — saved to Ideas)</span><textarea name="mind" rows="3"></textarea></label>
      <button type="submit" class="btn primary wide">Close the day</button>
    </form>`;
}

// ── BUSY MODE ────────────────────────────────────────────────
function viewBusy() {
  const s = S();
  const open = visibleTasks({ ignoreFilter: true }).filter((x) => x.column !== 'done');
  const musts = open.filter((x) => x.priority === 'must')
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999') || a.createdAt - b.createdAt);
  const limit = s.busyMustCount || 3;
  const shown = ui.mustsExpanded ? musts : musts.slice(0, limit);
  const core = s.habits.filter((h) => h.core);
  const parked = open.length - shown.length;

  return `
  <div class="busy-banner">
    <span>Busy mode · ${parked} thing${parked === 1 ? '' : 's'} parked safely</span>
    <button type="button" class="btn small" data-action="busy-off">Turn off</button>
  </div>
  <header class="busy-head">
    <h1>Just these.</h1>
    <p class="muted">Your Musts, soonest first. Everything else can wait.</p>
  </header>
  <section class="list" aria-label="Musts">
    ${shown.length ? shown.map((x) => taskRow(x)).join('') : '<p class="empty">No Musts right now. Breathe.</p>'}
    ${musts.length > limit ? `<button type="button" class="more" data-action="musts-toggle">${ui.mustsExpanded ? 'Show fewer' : `+${musts.length - limit} more`}</button>` : ''}
  </section>
  ${core.length ? `<section aria-label="Core habits">
    <div class="section-head"><span class="label">Habits</span></div>
    <div class="habits">${habitChips(core)}</div>
  </section>` : ''}
  ${suggestionTray({ collapsed: true })}
  <form class="dump" data-form="dump" autocomplete="off">
    <label class="sr-only" for="dump-input">Brain-dump</label>
    <input id="dump-input" name="q" placeholder="Brain-dump — sort it out later" enterkeyhint="done">
    <button type="submit" class="capture-add" aria-label="Add to Ideas">${ICON.plus}</button>
  </form>`;
}

// ── BOARD ────────────────────────────────────────────────────
function viewBoard() {
  const s = S();
  const cols = COLUMNS.filter((c) => c.id !== 'ideas' || s.showIdeas);
  if (!cols.some((c) => c.id === ui.boardCol)) ui.boardCol = 'next';
  const tasks = visibleTasks();
  const inCol = (id) => {
    const list = tasks.filter((t) => t.column === id);
    return id === 'done' ? list.sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 40) : list.sort(byPriority);
  };
  const hiddenIdeas = s.showIdeas ? 0 : tasks.filter((t) => t.column === 'ideas').length;

  const card = (t) => {
    const c = catOf(t.category);
    return swipeWrap(t.id, `<button type="button" class="card ${t.column === 'done' ? 'is-done' : ''}" draggable="true" data-drag="${t.id}" data-action="edit" data-id="${t.id}">
      <span class="card-title">${esc(t.title)}</span>
      ${stepLine(t)}
      <span class="card-meta">${c ? `${dot(c.color)}<span class="grow">${esc(c.name)}</span>` : '<span class="grow"></span>'}${t.column !== 'done' && t.due ? `<span>${esc(friendly(t.due))}</span>` : ''}${t.column !== 'done' ? prioTag(t.priority) : ''}</span>
    </button>`);
  };

  return `
  <header class="head">
    <h1>Board</h1>
    <div class="head-actions">
      <label class="switch-label">Show Ideas <input type="checkbox" class="switch" data-change="show-ideas" ${s.showIdeas ? 'checked' : ''}></label>
      ${filterButton()}
    </div>
  </header>
  ${filterArea()}
  <div class="seg board-tabs" role="tablist" aria-label="Columns" style="--n:${cols.length}">
    ${cols.map((c) => `<button type="button" role="tab" class="${ui.boardCol === c.id ? 'on' : ''}" aria-selected="${ui.boardCol === c.id}" data-action="board-col" data-id="${c.id}">${esc(c.label)} <span class="count">${tasks.filter((t) => t.column === c.id).length}</span></button>`).join('')}
  </div>
  ${hiddenIdeas ? `<p class="muted small">${hiddenIdeas} idea${hiddenIdeas === 1 ? '' : 's'} resting out of sight. They're not late — they're just ideas.</p>` : ''}
  <div class="board" style="--n:${cols.length}">
    ${cols.map((c) => {
      const list = inCol(c.id);
      return `<section class="col ${ui.boardCol === c.id ? 'active' : ''}" data-col="${c.id}" aria-label="${esc(c.label)}">
        <div class="col-head"><span class="label">${esc(c.label)}</span><span class="count">${tasks.filter((t) => t.column === c.id).length}</span></div>
        ${list.length ? list.map(card).join('') : '<p class="empty small">Nothing here.</p>'}
      </section>`;
    }).join('')}
  </div>
  <p class="muted small hint">Tap a card to edit or move it. On iPad and Mac you can drag cards between columns.</p>`;
}

// ── HABITS ───────────────────────────────────────────────────
function viewHabits() {
  const s = S();
  const range = ui.habitRange;
  const t = today();
  const days = Array.from({ length: range }, (_, i) => addDays(t, i - range + 1));
  const cols = range === 28 ? 14 : range === 91 ? 13 : 28;
  return `
  <header class="head"><div>
    <h1>Habits</h1>
    <p class="muted">No streaks, no scores — just what happened. Tap a square to fix a day you forgot.</p>
  </div></header>
  <div class="seg" role="tablist" aria-label="Range" style="--n:3">
    ${[[28, '4 weeks'], [91, '3 months'], [364, 'Year']].map(([n, l]) => `<button type="button" role="tab" class="${range === n ? 'on' : ''}" aria-selected="${range === n}" data-action="range" data-id="${n}">${l}</button>`).join('')}
  </div>
  ${s.habits.map((h) => {
    const count = days.filter((d) => store.habitDone(d, h.id)).length;
    return `<section class="habit-card">
      <div class="section-head"><span class="habit-name">${esc(h.name)}</span><span class="muted small">${count} of ${range} days</span></div>
      <div class="grid" style="--cols:${cols}">
        ${days.map((d) => {
          const on = store.habitDone(d, h.id);
          return `<button type="button" class="cell ${on ? 'on' : ''} ${d === t ? 'today' : ''}" data-action="habit" data-habit="${esc(h.id)}" data-date="${d}" aria-pressed="${on}" aria-label="${esc(h.name)}, ${parseYmd(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}"></button>`;
        }).join('')}
      </div>
    </section>`;
  }).join('')}
  <div class="legend"><span><i class="cell on"></i>Done</span><span><i class="cell"></i>Not ticked — that's fine</span></div>`;
}

// ── SETTINGS ─────────────────────────────────────────────────
function syncSection() {
  const st = syncStatus;
  if (st.state === 'off') return `<p class="muted">Sync isn't set up yet, so everything is saved on this device only. Follow step 2 in README.md, then come back here to sign in.</p>`;
  if (st.state === 'loading') return '<p class="muted">Connecting…</p>';
  if (st.state === 'unavailable') return `<p class="muted">${esc(st.error)}</p>`;
  if (st.state === 'signed-out') return `
    <form class="stack" data-form="signin" autocomplete="on">
      <label class="field"><span class="label">Email</span><input type="email" name="email" autocomplete="username" required></label>
      <label class="field"><span class="label">Password</span><input type="password" name="password" autocomplete="current-password" minlength="6" required></label>
      <div class="btn-row">
        <button type="submit" class="btn primary" name="mode" value="in">Sign in</button>
        <button type="submit" class="btn" name="mode" value="up">Create account</button>
        <button type="submit" class="btn ghost" name="mode" value="reset" formnovalidate>Forgot password</button>
      </div>
      <p class="muted small">Use the same email and password on your iPhone, iPad and Mac.</p>
    </form>`;
  const line = st.state === 'error' ? `Problem syncing: ${esc(st.error)}`
    : st.offline ? 'Offline — changes are saved and will sync when you reconnect.'
    : st.pending ? 'Saving to the cloud…' : 'Synced';
  return `<div class="sync-ok"><span>${ICON.tick}</span><div><div>${line}</div><div class="muted small">${esc(st.email || '')}</div></div>
    <button type="button" class="btn small ghost" data-action="sign-out">Sign out</button></div>`;
}

function viewSettings() {
  const s = S();
  const toggle = (label, hint, key, on) => `<label class="toggle-row"><span><span class="toggle-title">${label}</span><span class="muted small">${hint}</span></span><input type="checkbox" class="switch" data-change="${key}" ${on ? 'checked' : ''}></label>`;
  const atCap = s.habits.length >= s.habitCap;
  return `
  <header class="head"><h1>Settings</h1></header>

  <section class="settings-block">
    <div class="label">Theme</div>
    <div class="skins" role="radiogroup" aria-label="Theme">
      ${Object.entries(THEMES).map(([key, th]) => {
        const c = th[effectiveTheme() === 'night' ? 'night' : 'day'];
        const on = skinOf() === key;
        return `<button type="button" role="radio" aria-checked="${on}" class="skin ${on ? 'on' : ''}" data-action="skin" data-id="${key}">
          <span class="skin-swatch" aria-hidden="true"><span style="background:${c.hero || c.bg}"></span><span style="background:${c.accent}"></span><span style="background:${c.state}"></span></span>
          <span class="skin-name">${esc(th.label)}</span><span class="skin-note">${esc(th.note)}</span>
        </button>`;
      }).join('')}
    </div>
    <p class="muted small">Same layout, different mood. Syncs to all your devices. Day and Night below still apply.</p>
  </section>

  <section class="settings-block">
    <div class="label">App icon</div>
    <div class="icon-picks" role="radiogroup" aria-label="App icon">
      ${Object.entries(THEMES).map(([key, th]) => `<button type="button" role="radio" aria-checked="${iconOf() === key}" class="icon-pick ${iconOf() === key ? 'on' : ''}" data-action="app-icon" data-id="${key}">
        <img src="icons/${key}/icon.svg" alt="" width="56" height="56"><span>${esc(th.label)}</span></button>`).join('')}
    </div>
    <details class="howto">
      <summary>How to change the Home Screen icon</summary>
      <ol>
        <li>Choose an icon above.</li>
        <li>Press and hold the Desk tile on your Home Screen → <b>Remove App</b> → <b>Remove from Home Screen</b>.</li>
        <li>Open the app's address in Safari → Share → <b>Add to Home Screen</b>. The preview shows your new icon.</li>
      </ol>
      <p>Your tasks are synced, so nothing is lost. iPhone saves the icon when the tile is added, which is why this step is needed.</p>
    </details>
  </section>

  <section class="settings-block">
    <div class="label">Appearance</div>
    <div class="seg" role="radiogroup" aria-label="Appearance" style="--n:3">
      ${[['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${s.appearance === v}" class="${s.appearance === v ? 'on' : ''}" data-action="appearance" data-id="${v}">${l}</button>`).join('')}
    </div>
    <p class="muted small">Auto follows your iPhone / Mac setting.</p>
  </section>

  <section class="settings-block card-list">
    ${toggle('Busy mode', `Top ${s.busyMustCount} Musts (soonest first) + core habits`, 'busy', s.busyMode)}
    ${toggle('Show Ideas on Board', 'Off = focus on things to action', 'show-ideas', s.showIdeas)}
    ${toggle('Hide Work outside work hours', `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].filter((_, i) => s.workHours.days.includes(i)).join(', ')} ${s.workHours.start}:00–${s.workHours.end}:00`, 'hide-work', s.hideWorkOutsideHours)}
    <div class="inline-fields">
      <label>Work starts <input type="number" min="0" max="23" value="${s.workHours.start}" data-change="work-start"></label>
      <label>ends <input type="number" min="1" max="24" value="${s.workHours.end}" data-change="work-end"></label>
    </div>
  </section>

  <section class="settings-block card-list">
    <div class="toggle-row"><span><span class="toggle-title">Today's list size</span><span class="muted small">How many things today can hold (the closed list)</span></span>
      <input type="number" class="num" min="1" max="5" value="${pickCap()}" data-change="pick-cap" aria-label="Today's list size"></div>
    <div class="toggle-row"><span><span class="toggle-title">Evening close-down</span><span class="muted small">Offer "Close the day" from this time</span></span>
      <select data-change="shutdown-hour" aria-label="Evening close-down time">${[['', 'Off'], ...[17, 18, 19, 20, 21, 22].map((h) => [h, `${h}:00`])].map(([v, l]) => `<option value="${v}" ${String(s.shutdownHour ?? '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="toggle-row"><span><span class="toggle-title">Weekly reset day</span><span class="muted small">${s.lastReset ? `Last done ${esc(friendly(s.lastReset))}` : 'Not done yet'}</span></span>
      <select data-change="reset-day" aria-label="Weekly reset day">${[[0, 'Sunday'], [1, 'Monday'], [5, 'Friday'], [6, 'Saturday']].map(([v, l]) => `<option value="${v}" ${(s.resetDay ?? 0) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="btn-row" style="padding-top:12px">
      <button type="button" class="btn" data-action="reset-open">Weekly reset now</button>
      <button type="button" class="btn" data-action="shutdown-open">Close the day now</button>
    </div>
  </section>

  <section class="settings-block">
    <div class="section-head"><span class="label">Habits</span><span class="count">${s.habits.length} / max ${s.habitCap}</span></div>
    <p class="muted small">Star = core habit (shown in Busy mode).</p>
    <div class="edit-list">
      ${s.habits.map((h, i) => `<div class="edit-row">
        <button type="button" class="icon-btn small ${h.core ? 'starred' : ''}" data-action="habit-core" data-id="${i}" aria-pressed="${!!h.core}" aria-label="Core habit: ${esc(h.name)}">${ICON.star}</button>
        <input value="${esc(h.name)}" data-change="habit-name" data-id="${i}" aria-label="Habit name">
        <button type="button" class="icon-btn small" data-action="habit-remove" data-id="${i}" aria-label="Remove ${esc(h.name)}">${ICON.x}</button>
      </div>`).join('')}
    </div>
    <div class="btn-row">
      <button type="button" class="btn" data-action="habit-add" ${atCap ? 'disabled' : ''}>+ Add habit</button>
      <label class="inline">Max <input type="number" min="1" max="12" value="${s.habitCap}" data-change="habit-cap"></label>
    </div>
  </section>

  <section class="settings-block">
    <div class="label">Categories</div>
    <div class="edit-list">
      ${s.categories.map((c, i) => `<div class="edit-row">
        <button type="button" class="swatch-btn" data-action="cat-color" data-id="${i}" aria-label="Change colour of ${esc(c.name)}">${dot(c.color)}</button>
        <input value="${esc(c.name)}" data-change="cat-name" data-id="${i}" aria-label="Category name">
        <button type="button" class="icon-btn small" data-action="cat-remove" data-id="${i}" aria-label="Remove ${esc(c.name)}">${ICON.x}</button>
      </div>`).join('')}
    </div>
    <button type="button" class="btn" data-action="cat-add">+ Add category</button>
  </section>

  <section class="settings-block">
    <div class="label">Sync</div>
    ${syncSection()}
  </section>

  <section class="settings-block">
    <div class="label">Suggestions</div>
    <p class="muted small">Each morning Claude checks your personal Gmail and suggests up to 5 tasks. Write rules in plain English — one per line — to steer it.</p>
    <label class="field"><span class="label">Your rules</span>
      <textarea rows="4" data-change="sugg-rules" placeholder="e.g. Ignore Amazon dispatch emails&#10;Anything from school is at least a Should">${esc(s.suggestionRules)}</textarea></label>
    ${learned.length ? `<div class="label">Learned from what you dismiss</div>
      <div class="edit-list">${learned.map((r, i) => `<div class="edit-row"><span class="grow learned">${esc(r)}</span><button type="button" class="icon-btn small" data-action="learned-remove" data-id="${i}" aria-label="Forget this rule">${ICON.x}</button></div>`).join('')}</div>` : ''}
    <p class="muted small">${suggState.error ? `Last fetch failed: ${esc(suggState.error)}` : suggState.checkedAt ? `Last collected ${new Date(suggState.checkedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.` : 'Needs the helper below.'}</p>
  </section>

  <section class="settings-block">
    <div class="label">Suggestions helper</div>
    <p class="muted small">Your helper's address and password (see worker/README.md).</p>
    <label class="field"><span class="label">Helper address</span><input type="text" inputmode="url" name="desk-helper-address" value="${esc(s.calendar.url)}" data-change="cal-url" placeholder="https://…workers.dev" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true"></label>
    <label class="field"><span class="label">Helper password</span><input type="password" name="desk-helper-key" value="${esc(s.calendar.token)}" data-change="cal-token" autocomplete="off" data-1p-ignore data-lpignore="true"></label>
    ${s.calendar.url ? `<button type="button" class="btn" data-action="cal-refresh">Check now</button>
      <p class="muted small">${calendar.state === 'off' ? 'Connected. (No calendars set up — that\'s fine.)' : calendar.state === 'ok' ? `Last checked ${new Date(calendar.checkedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.` : calendar.state === 'error' ? `Last check failed: ${esc(calendar.error)}` : ''}</p>` : ''}
  </section>

  <section class="settings-block">
    <div class="label">Backup</div>
    <div class="btn-row">
      <button type="button" class="btn" data-action="export">Export backup</button>
      <label class="btn">Import backup<input type="file" accept="application/json,.json" data-change="import" class="sr-only"></label>
    </div>
    <p class="muted small">A monthly export saved to iCloud Drive is a good safety net.</p>
  </section>
  <p class="muted small version">Daily Desk ${APP_VERSION}</p>`;
}

// ── EDIT SHEET ───────────────────────────────────────────────
let sheetSteps = [];
function renderSteps() {
  const box = $('#steps-box');
  if (!box) return;
  box.innerHTML = sheetSteps.map((st, i) => `<div class="step-row">
    <button type="button" class="check mini ${st.done ? 'on' : ''}" data-action="step-toggle" data-i="${i}" aria-label="${st.done ? 'Untick' : 'Tick'} step: ${esc(st.text)}">${st.done ? ICON.tick : ''}</button>
    <span class="step-text ${st.done ? 'done' : ''}">${esc(st.text)}</span>
    <button type="button" class="icon-btn small" data-action="step-remove" data-i="${i}" aria-label="Remove step">${ICON.x}</button>
  </div>`).join('');
  const tip = $('#sheet .tip');
  if (tip) tip.hidden = sheetSteps.length > 0;
  const input = $('#step-input');
  if (input) input.placeholder = sheetSteps.length ? 'Add another step' : "What's the first step?";
}
function addStepFromInput() {
  const input = $('#step-input');
  const text = input?.value.trim();
  if (!text) return false;
  sheetSteps.push({ id: Date.now().toString(36) + sheetSteps.length, text, done: false });
  input.value = '';
  renderSteps();
  return true;
}

function openSheet(id, preset = {}, opts = {}) {
  const s = S();
  const t = id ? store.get().tasks[id] : { title: '', notes: '', category: null, priority: null, due: null, column: 'next', ...preset };
  if (!t) return;
  sheetSteps = (t.steps || []).map((x) => ({ ...x }));
  const vague = id && isVague(t.title) && !sheetSteps.length && t.column !== 'done';
  const radio = (name, value, label, checked, extra = '') =>
    `<label class="opt"><input type="radio" name="${name}" value="${esc(value)}" ${checked ? 'checked' : ''}><span>${extra}${esc(label)}</span></label>`;
  const sheet = $('#sheet');
  sheet.innerHTML = `<form class="sheet-body" data-form="sheet" data-id="${id || ''}" autocomplete="off">
    <div class="grabber" aria-hidden="true"></div>
    <label class="field"><span class="label">${id ? 'Task' : 'New task'}</span>
      <input name="title" required value="${esc(t.title)}" placeholder="What needs doing?" class="big"></label>
    <fieldset class="field"><legend class="label">Category</legend>
      <div class="opts wrap">${radio('category', '', 'None', !t.category)}${s.categories.map((c) => radio('category', c.id, c.name, t.category === c.id, dot(c.color))).join('')}</div>
    </fieldset>
    <fieldset class="field"><legend class="label">Priority</legend>
      <div class="opts seg-like" style="--n:4">${radio('priority', '', 'None', !t.priority)}${PRIORITIES.map((p) => radio('priority', p.id, p.label, t.priority === p.id)).join('')}</div>
    </fieldset>
    <div class="field"><label class="label" for="sheet-due">Due</label>
      <div class="due-row">
        <input type="date" id="sheet-due" name="due" value="${t.due || ''}">
        <button type="button" class="btn small" data-due="0">Today</button>
        <button type="button" class="btn small" data-due="1">Tomorrow</button>
        <button type="button" class="btn small ghost" data-due="">Clear</button>
      </div>
    </div>
    <div class="field"><span class="label">Steps</span>
      ${vague ? '<p class="tip">Short and a bit vague? Add the first step — it makes starting much easier.</p>' : ''}
      <div id="steps-box" class="steps"></div>
      <div class="step-add"><label class="sr-only" for="step-input">Add a step</label><input id="step-input" enterkeyhint="done" autocomplete="off"><button type="button" class="btn small" data-action="step-add">Add</button></div>
    </div>
    <fieldset class="field"><legend class="label">Column</legend>
      <div class="opts seg-like" style="--n:4">${COLUMNS.map((c) => radio('column', c.id, c.label, t.column === c.id)).join('')}</div>
    </fieldset>
    <label class="field"><span class="label">Notes</span><textarea name="notes" rows="3">${esc(t.notes)}</textarea></label>
    <div class="sheet-actions">
      ${id ? `<button type="button" class="btn ghost" data-action="sheet-delete" data-id="${id}">Delete</button>` : ''}
      <span class="grow"></span>
      <button type="button" class="btn" data-action="sheet-close">Cancel</button>
      <button type="submit" class="btn primary">Save</button>
    </div>
  </form>`;
  renderSteps();
  sheet.showModal();
  if (opts.focusSteps) setTimeout(() => $('#step-input')?.focus(), 50);
  else if (!id) setTimeout(() => sheet.querySelector('input[name=title]').focus(), 50);
}

function saveSheet(form) {
  const fd = new FormData(form);
  const fields = {
    title: String(fd.get('title') || '').trim(),
    notes: String(fd.get('notes') || ''),
    category: fd.get('category') || null,
    priority: fd.get('priority') || null,
    due: fd.get('due') || null,
    column: fd.get('column') || 'next'
  };
  if (!fields.title) return;
  addStepFromInput();
  fields.steps = sheetSteps;
  if (fields.column !== 'done' && sheetSteps.length && sheetSteps.every((x) => x.done)) fields.column = 'done';
  const id = form.dataset.id;
  if (id) store.updateTask(id, fields);
  else store.addTask(fields);
  $('#sheet').close();
}

// ── Capture bar ──────────────────────────────────────────────
function capturePreview() {
  const input = $('#capture-input');
  const box = $('#capture-preview');
  const q = input.value.trim();
  if (!q) { box.innerHTML = ''; return; }
  const p = parseQuick(q, S().categories);
  const c = catOf(p.category);
  const bits = [
    c ? `<span class="pchip">${dot(c.color)}${esc(c.name)}</span>` : '',
    p.due ? `<span class="pchip">${esc(friendly(p.due))}</span>` : '',
    p.priority ? `<span class="pchip">${prioLabel(p.priority)}</span>` : ''
  ].join('');
  box.innerHTML = bits ? `<span class="muted small">Understood as</span>${bits}` : '';
}

function addFromCapture(text) {
  const p = parseQuick(text, S().categories);
  if (!p.title) return;
  const column = p.category === 'ideas' ? 'ideas' : 'next';
  const id = store.addTask({ ...p, column });
  const actions = [];
  if (column !== 'ideas' && openPickCount() < pickCap()) actions.push({ label: `Add to today's ${pickCap()}`, run: () => togglePick(id) });
  if (isVague(p.title)) actions.push({ label: 'First step', run: () => openSheet(id, {}, { focusSteps: true }) });
  toast(p.due === today() ? 'Added for today' : p.due ? `Added for ${friendly(p.due)}` : `Added to ${colLabel(column)}`, actions);
}

// ── Calendar helper ──────────────────────────────────────────
async function loadCalendar(force = false) {
  const { url, token } = S().calendar;
  if (!url) { calendar = { state: 'idle', events: [], errors: [] }; return; }
  const key = 'dailydesk.cal';
  if (!force) {
    try {
      const c = JSON.parse(sessionStorage.getItem(key));
      if (c && c.date === today() && Date.now() - c.checkedAt < 10 * 60 * 1000) { calendar = c; render(); return; }
    } catch { /* ignore */ }
  }
  calendar = { ...calendar, state: 'loading' };
  render();
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/?days=1`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(res.status === 401 ? 'wrong helper password' : `helper replied ${res.status}`);
    const data = await res.json();
    if (data.configured === false) {
      calendar = { state: 'off', date: today(), checkedAt: Date.now(), events: [], errors: [] };
      try { sessionStorage.setItem(key, JSON.stringify(calendar)); } catch { /* ignore */ }
      render();
      return;
    }
    const day = (data.days || [])[0] || { events: [] };
    calendar = { state: 'ok', date: today(), checkedAt: Date.now(), events: day.events || [], errors: data.errors || [] };
    try { sessionStorage.setItem(key, JSON.stringify(calendar)); } catch { /* ignore */ }
  } catch (e) {
    calendar = { state: 'error', events: [], errors: [], error: e.message || 'could not reach the helper' };
  }
  render();
}

// ── Suggestions (via the helper) ─────────────────────────────
// The 6:30am Claude check posts suggestions to the helper; the app
// collects them here. The app also shares a small "context" (open task
// titles, what you accepted/dismissed, your rules) so the check can
// avoid duplicates and learn what you don't want.
let learned = [];
let suggState = {};
const helperBase = () => S().calendar.url.replace(/\/$/, '');
const helperHeaders = (json) => ({ Authorization: `Bearer ${S().calendar.token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) });

async function loadSuggestions(announce = false) {
  if (!S().calendar.url) return;
  try {
    const res = await fetch(`${helperBase()}/suggestions`, { headers: helperHeaders() });
    if (!res.ok) throw new Error(res.status === 401 ? 'wrong helper password' : `helper replied ${res.status}`);
    const data = await res.json();
    const removed = new Set(S().learnedRulesRemoved || []);
    learned = (data.learned || []).filter((r) => !removed.has(r));
    suggState = { checkedAt: Date.now() };
    const added = store.addSuggestions(data.suggestions || []);
    if (announce) toast(added ? `${added} new suggestion${added > 1 ? 's' : ''} on Today` : 'No new suggestions');
  } catch (e) {
    suggState = { error: e.message || 'could not reach the helper' };
    if (announce) toast('Could not reach the helper');
  }
  if (currentView() === 'settings') render();
}

function buildContext() {
  const st = store.get();
  const tasks = Object.values(st.tasks).filter((t) => !t.deleted);
  const cutoff = Date.now() - 30 * 864e5;
  const sugg = Object.values(st.suggestions).filter((x) => x.status && (x.updatedAt || 0) > cutoff);
  return {
    updatedAt: new Date().toISOString(),
    categories: S().categories.map((c) => ({ id: c.id, name: c.name })),
    openTasks: tasks.filter((t) => t.column !== 'done').slice(-150).map((t) => ({ title: t.title, category: t.category, due: t.due, priority: t.priority })),
    recentlyDone: tasks.filter((t) => t.column === 'done' && (t.doneAt || 0) > Date.now() - 14 * 864e5).map((t) => t.title),
    accepted: sugg.filter((x) => x.status === 'accepted').map((x) => ({ title: x.title, source: x.source, reason: x.reason })),
    dismissed: sugg.filter((x) => x.status === 'dismissed').map((x) => ({ title: x.title, source: x.source, reason: x.reason })),
    rules: S().suggestionRules || '',
    removedLearnedRules: S().learnedRulesRemoved || [],
    // For the Home Screen widget (docs/widget): this week's focus and today's list.
    weekOf: mondayOf(today()),
    weekFocus: ((store.getPlan(weekKey()) || {}).focus || []).filter(Boolean),
    today: today(),
    todayPicks: pickedIds().map((id) => ({ title: liveTask(id).title, done: liveTask(id).column === 'done' })),
    widgetTheme: { name: skinOf(), day: THEMES[skinOf()].day, night: THEMES[skinOf()].night }
  };
}

let contextTimer = null;
let lastContext = '';
function scheduleContextPush() {
  if (!S().calendar.url) return;
  clearTimeout(contextTimer);
  contextTimer = setTimeout(async () => {
    const body = JSON.stringify(buildContext());
    const sig = body.replace(/"updatedAt":"[^"]*",/, '');
    if (sig === lastContext) return;
    try {
      const res = await fetch(`${helperBase()}/context`, { method: 'PUT', headers: helperHeaders(true), body });
      if (res.ok) lastContext = sig;
    } catch { /* try again on the next change */ }
  }, 4000);
}

// ── Theme ────────────────────────────────────────────────────
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function effectiveTheme() {
  const a = S().appearance;
  return a === 'auto' ? (darkQuery.matches ? 'night' : 'day') : a;
}
const skinOf = () => (THEMES[S().skin] ? S().skin : 'paper');
const iconOf = () => (THEMES[S().appIcon] ? S().appIcon : 'paper');

// The Home Screen icon. iPhone reads these links when you tap "Add to Home
// Screen", so a new choice shows after removing and re-adding the tile.
function applyIcon() {
  const k = iconOf();
  const set = (id, href) => { const el = $(id); if (el && el.getAttribute('href') !== href) el.setAttribute('href', href); };
  set('#app-icon', `icons/${k}/apple-touch-icon.png`);
  set('#app-favicon', `icons/${k}/icon.svg`);
  set('#app-manifest', `manifest-${k}.webmanifest`);
}
function applyTheme() {
  const root = document.documentElement;
  const skin = skinOf();
  root.dataset.theme = S().appearance;
  if (skin === 'paper') delete root.dataset.skin; else root.dataset.skin = skin;
  // Load a theme's fonts only when it's in use.
  const fonts = THEMES[skin].fonts;
  const link = $('#skin-fonts');
  if (fonts && link.getAttribute('href') !== fonts) link.setAttribute('href', fonts);
  applyIcon();
  const mode = THEMES[skin][effectiveTheme() === 'night' ? 'night' : 'day'];
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.setAttribute('content', mode.hero || mode.bg));
}
darkQuery.addEventListener?.('change', () => render());

// ── Render ───────────────────────────────────────────────────
const VIEWS = { today: viewToday, board: viewBoard, habits: viewHabits, settings: viewSettings, reset: viewReset, shutdown: viewShutdown };
function currentView() {
  const v = location.hash.slice(1);
  return VIEWS[v] ? v : 'today';
}

function render() {
  applyTheme();
  const v = currentView();
  const main = $('#view');
  const scroll = window.scrollY;
  main.innerHTML = VIEWS[v]();
  main.className = `view view-${v}`;
  window.scrollTo(0, scroll);
  document.querySelectorAll('.nav a').forEach((a) => {
    const on = a.dataset.view === v;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const shaping = v === 'today' && ui.scope === 'today' && !todayPlan().shaped && !todayPlan().closed;
  const showCapture = (v === 'today' && !S().busyMode && !shaping) || v === 'board';
  $('#capture').hidden = !showCapture;
  document.body.classList.toggle('has-capture', showCapture);
}

// ── Events ───────────────────────────────────────────────────
document.addEventListener('click', (e) => {
  const dueBtn = e.target.closest('[data-due]');
  if (dueBtn) {
    const input = $('#sheet-due');
    input.value = dueBtn.dataset.due === '' ? '' : addDays(today(), Number(dueBtn.dataset.due));
    return;
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const { action, id } = el.dataset;
  const s = S();
  const tasks = store.get().tasks;

  switch (action) {
    case 'filter': setUi({ filter: id }); break;
    case 'toggle-done': {
      const tk = tasks[id];
      if (!tk) break;
      const idx = tk.column === 'done' ? -1 : (tk.steps || []).findIndex((x) => !x.done);
      if (idx >= 0) {
        const steps = tk.steps.map((x, i) => (i === idx ? { ...x, done: true } : x));
        const rest = steps.filter((x) => !x.done);
        if (rest.length) { store.updateTask(id, { steps }); toast(`Step done · next: ${rest[0].text}`); }
        else { store.updateTask(id, { steps, column: 'done' }); toast('All steps done'); }
        break;
      }
      const wasDone = tk.column === 'done';
      store.toggleDone(id);
      if (!wasDone) toast(pickedIds().includes(id) && openPickCount() === 0 ? `All of today's ${pickCap()} done` : 'Done');
      break;
    }
    case 'pick': togglePick(id); break;
    case 'shape-open': store.updatePlan(dayKey(), { shaped: false }); setUi({ scope: 'today' }); window.scrollTo(0, 0); break;
    case 'shape-done': store.updatePlan(dayKey(), { shaped: true }); setUi({ shapeAll: false }); window.scrollTo(0, 0); break;
    case 'shape-all': setUi({ shapeAll: true }); break;
    case 'filters-toggle': setUi({ filtersOpen: !ui.filtersOpen }); break;
    case 'else-toggle': setUi({ elseOpen: !(ui.elseOpen ?? pickedIds().length === 0) }); break;
    case 'nudge-dismiss': setUi({ nudgeDismissed: today() }); gapDays = 0; break;
    case 'reset-snooze': setUi({ resetSnoozed: today() }); break;
    case 'shutdown-snooze': setUi({ shutdownSnoozed: today() }); break;
    case 'reset-open': Object.assign(reset, { step: 0, queue: [], i: 0 }); gapDays = 0; location.hash = 'reset'; break;
    case 'reset-begin': Object.assign(reset, { step: 1, queue: staleTasks().map((x) => x.id), i: 0 }); render(); window.scrollTo(0, 0); break;
    case 'reset-next': reset.step++; render(); window.scrollTo(0, 0); break;
    case 'reset-act': {
      const tk = tasks[id];
      const how = el.dataset.do;
      if (tk) {
        if (how === 'keep') store.updateTask(id, tk.due && tk.due < today() ? { due: null } : {});
        if (how === 'tomorrow') store.updateTask(id, { due: addDays(today(), 1) });
        if (how === 'nextweek') store.updateTask(id, { due: addDays(mondayOf(today()), 7) });
        if (how === 'someday') store.updateTask(id, { due: null, column: 'ideas' });
        if (how === 'letgo') deleteWithUndo(id);
      }
      reset.i++;
      render();
      break;
    }
    case 'reset-rest': {
      const rest = reset.queue.slice(reset.i).filter((x) => liveTask(x) && liveTask(x).column !== 'done');
      rest.forEach((x) => store.updateTask(x, { due: null, column: 'ideas' }));
      toast(`${rest.length} moved to Someday`);
      reset.i = reset.queue.length;
      reset.step = 2;
      render();
      window.scrollTo(0, 0);
      break;
    }
    case 'shutdown-open': location.hash = 'shutdown'; break;
    case 'close-act': {
      if (el.dataset.do === 'tomorrow') {
        store.updateTask(id, { due: addDays(today(), 1) });
        togglePick(id, addDays(today(), 1));
        toast("Moved to tomorrow");
      } else {
        store.updateTask(id, { due: null });
        toast('Let go — kept on the Board, no date');
      }
      const picks = todayPlan().picks || [];
      if (picks.includes(id)) store.updatePlan(dayKey(), { picks: picks.filter((x) => x !== id) });
      break;
    }
    case 'day-reopen': store.updatePlan(dayKey(), { closed: false }); break;
    case 'step-add': addStepFromInput(); $('#step-input')?.focus(); break;
    case 'step-toggle': { const i = Number(el.dataset.i); sheetSteps[i].done = !sheetSteps[i].done; renderSteps(); break; }
    case 'step-remove': sheetSteps.splice(Number(el.dataset.i), 1); renderSteps(); break;
    case 'edit': if (!dragging) openSheet(id); break;
    case 'habit': store.toggleHabit(el.dataset.date || today(), el.dataset.habit); break;
    case 'theme': store.updateSettings({ appearance: effectiveTheme() === 'night' ? 'day' : 'night' }); break;
    case 'busy-on': store.updateSettings({ busyMode: true }); window.scrollTo(0, 0); break;
    case 'busy-off': store.updateSettings({ busyMode: false }); break;
    case 'musts-toggle': setUi({ mustsExpanded: !ui.mustsExpanded }); break;
    case 'carry-today': store.updateTask(id, { due: today() }); break;
    case 'let-go': store.updateTask(id, { due: null }); toast('Kept on the Board, no date'); break;
    case 'board-col': setUi({ boardCol: id }); break;
    case 'scope': setUi({ scope: id }); window.scrollTo(0, 0); break;
    case 'range': setUi({ habitRange: Number(id) }); break;
    case 'go': location.hash = id; break;
    case 'appearance': store.updateSettings({ appearance: id }); break;
    case 'skin': store.updateSettings({ skin: id }); toast(`${THEMES[id].label} theme`); break;
    case 'app-icon': store.updateSettings({ appIcon: id }); toast(`${THEMES[id].label} icon chosen — re-add the tile to see it`); break;
    case 'sugg-expand': setUi({ suggExpanded: true }); break;
    case 'sugg-accept': {
      const x = store.get().suggestions[id];
      if (!x) break;
      if (hasTaskTitled(x.title)) { store.updateSuggestion(id, { status: 'accepted' }); toast('Already on your list'); break; }
      store.addTask({ title: x.title, category: x.category || null, priority: x.priority || null, due: x.due || null, column: x.column || 'next', notes: [x.reason, x.source].filter(Boolean).join(' — ') });
      store.updateSuggestion(id, { status: 'accepted' });
      toast(x.due === today() ? 'Added to Today' : x.due ? `Added to ${colLabel(x.column || 'next')} · due ${friendly(x.due)}` : `Added to ${colLabel(x.column || 'next')}`);
      break;
    }
    case 'swipe-delete': deleteWithUndo(id); break;
    case 'sugg-dismiss': store.updateSuggestion(id, { status: 'dismissed' }); break;
    case 'habit-core': {
      const habits = s.habits.map((h, i) => (i === Number(id) ? { ...h, core: !h.core } : h));
      store.updateSettings({ habits });
      break;
    }
    case 'habit-remove': {
      const h = s.habits[Number(id)];
      if (h && confirm(`Remove "${h.name}"? Its history stays saved.`)) store.updateSettings({ habits: s.habits.filter((_, i) => i !== Number(id)) });
      break;
    }
    case 'habit-add': {
      if (s.habits.length >= s.habitCap) break;
      const name = prompt('New habit');
      if (name && name.trim()) store.updateSettings({ habits: [...s.habits, { id: 'h' + Date.now().toString(36), name: name.trim(), core: false }] });
      break;
    }
    case 'cat-color': {
      const i = Number(id);
      const cur = CATEGORY_COLOURS.indexOf(s.categories[i].color);
      const categories = s.categories.map((c, j) => (j === i ? { ...c, color: CATEGORY_COLOURS[(cur + 1) % CATEGORY_COLOURS.length] } : c));
      store.updateSettings({ categories });
      break;
    }
    case 'cat-remove': {
      const c = s.categories[Number(id)];
      if (c && confirm(`Remove the "${c.name}" category? Its tasks stay, just uncategorised.`)) store.updateSettings({ categories: s.categories.filter((_, i) => i !== Number(id)) });
      break;
    }
    case 'cat-add': {
      const name = prompt('New category');
      if (name && name.trim()) {
        const used = new Set(s.categories.map((c) => c.color));
        const color = CATEGORY_COLOURS.find((c) => !used.has(c)) || 'grey';
        store.updateSettings({ categories: [...s.categories, { id: 'c' + Date.now().toString(36), name: name.trim(), color }] });
      }
      break;
    }
    case 'export': {
      const blob = new Blob([store.exportData()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `daily-desk-backup-${today()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      break;
    }
    case 'cal-refresh': loadCalendar(true); loadSuggestions(true); break;
    case 'learned-remove': {
      const rule = learned[Number(id)];
      if (rule) { store.updateSettings({ learnedRulesRemoved: [...(s.learnedRulesRemoved || []), rule] }); learned = learned.filter((r) => r !== rule); render(); }
      break;
    }
    case 'sign-out': syncApi?.signOut(); break;
    case 'sheet-close': $('#sheet').close(); break;
    case 'sheet-delete': {
      $('#sheet').close(); deleteWithUndo(id);
      break;
    }
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target;
  const key = el.dataset.change;
  if (!key) return;
  const s = S();
  const i = Number(el.dataset.id);
  switch (key) {
    case 'show-ideas': store.updateSettings({ showIdeas: el.checked }); break;
    case 'busy': store.updateSettings({ busyMode: el.checked }); break;
    case 'hide-work': store.updateSettings({ hideWorkOutsideHours: el.checked }); break;
    case 'work-start': store.updateSettings({ workHours: { ...s.workHours, start: Math.min(23, Math.max(0, Number(el.value) || 0)) } }); break;
    case 'work-end': store.updateSettings({ workHours: { ...s.workHours, end: Math.min(24, Math.max(1, Number(el.value) || 17)) } }); break;
    case 'habit-name': if (el.value.trim()) store.updateSettings({ habits: s.habits.map((h, j) => (j === i ? { ...h, name: el.value.trim() } : h)) }); break;
    case 'habit-cap': store.updateSettings({ habitCap: Math.min(12, Math.max(1, Number(el.value) || 6)) }); break;
    case 'cat-name': if (el.value.trim()) store.updateSettings({ categories: s.categories.map((c, j) => (j === i ? { ...c, name: el.value.trim() } : c)) }); break;
    case 'cal-url': {
      const url = el.value.trim();
      // Guard against autofill dropping an email or username in here.
      if (url && !/^https:\/\/[^\s@]+$/i.test(url)) {
        toast('That doesn\'t look like the helper address — it should start with https://');
        el.value = s.calendar.url;
        break;
      }
      store.updateSettings({ calendar: { ...s.calendar, url } }); loadCalendar(true); loadSuggestions();
      break;
    }
    case 'cal-token': {
      const token = el.value.trim();
      if (!token && s.calendar.token && !confirm('Clear the helper password?')) { el.value = s.calendar.token; break; }
      store.updateSettings({ calendar: { ...s.calendar, token } }); loadCalendar(true); loadSuggestions();
      break;
    }
    case 'sugg-rules': store.updateSettings({ suggestionRules: el.value }); break;
    case 'pick-cap': store.updateSettings({ dayPickCount: Math.min(5, Math.max(1, Number(el.value) || 3)) }); break;
    case 'shutdown-hour': store.updateSettings({ shutdownHour: el.value === '' ? null : Number(el.value) }); break;
    case 'reset-day': store.updateSettings({ resetDay: Number(el.value) }); break;
    case 'reset-date': if (el.value) { store.updateTask(el.dataset.id, { due: el.value }); reset.i++; render(); } break;
    case 'close-date': if (el.value) {
      store.updateTask(el.dataset.id, { due: el.value });
      const picks = todayPlan().picks || [];
      if (picks.includes(el.dataset.id)) store.updatePlan(dayKey(), { picks: picks.filter((x) => x !== el.dataset.id) });
      toast(`Moved to ${friendly(el.value)}`);
    } break;
    case 'import': {
      const file = el.files?.[0];
      if (!file) break;
      if (!confirm('Replace everything in the app with this backup?')) break;
      try { store.importData(await file.text()); toast('Backup restored'); } catch (err) { alert(err.message); }
      break;
    }
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target;
  const kind = form.dataset.form;
  if (!kind) return;
  e.preventDefault();
  if (kind === 'capture') {
    const input = $('#capture-input');
    const q = input.value.trim();
    if (!q) { openSheet(null); return; }
    addFromCapture(q);
    input.value = '';
    capturePreview();
  } else if (kind === 'dump') {
    const input = form.querySelector('input');
    const q = input.value.trim();
    if (!q) return;
    store.addTask({ title: q, column: 'ideas' });
    input.value = '';
    toast('Parked in Ideas');
  } else if (kind === 'shape-new') {
    const input = form.querySelector('input');
    const p = parseQuick(input.value.trim(), S().categories);
    if (!p.title) return;
    const id = store.addTask({ ...p, column: 'next' });
    togglePick(id);
    input.value = '';
  } else if (kind === 'reset-focus') {
    const fd = new FormData(form);
    store.updatePlan(weekKey(), { focus: [0, 1, 2].map((i) => String(fd.get(`f${i}`) || '').trim()).filter(Boolean) });
    store.updateSettings({ lastReset: today() });
    reset.step = 4;
    render();
    window.scrollTo(0, 0);
  } else if (kind === 'close-day') {
    const lines = String(new FormData(form).get('mind') || '').split('\n').map((x) => x.trim()).filter(Boolean);
    lines.forEach((title) => store.addTask({ title, column: 'ideas' }));
    store.updatePlan(dayKey(), { closed: true, closedAt: Date.now() });
    window.scrollTo(0, 0);
  } else if (kind === 'sheet') {
    saveSheet(form);
  } else if (kind === 'signin' && syncApi) {
    const fd = new FormData(form);
    const mode = e.submitter?.value || 'in';
    const email = String(fd.get('email') || '').trim();
    const pw = String(fd.get('password') || '');
    try {
      if (mode === 'reset') { if (!email) { alert('Type your email first.'); return; } await syncApi.resetPassword(email); toast('Reset email sent'); }
      else if (mode === 'up') await syncApi.signUp(email, pw);
      else await syncApi.signIn(email, pw);
    } catch (err) {
      alert((err.code || err.message || 'Something went wrong').replace('auth/', '').replace(/-/g, ' '));
    }
  }
});

$('#capture-input').addEventListener('input', capturePreview);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'step-input') { e.preventDefault(); addStepFromInput(); }
});

// Close the sheet when tapping the dimmed backdrop.
$('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') e.target.close(); });

// Drag & drop between board columns (iPad / Mac).
let dragging = false;
document.addEventListener('dragstart', (e) => {
  const card = e.target.closest?.('[data-drag]');
  if (!card) return;
  dragging = true;
  e.dataTransfer.setData('text/plain', card.dataset.drag);
  e.dataTransfer.effectAllowed = 'move';
  card.classList.add('dragging');
});
document.addEventListener('dragend', (e) => {
  e.target.closest?.('[data-drag]')?.classList.remove('dragging');
  document.querySelectorAll('.col.drop').forEach((c) => c.classList.remove('drop'));
  setTimeout(() => { dragging = false; }, 50);
});
document.addEventListener('dragover', (e) => {
  const col = e.target.closest?.('.col');
  if (!col) return;
  e.preventDefault();
  document.querySelectorAll('.col.drop').forEach((c) => c !== col && c.classList.remove('drop'));
  col.classList.add('drop');
});
document.addEventListener('drop', (e) => {
  const col = e.target.closest?.('.col');
  if (!col) return;
  e.preventDefault();
  const id = e.dataTransfer.getData('text/plain');
  if (id && store.get().tasks[id]) store.updateTask(id, { column: col.dataset.col });
});

window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// Re-check the day and calendar when the app comes back to the front.
let lastDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (today() !== lastDay) { lastDay = today(); ui.mustsExpanded = false; ui.elseOpen = undefined; ui.shapeAll = false; }
  noteOpen();
  render();
  loadCalendar();
  loadSuggestions();
});
setInterval(() => { if (today() !== lastDay) { lastDay = today(); render(); loadCalendar(true); } }, 60 * 1000);

// Swipe gesture: follows the finger, locks to horizontal after a few px
// so normal scrolling is untouched.
const swipe = { el: null, body: null, x0: 0, y0: 0, dx: 0, base: 0, mode: null, opened: null };
const REVEAL = 88;
function closeOpenSwipe(except) {
  if (swipe.opened && swipe.opened !== except) {
    swipe.opened.querySelector('.swipe-body').style.transform = '';
    swipe.opened.classList.remove('open');
    swipe.opened = null;
  }
}
document.addEventListener('touchstart', (e) => {
  const el = e.target.closest('.swipe');
  if (!el || e.target.closest('.swipe-delete')) { if (!e.target.closest('.swipe-delete')) closeOpenSwipe(); return; }
  closeOpenSwipe(el);
  const t = e.touches[0];
  Object.assign(swipe, { el, body: el.querySelector('.swipe-body'), x0: t.clientX, y0: t.clientY, dx: 0, mode: null, base: el.classList.contains('open') ? -REVEAL : 0 });
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!swipe.el) return;
  const t = e.touches[0];
  const dx = t.clientX - swipe.x0;
  const dy = t.clientY - swipe.y0;
  if (!swipe.mode) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    swipe.mode = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
    if (swipe.mode === 'h') swipe.el.classList.add('dragging-swipe');
  }
  if (swipe.mode !== 'h') return;
  e.preventDefault();
  swipe.dx = Math.min(0, swipe.base + dx);
  swipe.body.style.transform = `translateX(${swipe.dx}px)`;
}, { passive: false });
document.addEventListener('touchend', () => {
  if (!swipe.el) return;
  const { el, body, dx, mode } = swipe;
  swipe.el = null;
  el.classList.remove('dragging-swipe');
  if (mode !== 'h') return;
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 350);
  const width = el.offsetWidth;
  if (dx < -width * 0.55) {
    body.style.transform = `translateX(${-width}px)`;
    setTimeout(() => deleteWithUndo(el.dataset.swipe), 160);
  } else if (dx < -REVEAL / 2) {
    body.style.transform = `translateX(${-REVEAL}px)`;
    el.classList.add('open');
    swipe.opened = el;
  } else {
    body.style.transform = '';
    el.classList.remove('open');
    if (swipe.opened === el) swipe.opened = null;
  }
});
let suppressClick = false;
document.addEventListener('click', (e) => {
  if (suppressClick && !e.target.closest('.swipe-delete')) { e.stopPropagation(); e.preventDefault(); }
}, true);

// ── Start ────────────────────────────────────────────────────
noteOpen();
store.init();
store.subscribe(() => { render(); scheduleContextPush(); });
render();
loadCalendar();
loadSuggestions();
scheduleContextPush();
startSync(firebaseConfig, (st) => { syncStatus = st; if (currentView() === 'settings') render(); })
  .then((api) => { syncApi = api; });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline support unavailable */ });
}
