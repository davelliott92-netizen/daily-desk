// V60 calculator: a keypad shaped like the dripper sets dose, grind and ratio; the LCD guides the brew.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, WIDE = { maxWidth: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const RED = { light: "#C9302C", dark: "#7A1D1B" }, CONE = { light: "#FFFFFF", dark: "#F0EAE7" }, LCD = { light: "#CFDABD", dark: "#B4C09F" };
const INK = "#1B2419", DARK = "#1A1C1F", OFF = "#1B24191A", PALE = "#FFFFFF";

// ---- 7-segment digits ----
const box = (x, y, w, h, ...kids) => ZStack({ align: "topLeading", width: w, height: h, frameAlign: "topLeading", offset: { x, y } }, kids);
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
const SEG7 = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g" };
const seg7w = (h, text, lean = 0.08) => (String(text) || " ").split("").reduce((w, c) => w + (c === ":" ? 0.3 : 0.72) * h, (lean - 0.16) * h);
const seg7 = (x, y, h, text, lit, unlit, lean = 0.08) => { const s = String(text) || " ", w = seg7w(h, s, lean), k = h * 0.065, g = h * 0.018, on = [], off = []; let X = 0;
  const six = (to, pts) => pts.forEach((q, i) => to.push([i ? "L" : "M", Math.round((q[0] + (h - q[1]) * lean) / w * 1e4) / 1e4, Math.round(q[1] / h * 1e4) / 1e4]));
  const bar = (to, a, b, c, d) => six(to, a === c ? [[a, b + g], [a + k, b + g + k], [a + k, d - g - k], [a, d - g], [a - k, d - g - k], [a - k, b + g + k]] : [[a + g, b], [a + g + k, b - k], [c - g - k, b - k], [c - g, b], [c - g - k, b + k], [a + g + k, b + k]]);
  for (const c of s) { if (c === ":") { for (const m of [0.32 * h, 0.68 * h]) six(on, [[X, m - k], [X + 2 * k, m - k], [X + 2 * k, m], [X + 2 * k, m + k], [X, m + k], [X, m]]); X += 0.3 * h; continue; }
    const L = X + k, R = X + 0.56 * h - k, T = k, M = h / 2, B = h - k, at = { a: [L, T, R, T], b: [R, T, R, M], c: [R, M, R, B], d: [L, B, R, B], e: [L, M, L, B], f: [L, T, L, M], g: [L, M, R, M] };
    for (const n in at) bar((SEG7[c] || "").includes(n) ? on : off, ...at[n]); X += 0.72 * h; }
  const paint = (d, fill, acc) => (fill ? Array.from({ length: Math.ceil(d.length / 198) }, (_, i) => draw(d.slice(i * 198, i * 198 + 198), w, h, { fill, accentable: acc })) : null);
  return box(x, y, w, h, paint(off, unlit, false), paint(on, lit, true)); };

// ---- the recipe ----
// The Ode Gen 2 dial has 31 clicks: 1, 1.1, 1.2, 2 ... 11. `click` 12 is setting 5.
const dial = click => 1 + Math.floor(click / 3) + "." + (click % 3);
const mmss = sec => Math.floor(sec / 60) + ":" + String(Math.round(sec) % 60).padStart(2, "0");
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const to5 = v => Math.round(v / 5) * 5, to10 = v => Math.round(v / 10) * 10;
const recipe = s => {
  const water = s.dose * s.ratio, bloom = to5(s.dose * 2.5), rest = water - bloom, two = s.dose <= 15;
  const total = clamp(to5(195 + (s.dose - 20) * 4 - (s.click - 12) * 4), 135, 300), after = total - 45;
  const targets = two ? [bloom, to10(bloom + rest * 0.48), water] : [bloom, to10(bloom + rest * 0.3), to10(bloom + rest * 0.63), water];
  const times = two ? [0, 45, 45 + to5(after * 0.35)] : [0, 45, 45 + to5(after * 0.23), 45 + to5(after * 0.5)];
  const ideal = 12 + (s.dose - 20) / 3; // bigger beds drain slower, so they want a coarser grind
  const tips = two ? ["Wet it all, then swirl", "Slow circles, centre out", "Steady pour, then swirl"] : ["Wet it all, then swirl", "Slow circles, centre out", "Keep the level steady", "Gentle pour, then swirl"];
  return { water, total, targets, times, tips, celsius: clamp(94 + Math.round((s.click - 12) / 3), 90, 98), fit: s.click > ideal + 5 ? "Coarse" : s.click < ideal - 5 ? "Fine" : "Grind" };
};
const LIMIT = 15 * 60000; // a brew that nobody ended goes back to the keypad
const phase = ctx => {
  const s = ctx.state, r = recipe(s);
  if (s.took) return { r, at: "done", step: r.times.length };
  if (!s.start || ctx.now - s.start >= LIMIT) return { r, at: "setup", step: -1 };
  const sec = (ctx.now - s.start) / 1000 + 0.5;
  return { r, at: "brew", step: Math.min(r.times.length - 1, Math.max(s.skip, r.times.filter(t => t <= sec).length - 1)) };
};

// ---- parts ----
const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: INK, lineLimit: 1, ...o });
const digits = (value, h, label) => HStack({ align: "bottom", spacing: 6, padding: { bottom: 4 } }, ZStack({ width: seg7w(h, value), height: h, label }, seg7(0, 0, h, value, INK, OFF)), String(value).includes(":") ? null : t("g", 15, "bold"));
const screen = (o, ...kids) => VStack({ align: "leading", spacing: 4, padding: 12, background: LCD, cornerRadius: 14, ...WIDE, frameAlign: "topLeading", ...o }, kids);
const key = (label, action, o = {}, args) => Button({ action, args }, t(label, o.font ?? 17, "semibold", { color: PALE, background: DARK, cornerRadius: 12, height: 40, ...WIDE, ...o, font: o.font ?? 17 }));
const trapeze = (top, bottom, fill, w, h, o = {}) => Path({ d: [["M", 0.5 - top / 2, 0], ["L", 0.5 + top / 2, 0], ["L", 0.5 + bottom / 2, 1], ["L", 0.5 - bottom / 2, 1], ["Z"]], fill, width: w, height: h, ...o });

// The dripper on the screen: 1 band for each pour, filled up to the present one.
const dripper = (r, step, w, h, words) => {
  const n = r.targets.length, gap = 3, low = 0.3, min = words ? 19 : 9, room = h - 8 - gap * n, free = room - min * n;
  const hs = r.targets.map((v, i) => min + free * (v - (r.targets[i - 1] ?? 0)) / r.water);
  let y = room + gap * (n - 1);
  const full = y, width = at => 0.98 - (0.98 - low) * at / full;
  const bands = hs.map((bh, i) => { const bottom = y, top = y - bh; y = top - gap; const on = i <= step;
    return HStack({ spacing: 8 }, ZStack({ width: w, height: bh }, trapeze(width(top), width(bottom), on ? INK : "#1B241933", w, bh),
      words ? t(r.targets[i], 13, "bold", { color: on ? LCD : INK }) : null), words ? t(mmss(r.times[i]), 13, "regular", { width: 32, frameAlign: "trailing", monospacedDigit: true }) : null); });
  return VStack({ align: "leading", spacing: gap, label: "Dripper" }, bands.reverse(), Capsule({ fill: INK, width: w * 0.8, height: 5, margin: { leading: w * 0.1 } }));
};

// The keypad: 3 slices of a white dripper. rows(i, room) gives what stands in a slice.
const keypad = (w, h, low, handle, rows) => {
  const gap = 3, sh = (h - 2 * gap) / 3, body = handle ? w - 6 : w, width = y => body - (body - low) * y / h;
  return ZStack({ width: w, height: h },
    handle ? Path({ d: [["M", 0.88, 0.12], ["C", 1.0, 0.1, 1.0, 0.52, 0.8, 0.55]], stroke: CONE, lineWidth: 10, width: w, height: h }) : null,
    VStack({ spacing: gap }, [0, 1, 2].map(i => { const y = i * (sh + gap), bottom = width(y + sh);
      return ZStack({ width: w, height: sh }, trapeze(width(y) / w, bottom / w, CONE, w, sh), rows(i, bottom, sh)); })));
};
const KEYS = [["dose", "coffee-bean"], ["click", "gauge"], ["ratio", "drop"]], NAMES = ["Dose", "Grind", "Ratio"];
const adjust = (what, by, size, label) => Button({ action: "adjust", args: { what, by } }, Icon(by > 0 ? "plus" : "minus", { label, font: 17, weight: "bold", color: PALE, width: size, height: size, background: RED, clip: "circle" }));
const setters = (s, r, big) => (i, room) => {
  const what = KEYS[i][0], value = [s.dose + " g", dial(s.click), "1:" + s.ratio][i], size = big ? 38 : 32;
  const name = i === 1 ? r.fit : NAMES[i], shown = (font, o) => t(value, font, "bold", { color: DARK, contentTransition: "numericText", ...o }), small = o => t(name, 13, "medium", { color: "#54585E", ...o });
  return HStack({ spacing: 4, width: room - (big ? 12 : 6) }, adjust(what, -1, size, "Less " + NAMES[i]),
    big && i < 2 ? HStack({ spacing: 6, padding: { horizontal: 4 }, ...WIDE }, small(LEFT), shown(20)) : big ? VStack({ spacing: 0, ...WIDE }, small(), shown(15)) : i === 1 ? VStack({ spacing: 0, ...WIDE }, small(), shown(15)) : shown(15, { ...WIDE, minScale: 0.8 }),
    adjust(what, 1, size, "More " + NAMES[i]));
};

const heat = (ctx, r) => (ctx.units.temperature === "fahrenheit" ? Math.round(r.celsius * 1.8 + 32) + "°F" : r.celsius + "°C");
const watch = (ctx, font, o) => Text({ date: ctx.state.start, style: "timer" }, { font, weight: "bold", design: "monospaced", color: INK, lineLimit: 1, height: Math.ceil(font * 1.2), ...LEFT, ...o });
const nowWords = step => (step ? "Pour " + (step + 1) + ", to" : "Bloom, to");
const nextWords = (r, step) => (step < r.times.length - 1 ? "next " + mmss(r.times[step + 1]) : "done " + mmss(r.total));

// Every step with its tip: the block that only the largest sizes have room for.
const plan = (r, step, o = {}) => screen({ padding: { horizontal: 16, vertical: 10 }, spacing: 0, ...o },
  r.targets.map((to, i) => HStack({ spacing: 12, ...WIDE, maxHeight: "infinity" },
    t(mmss(r.times[i]), 15, i === step ? "bold" : "regular", { width: 38, frameAlign: "leading", monospacedDigit: true }),
    VStack({ align: "leading", spacing: 6, ...LEFT }, t(i === step ? "Now: " + (i ? "pour " + (i + 1) : "bloom") : i ? "Pour " + (i + 1) : "Bloom", 15, "bold"), t(r.tips[i], 13, "regular", { color: "#1B2419" })),
    t("to " + to + " g", 15, "bold", { monospacedDigit: true }))));

const setupScreen = (ctx, r, planned) => HStack({ spacing: 8, padding: { horizontal: 12, vertical: 8 }, background: LCD, cornerRadius: 14, height: 100, ...WIDE },
  VStack({ align: "leading", spacing: 6, ...LEFT }, digits(r.water, 46, r.water + " grams of water"), t(heat(ctx, r) + ", done " + mmss(r.total), 13, "medium")),
  planned ? dripper(r, 9, 88, 76, false) : VStack({ spacing: 6, width: 126 }, r.targets.map((to, i) => HStack({ spacing: 4, ...WIDE }, t(mmss(r.times[i]), 13, "regular", { width: 34, frameAlign: "leading", monospacedDigit: true }), t((i ? "to " : "bloom ") + to, 13, "bold", { monospacedDigit: true, ...WIDE, frameAlign: "trailing" })))));
const brewButton = o => Button({ action: "brew" }, HStack({ spacing: 6, height: 50, background: DARK, clip: "capsule", ...o }, Icon("drop", { font: 17, style: "fill", color: LCD }), t("Brew", 17, "bold", { color: PALE, padding: { trailing: 4 } })));
const nextKey = (r, step, o) => (step < r.times.length - 1 ? key("Next", "next", o) : key("Done", "finish", o));

const brewScreen = (ctx, r, step, h) => HStack({ align: "top", spacing: 8, padding: 16, background: LCD, cornerRadius: 14, height: h, ...WIDE },
  VStack({ align: "leading", spacing: 0, maxHeight: "infinity", ...LEFT }, t(nowWords(step), 17, "bold"), Spacer({ minLength: 8 }), digits(r.targets[step], 50, r.targets[step] + " grams"), ctx.family === "large" ? t(r.tips[step], 15, "medium", { lineLimit: 2, lineGap: 3, padding: { top: 6 }, ...LEFT }) : null, Spacer({ minLength: 8 }), watch(ctx, 34), t(nextWords(r, step), 15, "medium")),
  dripper(r, step, 104, h - 32, true));

const doneScreen = (s, r, h, digit) => screen({ height: h, spacing: h > 100 ? 10 : 4 }, t("Finished in", 13, "bold"), digits(mmss(s.took), digit, "Brew time " + mmss(s.took)), t("Aim " + mmss(r.total), 13, "medium"));
const tasteKey = (s, by, o) => key((by < 0 ? "Sour, try " : "Bitter, try ") + dial(clamp(s.click + by, 0, 30)), "taste", o, { by });

// The left-hand (or only) column of large, extraLarge and extraWide.
const column = (ctx, w, middle) => {
  const s = ctx.state, { r, at, step } = phase(ctx), out = { spacing: 10, width: w };
  if (at === "brew") return VStack(out, brewScreen(ctx, r, step, 264), middle, HStack({ spacing: 8 }, nextKey(r, step, { height: 52 }), key("Stop", "stop", { height: 52, background: CONE, color: DARK })));
  if (at === "done") return VStack(out, doneScreen(s, r, 100, 32), keypad(w, 156, 150, true, (i, room) =>
    i === 0 ? t("How did it taste?", 17, "bold", { color: DARK }) : tasteKey(s, i === 1 ? -1 : 1, { background: RED, clip: "capsule", height: 38, font: 15, maxWidth: undefined, width: room - 16 })), middle,
    key("Good, keep " + dial(s.click), "again", { clip: "capsule", height: 50, width: 222, maxWidth: undefined }));
  return VStack(out, setupScreen(ctx, r, middle || ctx.family === "extraWide"), keypad(w, 156, 150, true, setters(s, r, true)), middle, brewButton({ width: 222 }));
};

widget = {
  layout: 2,
  initialState: { dose: 20, click: 12, ratio: 16, start: 0, skip: 0, took: 0 },
  refreshMinutes: 60,
  leftOut: { small: ["adjust", "taste"] },
  actions: {
    adjust(ctx, a) { const s = ctx.state, [lo, hi] = { dose: [10, 40], click: [0, 30], ratio: [13, 18] }[a.what]; s[a.what] = clamp(s[a.what] + a.by, lo, hi); },
    brew(ctx) { Object.assign(ctx.state, { start: ctx.now, skip: 0, took: 0 }); },
    next(ctx) { const { r, step } = phase(ctx); ctx.state.skip = Math.min(step + 1, r.times.length - 1); },
    finish(ctx) { const s = ctx.state; s.took = clamp(Math.round((ctx.now - s.start) / 1000), 1, LIMIT / 1000); s.start = 0; },
    stop(ctx) { ctx.state.start = 0; },
    taste(ctx, a) { const s = ctx.state; s.click = clamp(s.click + a.by, 0, 30); s.took = 0; },
    again(ctx) { ctx.state.took = 0; },
  },
  timeline(ctx) { const s = ctx.state; return s.start ? [...recipe(s).times.map(x => s.start + x * 1000), s.start + LIMIT].filter(at => at > ctx.now).map(at => ({ at, state: {} })) : []; },
  relevantNow(ctx) { return phase(ctx).at === "brew"; },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, s = ctx.state, { r, at, step } = phase(ctx), W = ctx.width - 32, root = { containerBackground: { linear: [RED, RED] }, tint: RED, color: INK, ...FULL };
    if (f === "extraWide") { const w = (W - 16) / 2; return HStack({ ...root, spacing: 16 }, column(ctx, w), plan(r, step, { height: 326 })); }
    if (f === "extraLarge") return VStack(root, column(ctx, W, plan(r, step, { height: 186 })));
    if (f === "large") return VStack(root, column(ctx, W));
    if (f === "medium") {
      if (at === "brew") return HStack({ ...root, spacing: 12 },
        HStack({ align: "top", spacing: 8, padding: 12, background: LCD, cornerRadius: 14, height: 130, ...WIDE },
          VStack({ align: "leading", spacing: 0, maxHeight: "infinity", ...LEFT }, t(nowWords(step), 13, "bold"), Spacer({ minLength: 4 }), digits(r.targets[step], 40, r.targets[step] + " grams"), Spacer({ minLength: 4 }), watch(ctx, 20), t(nextWords(r, step), 13, "medium")),
          dripper(r, step, 76, 104, false)),
        VStack({ spacing: 8, width: 76 }, nextKey(r, step, { height: 61 }), key("Stop", "stop", { height: 61, background: CONE, color: DARK })));
      if (at === "done") return HStack({ ...root, spacing: 12 }, doneScreen(s, r, 130, 40),
        VStack({ spacing: 8, width: 160 }, tasteKey(s, -1, { height: 38, font: 15, background: CONE, color: DARK }), tasteKey(s, 1, { height: 38, font: 15, background: CONE, color: DARK }), key("Good, keep " + dial(s.click), "again", { height: 38, font: 15 })));
      return HStack({ ...root, spacing: 12 },
        VStack({ spacing: 8, ...WIDE }, screen({ height: 90, padding: { horizontal: 12, vertical: 7 }, spacing: 6 }, digits(r.water, 28, r.water + " grams of water"), t("Bloom " + r.targets[0] + " g", 13, "bold"), t("Water " + heat(ctx, r), 13, "medium")), brewButton({ height: 32, ...WIDE })),
        keypad(168, 130, 112, false, setters(s, r, false)));
    }
    const top = (label, value, line, h = 28) => screen({ height: 86, padding: { horizontal: 12, vertical: 8 }, spacing: 2 }, t(label, 13, "bold"), digits(value, h, label + " " + value), line);
    if (at === "brew") return VStack({ ...root, spacing: 8 }, top(nowWords(step), r.targets[step], watch(ctx, 15)),
      HStack({ spacing: 8 }, nextKey(r, step, { height: 36, font: 15 }), Button({ action: "stop" }, Icon("stop", { label: "Stop", style: "fill", font: 17, color: DARK, background: CONE, cornerRadius: 12, width: 36, height: 36 }))));
    if (at === "done") return VStack({ ...root, spacing: 8 }, top("V60 finished in", mmss(s.took), t("Aim " + mmss(r.total), 13, "medium")), key("New brew", "again", { height: 36, font: 15 }));
    return VStack({ ...root, spacing: 8 }, top("V60 water", r.water, t(s.dose + " g, grind " + dial(s.click), 13, "medium", { minScale: 0.9 })), brewButton({ height: 36, ...WIDE }));
  },
};
