// Daily Desk — Home Screen / Lock Screen widget for the Scriptable app.
// Free, no AI: it reads this week's focus (and today's list) from your
// Daily Desk helper and shows it. Tapping the widget opens Daily Desk.
//
// Setup: paste this whole file into a new Scriptable script, run it once
// inside Scriptable and enter your helper password when asked.
// Widget parameter (optional, long-press the widget → Edit Widget):
//   week   → only this week's focus
//   today  → only today's list
//   (blank) → small: week only · medium/large: week + today

const HELPER = 'https://desk-calendar.davelliott92.workers.dev';
const APP_URL = 'https://davelliott92-netizen.github.io/daily-desk/#today';
const KEY = 'dailydesk_helper_token';

// Palette (day / night). Follows the theme chosen in the app; Paper until
// the app has shared its theme.
const PAPER = {
  day: { bg: '#F5F2EC', ink: '#1E2229', muted: '#5F5C57', accent: '#A2503F', state: '#1F3A5F' },
  night: { bg: '#121212', ink: '#EDE9E3', muted: '#A6A099', accent: '#E39A84', state: '#9DB4DD' }
};
let C = {};
function setPalette(theme) {
  const t = theme && theme.day && theme.night ? theme : PAPER;
  const dyn = (k, dk = k) => Color.dynamic(new Color(t.day[dk] || PAPER.day[k]), new Color(t.night[k] || PAPER.night[k]));
  // Signal's day theme uses its orange header colour as the widget background.
  C = { bg: dyn('bg', t.day.hero ? 'hero' : 'bg'), ink: t.day.hero ? Color.dynamic(new Color('#111111'), new Color(t.night.ink)) : dyn('ink'),
    muted: t.day.hero ? Color.dynamic(new Color('#3A1A00'), new Color(t.night.muted)) : dyn('muted'),
    namib: t.day.hero ? Color.dynamic(new Color('#111111'), new Color(t.night.accent)) : dyn('accent'),
    navy: t.day.hero ? Color.dynamic(new Color('#111111'), new Color(t.night.state)) : dyn('state') };
}
setPalette(null);

async function getToken() {
  if (Keychain.contains(KEY)) return Keychain.get(KEY);
  if (!config.runsInApp) return null;
  const a = new Alert();
  a.title = 'Daily Desk helper password';
  a.message = 'The TOKEN from your password manager. It is stored in this iPhone\'s keychain.';
  a.addSecureTextField('Password');
  a.addAction('Save');
  a.addCancelAction('Cancel');
  if ((await a.present()) === -1) return null;
  const token = a.textFieldValue(0).trim();
  if (token) Keychain.set(KEY, token);
  return token || null;
}

// Keep the last good copy so the widget still shows something offline.
const fm = FileManager.local();
const cachePath = fm.joinPath(fm.documentsDirectory(), 'dailydesk-widget.json');

async function loadData(token) {
  try {
    const req = new Request(`${HELPER}/context`);
    req.headers = { Authorization: `Bearer ${token}` };
    req.timeoutInterval = 15;
    const data = await req.loadJSON();
    if (req.response && req.response.statusCode === 401) return { wrongToken: true, error: 'Wrong helper password — tap ▶ on this script in Scriptable to re-enter it.' };
    fm.writeString(cachePath, JSON.stringify(data));
    return data;
  } catch (e) {
    if (fm.fileExists(cachePath)) return JSON.parse(fm.readString(cachePath));
    return { error: 'Could not reach the helper.' };
  }
}

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function mondayOf(d) {
  const m = new Date(d);
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7));
  return ymd(m);
}

function addText(stack, text, font, color, lines = 1) {
  const t = stack.addText(text);
  t.font = font;
  t.textColor = color;
  t.lineLimit = lines;
  return t;
}

// A heading and up to 3 items. `lines` = how many lines a long title may wrap to.
function section(w, label, items, empty, size, lines = 1) {
  addText(w, label.toUpperCase(), Font.semiboldSystemFont(size - 3), C.namib);
  w.addSpacer(5);
  if (!items.length) { addText(w, empty, Font.systemFont(size - 1), C.muted, 3); return; }
  for (const it of items.slice(0, 3)) {
    const row = w.addStack();
    row.topAlignContent();
    addText(row, it.done ? '✓ ' : '• ', Font.semiboldSystemFont(size), it.done ? C.navy : C.namib);
    const t = addText(row, it.title, Font.systemFont(size), it.done ? C.muted : C.ink, lines);
    t.minimumScaleFactor = 0.85;
    w.addSpacer(4);
  }
}

async function build() {
  const family = config.widgetFamily || 'medium';
  const param = (args.widgetParameter || '').trim().toLowerCase();
  const w = new ListWidget();
  w.url = APP_URL;
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  let token = await getToken();
  let data = token ? await loadData(token) : { error: 'Open Scriptable and run this script once to set it up.' };
  // Wrong password? When run inside Scriptable, forget it and ask again.
  if (data.wrongToken && config.runsInApp) {
    Keychain.remove(KEY);
    token = await getToken();
    data = token ? await loadData(token) : { error: 'No password entered.' };
  }
  setPalette(data.widgetTheme);
  const now = new Date();
  const week = data.weekOf === mondayOf(now) ? (data.weekFocus || []) : [];
  const picks = data.today === ymd(now) ? (data.todayPicks || []) : [];

  // Lock Screen widgets: plain text, no background
  if (family === 'accessoryInline') {
    w.addText(data.error ? 'Daily Desk' : week[0] ? `Week: ${week[0]}` : 'No week focus yet');
    return w;
  }
  if (family === 'accessoryRectangular') {
    const list = param === 'today' ? picks.map((p) => (p.done ? '✓ ' : '') + p.title) : week;
    const head = w.addText(param === 'today' ? "TODAY'S 3" : 'THIS WEEK');
    head.font = Font.semiboldSystemFont(11);
    (list.length ? list.slice(0, 3) : [data.error || 'Nothing set yet']).forEach((x) => {
      const t = w.addText(x);
      t.font = Font.systemFont(13);
      t.lineLimit = 1;
    });
    return w;
  }
  if (family === 'accessoryCircular') {
    const done = picks.filter((p) => p.done).length;
    const t = w.addText(`${done}/${picks.length || 3}`);
    t.font = Font.semiboldSystemFont(18);
    t.centerAlignText();
    return w;
  }

  // Home Screen widgets
  w.backgroundColor = C.bg;
  w.setPadding(14, 16, 14, 16);
  if (data.error) {
    addText(w, 'Daily Desk', Font.semiboldSystemFont(13), C.namib);
    w.addSpacer(6);
    addText(w, data.error, Font.systemFont(13), C.muted, 4);
    return w;
  }
  const showWeek = param !== 'today';
  const showToday = param === 'today' || (param !== 'week' && family !== 'small');
  const weekItems = week.map((title) => ({ title }));
  const weekEmpty = 'Set your 3 in the weekly reset';
  const todayEmpty = 'Not chosen yet — tap to open';

  if (family === 'medium' && showWeek && showToday) {
    // Side by side: This week | Today's 3
    w.setPadding(14, 14, 12, 14);
    const row = w.addStack();
    row.topAlignContent();
    const left = row.addStack(); left.layoutVertically();
    section(left, 'This week', weekItems, weekEmpty, 13, 2);
    row.addSpacer(14);
    const right = row.addStack(); right.layoutVertically();
    section(right, "Today's 3", picks, todayEmpty, 13, 2);
    w.addSpacer();
    return w;
  }
  const size = family === 'small' ? 13 : 14;
  const lines = family === 'small' ? 2 : 1;
  if (showWeek) section(w, 'This week', weekItems, weekEmpty, size, lines);
  if (showWeek && showToday) w.addSpacer(12);
  if (showToday) section(w, "Today's 3", picks, todayEmpty, size, lines);
  w.addSpacer();
  return w;
}

const widget = await build();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
