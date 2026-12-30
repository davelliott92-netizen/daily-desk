// Flip clock, 24 hours: one split flap for each digit, on a background color picked in Edit Widget.
// The larger sizes add a 24-hour scale with one needle, like the tuning dial of a radio.
const DAY = 86400000, MINUTE = 60000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));

const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const weekNumber = day => { const thursday = day - (partsOf(day).weekday + 6) % 7 + 3; return 1 + Math.floor((thursday - dayAt(partsOf(thursday).year, 1, 1)) / 7); };   // ISO 8601

const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));

const P = (light, dark) => ({ light, dark });
const PAPER = "#F4F4F1", INK = "#1D1D1C", ORANGE = "#E8590C", YELLOW = "#F2B705";
const BLACK_FLAP = { top: "#2B2B2A", bottom: "#1D1D1C", digit: PAPER };
const GRAY_FLAP = { top: "#454543", bottom: "#383836", digit: PAPER };
// ground: the background, in light and dark mode. ink: the date and the scale. signal: the one accent.
const COLORS = {
  "White": { ground: P("#EDEDEA", "#4A4B4A"), ink: P(INK, PAPER), signal: P(ORANGE, "#FF7A2E"), flap: BLACK_FLAP },
  "Light grey": { ground: P("#C6C8C6", "#434645"), ink: P(INK, PAPER), signal: P("#C8440A", "#FF8A45"), flap: { top: P("#FAFAF8", "#D6D7D4"), bottom: P("#EDEDEA", "#C6C7C4"), digit: INK } },
  "Black": { ground: "#161616", ink: PAPER, signal: YELLOW, flap: GRAY_FLAP },
  "Orange": { ground: P("#E9622B", "#A8401A"), ink: P(INK, PAPER), signal: PAPER, flap: BLACK_FLAP },
  "Yellow": { ground: P("#F2B705", "#8A6500"), ink: P(INK, PAPER), signal: P("#B3261E", PAPER), flap: BLACK_FLAP },
  "Red": { ground: P("#B52A22", "#8E211B"), ink: PAPER, signal: YELLOW, flap: BLACK_FLAP },
  "Green": { ground: P("#4C6444", "#3D5137"), ink: PAPER, signal: YELLOW, flap: BLACK_FLAP },
  "Blue": { ground: P("#2F5D7C", "#264B64"), ink: PAPER, signal: YELLOW, flap: BLACK_FLAP },
};

// One Path holds the same shape at many places: that keeps each minute's picture light.
// All points are in pt from the top left of the canvas (w x h). r: the upper corners, low: the lower ones.
const short = n => Math.round(n * 1e4) / 1e4;
const plan = (w, h) => {
  const at = (x, y) => [short(x / w), short(y / h)]; // short numbers: 60 pictures are kept in memory
  const block = (x, y, bw, bh, r, low = r) => [["M", ...at(x + r, y)], ["L", ...at(x + bw - r, y)], ["Q", ...at(x + bw, y), ...at(x + bw, y + r)], ["L", ...at(x + bw, y + bh - low)], ["Q", ...at(x + bw, y + bh), ...at(x + bw - low, y + bh)], ["L", ...at(x + low, y + bh)], ["Q", ...at(x, y + bh), ...at(x, y + bh - low)], ["L", ...at(x, y + r)], ["Q", ...at(x, y), ...at(x + r, y)], ["Z"]];
  const bar = (x, y, bw, bh) => [["M", ...at(x, y)], ["L", ...at(x + bw, y)], ["L", ...at(x + bw, y + bh)], ["L", ...at(x, y + bh)], ["Z"]];
  return { at, block, bar, shape: (d, fill, o) => Path({ d: d.flat(), width: w, height: h, fill, ...o }) };
};

// rows of flaps, flap height, gap between flaps, gap between hours and minutes, digit size, date size, slot between the leaves, scale height
const SIZES = {
  small: { rows: 1, fh: 86, gap: 3, mid: 11, digit: 38, date: 13, slot: 2 },
  medium: { rows: 1, fh: 98, gap: 4, mid: 22, digit: 80, date: 15, slot: 2 },
  large: { rows: 2, fh: 118, gap: 6, mid: 6, digit: 96, date: 17, slot: 3, scale: 16 },
  extraLarge: { rows: 2, fh: 208, gap: 6, mid: 6, digit: 164, date: 17, slot: 4, scale: 24 },
  extraWide: { rows: 1, fh: 232, gap: 6, mid: 34, digit: 190, date: 20, slot: 4, scale: 24 },
};

widget = {
  layout: 2,
  settings: {
    option: { title: "Background", type: "list", choices: Object.keys(COLORS), default: "White" },
  },
  initialState: {},
  refreshMinutes: 15,
  // iOS gets the picture of each of the next 60 minutes ahead of time.
  timeline(ctx) {
    const next = (Math.floor(ctx.now / MINUTE) + 1) * MINUTE;
    return Array.from({ length: 60 }, (_, i) => ({ at: next + i * MINUTE, state: {} }));
  },
  render(ctx) {
    const { ground, ink, signal, flap } = COLORS[settingsOf(ctx).option] ?? COLORS.White;
    const d = new Date(ctx.now), two = n => String(n).padStart(2, "0"), time = two(d.getHours()) + two(d.getMinutes());
    const today = dayAt(d.getFullYear(), d.getMonth() + 1, d.getDate());
    const f = ctx.family, s = SIZES[f] ?? SIZES.small, W = ctx.width - 32, H = ctx.height - 32;
    const { at, block, bar, shape } = plan(W, H), r = { small: 4, medium: 6 }[f] ?? 8;

    // The four flaps: 1 row of 4, or hours over minutes.
    const perRow = 4 / s.rows, extra = s.rows === 1 ? s.mid - s.gap : 0, fw = (W - s.gap * (perRow - 1) - extra) / perRow;
    const spots = [0, 1, 2, 3].map(i => ({ x: (i % perRow) * (fw + s.gap) + (i > 1 ? extra : 0), y: Math.floor(i / perRow) * (s.fh + s.gap) }));
    const digit = ({ x, y }, i) => Text(time[i], { id: "flap" + i + time[i], font: s.digit, weight: "medium", color: flap.digit, lineLimit: 1, width: fw, height: s.fh, offset: { x, y }, accentable: true, transition: "push:top", animation: { curve: "snappy", duration: 0.5, value: time[i] } });

    // The signal: a dot between hours and minutes, or the needle of a scale from 0 to 24 hours with a long tick each 6 hours.
    const top = s.rows * (s.fh + s.gap) - s.gap + 20, left = 4, span = W - 8, hour = d.getHours() + d.getMinutes() / 60, dot = f === "small" ? 5 : 8;
    const ticks = s.scale && Array.from({ length: 25 }, (_, i) => { const tall = i % 6 ? s.scale / 2 : s.scale; return [["M", ...at(left + span * i / 24, top + s.scale - tall)], ["L", ...at(left + span * i / 24, top + s.scale)]]; });
    const mark = s.scale ? bar(left + span * hour / 24 - 2, top - 4, 4, s.scale + 4) : [["A", ...at(spots[2].x - s.mid / 2, s.fh / 2), short(dot / 2 / Math.min(W, H)), 0, 360], ["Z"]];

    const words = sayDay(today, ctx.locale, f === "small" ? undefined : { weekday: "long", month: "long", day: "numeric" });
    return ZStack({ containerBackground: { linear: [ground, ground] }, tint: signal, color: ink, align: "topLeading", maxWidth: "infinity", maxHeight: "infinity", frameAlign: "topLeading", label: time.slice(0, 2) + ":" + time.slice(2) + ", " + words },
      shape(spots.map(p => block(p.x, p.y, fw, s.fh, r)), flap.bottom),
      shape(spots.map(p => block(p.x, p.y, fw, s.fh / 2, r, 0)), flap.top),
      spots.map(digit),
      shape(spots.map(p => bar(p.x, p.y + s.fh / 2 - s.slot / 2, fw, s.slot)), ground),
      ticks ? shape(ticks, undefined, { stroke: ink, lineWidth: 1, opacity: 0.6 }) : null,
      shape([mark], signal),
      Text(words, { font: s.date, weight: "medium", color: ink, lineLimit: 1, minScale: 0.8, width: s.scale ? W - 88 : W - 8, height: H - 4, frameAlign: "bottomLeading", offset: { x: 4, y: 0 } }),
      s.scale ? Text("Week " + weekNumber(today), { font: s.date, weight: "medium", color: { color: ink, opacity: 0.7 }, lineLimit: 1, width: W - 8, height: H - 4, frameAlign: "bottomTrailing", offset: { x: 4, y: 0 } }) : null);
  },
  extraWide: ctx => widget.render(ctx),
};
