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

// Every flap is 1.4 times as tall as it is wide, and its digit fills the same share of it, in each size.
const RATIO = 1.4, DIGIT = 0.82;
// rows of flaps, flap height, gap between flaps, gap between hours and minutes (0: what is left of the width), slot between the leaves,
// top and height of the dial, where the date stands, its font
const SIZES = {
  small: { rows: 1, fh: 41, gap: 3, mid: 0, slot: 1.5, top: 66, dial: 20, date: "below", font: 13 },
  medium: { rows: 1, fh: 80, gap: 4, mid: 14, slot: 2, top: 104, dial: 22, date: "beside", font: 15 },
  large: { rows: 2, fh: 126, gap: 6, mid: 0, slot: 3, top: 296, dial: 26, date: "beside", font: 17 },
  extraLarge: { rows: 2, fh: 212, gap: 6, mid: 0, slot: 4, top: 456, dial: 26, date: "below", font: 17 },
  extraWide: { rows: 1, fh: 228, gap: 6, mid: 0, slot: 4, top: 254, dial: 26, date: "below", font: 20 },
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
    const { at, block, bar, shape } = plan(W, H), r = { small: 3, medium: 6 }[f] ?? 8;

    // The four flaps: 1 row of 4, or hours over minutes.
    const fw = s.fh / RATIO, one = s.rows === 1, mid = s.mid || W - 4 * fw - 2 * s.gap;
    const spots = [0, 1, 2, 3].map(i => one ? { x: i * (fw + s.gap) + (i > 1 ? mid - s.gap : 0), y: 0 } : { x: (i % 2) * (fw + s.gap), y: Math.floor(i / 2) * (s.fh + s.gap) });
    const digit = ({ x, y }, i) => Text(time[i], { id: "flap" + i + time[i], font: Math.round(s.fh * DIGIT), weight: "medium", color: flap.digit, lineLimit: 1, width: fw, height: s.fh, offset: { x, y }, accentable: true, transition: "push:top", animation: { curve: "snappy", duration: 0.5, value: time[i] } });

    // The dial: 0 to 24 hours from edge to edge, a long tick each 6 hours. The needle is the time now.
    const left = 4, span = W - 8, hour = d.getHours() + d.getMinutes() / 60, pin = f === "small" ? 2.5 : 4;
    const ticks = Array.from({ length: 25 }, (_, i) => { const x = left + span * i / 24; return [["M", ...at(x, s.top + (i % 6 ? s.dial / 2 : 4))], ["L", ...at(x, s.top + s.dial)]]; });
    const needle = bar(left + span * hour / 24 - pin / 2, s.top, pin, s.dial);

    // The date: 1 line under the dial, or a narrow column beside the flaps.
    const say = options => sayDay(today, ctx.locale, options), beside = s.date === "beside", words = say(f === "small" ? undefined : { weekday: "long", month: "long", day: "numeric" });
    const size = f === "medium" ? "short" : "long", column = [say({ weekday: size }), partsOf(today).n, say({ month: size })].join("\n");
    const edge = (one ? spots[3].x : spots[1].x) + fw + (f === "medium" ? 14 : 20), flaps = s.rows * (s.fh + s.gap) - s.gap;
    const note = (words, o) => Text(words, { font: s.font, weight: "medium", color: ink, lineLimit: 1, ...o });
    const week = o => f === "small" || f === "medium" ? null : note("Week " + weekNumber(today), { color: { color: ink, opacity: 0.7 }, ...o });
    return ZStack({ containerBackground: { linear: [ground, ground] }, tint: signal, color: ink, align: "topLeading", maxWidth: "infinity", maxHeight: "infinity", frameAlign: "topLeading", label: time.slice(0, 2) + ":" + time.slice(2) + ", " + words },
      shape(spots.map(p => block(p.x, p.y, fw, s.fh, r)), flap.bottom),
      shape(spots.map(p => block(p.x, p.y, fw, s.fh / 2, r, 0)), flap.top),
      spots.map(digit),
      shape(spots.map(p => bar(p.x, p.y + s.fh / 2 - s.slot / 2, fw, s.slot)), ground),
      shape(ticks, undefined, { stroke: ink, lineWidth: 1, opacity: 0.6 }),
      shape([needle], signal),
      beside
        ? [note(column, { lineLimit: 3, lineGap: 3, minScale: 0.8, width: W - edge - 4, height: flaps - 8, frameAlign: "topLeading", offset: { x: edge, y: 4 } }),
          week({ width: W - edge - 4, height: flaps - 8, frameAlign: "bottomLeading", offset: { x: edge, y: 4 } })]
        : [note(words, { minScale: 0.8, width: f === "small" ? W - 8 : W - 88, height: H - 4, frameAlign: "bottomLeading", offset: { x: 4, y: 0 } }),
          week({ width: W - 8, height: H - 4, frameAlign: "bottomTrailing", offset: { x: 4, y: 0 } })]);
  },
  extraWide: ctx => widget.render(ctx),
};
