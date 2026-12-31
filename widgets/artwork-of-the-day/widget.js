// Artwork of the Day: one work a day by the artists of data.json, whole, on a gallery wall. To add or drop an artist, change only data.json.
// "works" have an openly released picture: [title, date, width / height, file, 1 if it is small]. "see" holds works in copyright, [title, date, address]: no picture, a link to the museum that shows them.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    main: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ground, { height: 40, padding: { horizontal: 16 }, background: ink, ...o, hidden: undefined })),
    quiet: (label, action, args, o) => Button({ action, args, hidden: o?.hidden }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o, hidden: undefined })),
    round: (icon, label, action, args, o) => Button({ action, args, hidden: o?.hidden }, Icon(icon, { label, font: 17, color: gray, width: 32, height: 32, ...o, hidden: undefined })),
    tile: (name, o = {}) => Icon(name, { font: 20, color: accent, width: 36, height: 36, background: well, cornerRadius: 12, ...o }),
    hero: (label, value, font = 34, o = {}) => VStack({ align: "leading", spacing: 2 }, t(label, 15, "regular", { color: gray }), t(value, font, "bold", { contentTransition: "numericText", accentable: true, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    chip: (value, font = 15, o = {}) => t(value, font, "bold", { color: ground, background: accent, cornerRadius: 10, height: 36, padding: { horizontal: 8 }, ...o }),
    box: (o, ...kids) => VStack({ align: "leading", spacing: 6, padding: 12, background: well, cornerRadius: 16, ...o }, kids),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;                                           // month: 1 to 12. dayAt(2026, 11, 31) is Dec 1
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };   // each format is made 1 time: to make one is slow
const dayOf = (when, zone) => {   // NaN when there is no date: null, "", a text that is no date. Guard it, and show a dash
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;   // a day already
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};   // 1e9 to 4e9 are the seconds of 2001 to 2096. As ms they would be 5 weeks of 1970
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };   // weekday: 0 is Sunday
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));   // the weekday and the date from 1 number: "Sat, Nov 14"
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

// Copy this line, and read values only by it: ctx.settings can be missing.
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const LEFT = { textAlign: "leading", maxWidth: "infinity", frameAlign: "leading" };
const { t, second, round, root } = system({ ground: { light: "#14604C", dark: "#0D4435" }, ink: "#FFFFFF", gray: "#FFFFFFD9", accent: "#FFFFFF", well: "#FFFFFF24", muted: "#FFFFFFC7" });
// "file" is a picture on Wikimedia Commons, or "cma:" and the number of a work in the Cleveland Museum of Art. "small" is a Commons picture of 960 px or less, which has no thumbnail.
const place = (f, small) => { if (f.startsWith("cma:")) { const n = f.slice(4); return { src: "https://openaccess-cdn.clevelandart.org/" + n + "/" + n + "_web.jpg", url: "https://clevelandart.org/art/" + n }; }
  const name = encodeURIComponent(f.slice(3)); return { src: "https://upload.wikimedia.org/wikipedia/commons/" + (small ? "" : "thumb/") + f[0] + "/" + f.slice(0, 2) + "/" + name + (small ? "" : "/960px-" + name), url: "https://commons.wikimedia.org/wiki/File:" + name }; };
const at = (n, len) => ((n % len) + len) % len;
// The n-th picture: the artists take turns, and each goes through all of their works before one comes again.
const pick = (list, n) => { const on = list.filter(a => a.works.length), a = on[at(n, on.length)]; if (!a) return null;
  const len = a.works.length, w = a.works[at(Math.floor(n / on.length) * (len % 7 ? 7 : len % 5 ? 5 : 11), len)]; return { title: w.title, by: a.name, date: w.date, a: w.shape, ...place(w.file, w.small) }; };
const clean = s => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const artists = () => { const d = storage.get("data", null), arr = v => (Array.isArray(v) ? v : []);
  return arr(d?.artists).filter(a => a && a.name).map(a => ({ name: clean(a.name),
    works: arr(a.works).filter(Array.isArray).map(([title, date, shape, file, small]) => ({ title: clean(title), date: clean(date), shape, file: String(file ?? ""), small: small === 1 })).filter(w => w.title && w.file && w.shape > 0),
    see: arr(a.see).filter(Array.isArray).map(([title, date, url]) => ({ title: clean(title), date: clean(date), url })).filter(w => w.title && /^https:/.test(w.url ?? "")) })); };
// 1 picture and up to 6 works to see at a museum, each by another artist, for a day. Another one jumps far ahead in the turns, so that it is not tomorrow's.
const choose = (list, day, more) => { const on = list.filter(a => a.see.length), n = day + more, k = Math.min(6, on.length);
  return { more, art: pick(list, day + more * 31), see: Object.fromEntries(Array.from({ length: k }, (_, i) => { const a = on[at(n + i, on.length)]; return [i, { by: a.name, ...a.see[at(Math.floor((n + i) / on.length), a.see.length)] }]; })) }; };
// "J. M. W. Turner" for a long name of a person. "Follower of ..." stays as it is.
const short = n => (n.length <= 17 || / (of|or|the|and) |,/.test(n) ? n : n.split(" ").map((w, i, all) => (i < all.length - 1 ? w[0] + "." : w)).join(" "));
// The largest box of the painting's own shape within w x h.
const within = (a, w, h) => (w / a <= h ? [Math.floor(w), Math.floor(w / a)] : [Math.floor(h * a), Math.floor(h)]);
// The largest of the sizes at which n letters fit in w x h points, for a title that breaks into lines.
const fit = (n, w, h, sizes) => sizes.find(s => Math.ceil(n * s * 0.56 / (w * 0.85)) <= Math.floor((h + 3) / (s * 1.2 + 3))) ?? sizes[sizes.length - 1];
// How many lines of n letters a title needs. The smallest size has room for 2 lines of 16.
const lines = (title, n) => title.split(" ").reduce(([k, len], w) => (w.length > n ? [9, 0] : len + 1 + w.length <= n ? [k, len + 1 + w.length] : [k + 1, w.length]), [1, -1])[0];

widget = {
  layout: 2,
  settings: { category: { title: "Category", type: "list", choices: ["All", "European", "American", "Asian", "Medieval"], default: "All", hidden: true, reload: true } },
  initialState: { shown: {} },
  perSettings: ["shown"],
  refreshMinutes: 60,
  // Works out today and the 2 days to come. What "Show another" has put up for today stays.
  async load(ctx) {
    const list = artists(), day = dayOf(ctx.now, ctx.timeZone), old = ctx.state.shown;
    ctx.state.shown = Object.fromEntries([0, 1, 2].map(i => [day + i, choose(list, day + i, old[day + i]?.more ?? 0)]));
  },
  actions: { another(ctx) { const day = dayOf(ctx.now, ctx.timeZone); ctx.state.shown[day] = choose(artists(), day, ((ctx.state.shown[day]?.more ?? 0) + 1) % 100); } },
  leftOut: { small: ["another"] },
  timeline(ctx) { return midnights(ctx.now, 2); },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, W = ctx.width - 40, H = ctx.height - 40, day = dayOf(ctx.now, ctx.timeZone), shown = ctx.state.shown, big = f !== "small" && f !== "medium";
    const now = shown[day] ?? shown[Object.keys(shown).filter(d => +d <= day).pop()], p = now?.art, look = Object.values(now?.see ?? {}), again = align => round("shuffle", "Show another", "another", {}, { frameAlign: align });
    if (!p) return VStack({ ...root, align: "leading", spacing: 0 }, Icon("palette", { font: big ? 64 : 34, style: "duotone", color: "#FFFFFF", fill: "#F2B84B", label: "Painting" }), Spacer(), t("Artwork of the day", big ? 28 : 17, "bold", { lineLimit: 2, ...LEFT }),
      f === "small" ? null : HStack({ height: 32 }, second("No pictures yet", 15, LEFT)));
    const picture = (w, h, o) => { const [pw, ph] = within(p.a, w, h); return Image(p.src, { mode: "fill", media: true, width: pw, height: ph, label: "Artwork of the day", ...o }); };
    const title = (w, h, sizes) => { const s = fit(p.title.length, w, h, sizes); return t(p.title, s, "bold", { lineLimit: Math.max(1, Math.floor((h + 3) / (s * 1.2 + 3))), minScale: 0.8, ...LEFT }); };
    const by = font => t(big ? p.by : short(p.by), font, "regular", { minScale: 0.85, ...LEFT }), meta = font => second(p.date + "", font, { minScale: 0.85, ...LEFT });

    if (f === "small") { const th = p.title.length > 16 ? 35 : 16; return VStack({ ...root, spacing: 0, padding: { horizontal: 4, bottom: 4, top: 0 } }, ZStack({ height: H - th - 24, width: W }, picture(W, H - th - 24)), Spacer({ minLength: 0 }),
      Link(p.url, VStack({ align: "leading", spacing: 4 }, t(p.title, 13, "semibold", { lineLimit: 2, minScale: 0.85, ...LEFT }), second(short(p.by), 13, { minScale: 0.85, ...LEFT })))); }
    if (f === "medium") { const [pw] = within(p.a, 140, H + 8), w = W + 4 - pw - 16; return HStack({ ...root, spacing: 16, padding: { trailing: 4 } }, Link(p.url, picture(140, H + 8)),
      VStack({ align: "leading", spacing: 0, width: w, height: H }, Link(p.url, title(w, 78, lines(p.title, 8) <= 2 ? [28] : [20, 17]), { height: 76, frameAlign: "topLeading" }), Spacer({ minLength: 0 }), HStack({ align: "bottom", spacing: 0, height: 42, frameAlign: "bottomLeading" }, VStack({ align: "leading", spacing: 8 }, by(short(p.by).length <= 13 ? 15 : 13), second(p.date, 13, LEFT)), again("bottomTrailing")))); }

    // Works in copyright by artists of the list: words that open the museum's page.
    const see = n => look.length ? VStack({ align: "leading", spacing: 0, ...LEFT }, second("See at the museum", 13, { height: 24, frameAlign: "topLeading" }), look.slice(0, n).map(q => Link(q.url, HStack({ spacing: 8, maxWidth: "infinity", height: 44 },
      VStack({ align: "leading", spacing: 3, ...LEFT }, t(q.by, 15, "semibold", LEFT), second(q.title + (q.date ? ", " + q.date : ""), 13, LEFT)), Icon("arrow-up-right", { font: 17, color: "#FFFFFFD9", label: "Open the museum page" }))))) : null;
    if (f === "extraWide") { const [pw] = within(p.a, 400, H + 8), w = W + 4 - pw - 28; return HStack({ ...root, spacing: 28, padding: { trailing: 4 } }, Link(p.url, picture(400, H + 8)),
      VStack({ align: "leading", spacing: 0, width: w, height: H }, HStack({ align: "top", spacing: 8, height: 88, frameAlign: "topLeading" }, Link(p.url, title(w - 40, 88, [28, 20])), again("topTrailing")), VStack({ align: "leading", spacing: 6, height: 48, frameAlign: "topLeading" }, by(17), meta(15)), Spacer({ minLength: 0 }), see(3))); }
    const xl = f === "extraLarge", ph = xl ? 256 : look.length ? 156 : 224;
    return VStack({ ...root, spacing: 0, align: "leading", padding: { horizontal: 4, bottom: 4 } }, Link(p.url, ZStack({ width: W + 8, height: ph, margin: { horizontal: -4 } }, picture(W + 8, ph))), Spacer({ minLength: 0 }),
      HStack({ align: "top", spacing: 8, height: 82, frameAlign: "topLeading" }, Link(p.url, VStack({ align: "leading", spacing: 6 }, title(W - 40, 34, p.title.length <= 15 ? [28] : [20, 17]), by(15), meta(15))), again("topTrailing")), Spacer({ minLength: 0 }), see(xl ? 3 : 1));
  },
};
