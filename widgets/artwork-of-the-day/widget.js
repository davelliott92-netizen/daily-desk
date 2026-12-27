// Artwork of the Day: one public-domain painting a day from the Cleveland Museum of Art's open collection, whole, on a gallery wall.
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
const LEFT = { textAlign: "leading", maxWidth: "infinity", frameAlign: "leading" }, KINDS = { All: /./, European: /European/, American: /American/, Asian: /Asian|Japan|Chin|Korea/, Medieval: /Medieval/ };
const { t, second, round, root } = system({ ground: { light: "#14604C", dark: "#0D4435" }, ink: "#FFFFFF", gray: "#FFFFFFD9", accent: "#FFFFFF", well: "#FFFFFF24", muted: "#FFFFFFC7" });
const API = "https://openaccess-api.clevelandart.org/api/artworks/", LIST = API + "?cc0=1&has_image=1&type=Painting&currently_on_view=1&limit=1000&fields=id,title,department", FIELDS = "?fields=id,title,creation_date,creators,culture,technique,images,url,did_you_know";
const mix = n => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return (n ^ (n >>> 15)) >>> 0; };   // a fixed shuffle, so that neighbors in the catalog do not follow each other
const clean = s => String(s ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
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
  settings: { category: { title: "Category", type: "list", choices: Object.keys(KINDS), default: "All", reload: true } },
  perSettings: ["days"],
  initialState: { days: {} },
  refreshMinutes: 720,
  async load(ctx) {
    const get = async (url, name) => { const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status + " for " + name + ": " + (await r.text()).slice(0, 200)); return (await r.json()).data; };
    const kind = KINDS[settingsOf(ctx).category] ?? KINDS.All, today = dayOf(ctx.now, ctx.timeZone), old = ctx.state.days ?? {};
    const ids = (await get(LIST, "the list")).filter(d => d.title && lines(d.title, 16) <= 2 && kind.test(d.department ?? "")).map(d => d.id).sort((x, y) => mix(x) - mix(y));
    if (!ids.length) throw new Error("No paintings in the list");
    const read = d => { const p = d.images?.web, fact = clean(d.did_you_know); return { title: clean(d.title), by: clean(d.creators?.[0]?.description).replace(/\s*\(.*$/, "") || clean(d.culture?.[0]).split(",")[0] || "Unknown artist", date: clean(d.creation_date), how: clean(d.technique).split(/[,;(]/)[0].trim(), src: p?.url, a: +(p?.width / p?.height).toFixed(3), url: d.url, fact: fact.length <= 150 ? fact : "" }; };
    const good = p => p.src?.startsWith("https://openaccess-cdn.clevelandart.org/") && p.url?.startsWith("https://") && p.by.length <= 32 && short(p.by).length <= 17 && p.date.length <= 16 && p.a >= 0.6 && p.a <= 2;
    // A day keeps its painting, also when the museum hangs a new one. If a work does not suit (a long scroll, no picture), the day takes another one.
    const days = {}, wanted = [-5, -4, -3, -2, -1, 0, 1, 2].map(n => today + n);
    for (const d of wanted) if (old[d]) days[d] = old[d];
    for (let round = 0; round < 5; round++) await Promise.all(wanted.filter(d => !days[d]).map(async d => { const p = read(await get(API + ids[(d + round * 61) % ids.length] + FIELDS, "a painting")); if (good(p)) days[d] = p; }));
    if (!Object.keys(days).length) throw new Error("No painting suits");
    ctx.state.days = days;
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  timeline(ctx) { return midnights(ctx.now, 2); },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, W = ctx.width - 40, H = ctx.height - 40, day = dayOf(ctx.now, ctx.timeZone), days = ctx.state.days, big = f !== "small" && f !== "medium";
    const p = days[day] || days[Object.keys(days).filter(d => +d <= day).pop()], again = align => round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: align });
    if (!p) return VStack({ ...root, align: "leading", spacing: 0 }, Icon("palette", { font: big ? 64 : 34, style: "duotone", color: "#FFFFFF", fill: "#F2B84B", label: "Painting" }), Spacer(), t("Artwork of the day", big ? 28 : 17, "bold", { lineLimit: 2, ...LEFT }),
      f === "small" ? null : HStack({ height: 32 }, second(ctx.loadError ? "Museum not reached" : "On its way", 15, LEFT), again("trailing")));
    const picture = (w, h, o) => { const [pw, ph] = within(p.a, w, h); return Image(p.src, { mode: "fill", media: true, width: pw, height: ph, label: p.title, ...o }); };
    const title = (w, h, sizes) => { const s = fit(p.title.length, w, h, sizes); return t(p.title, s, "bold", { lineLimit: Math.max(1, Math.floor((h + 3) / (s * 1.2 + 3))), minScale: 0.8, ...LEFT }); };
    const by = font => t(big ? p.by : short(p.by), font, "regular", { minScale: 0.85, ...LEFT }), meta = font => second(p.date + (p.how && p.how.length <= 18 ? " · " + p.how : ""), font, { minScale: 0.85, ...LEFT });

    if (f === "small") { const th = p.title.length > 16 ? 35 : 16; return VStack({ ...root, spacing: 0, padding: { horizontal: 4, bottom: 4, top: 0 } }, ZStack({ height: H - th - 24, width: W }, picture(W, H - th - 24)), Spacer({ minLength: 0 }),
      Link(p.url, VStack({ align: "leading", spacing: 4 }, t(p.title, 13, "semibold", { lineLimit: 2, minScale: 0.85, ...LEFT }), second(short(p.by), 13, { minScale: 0.85, ...LEFT })))); }
    if (f === "medium") { const [pw] = within(p.a, 140, H + 8), w = W + 4 - pw - 16; return HStack({ ...root, spacing: 16, padding: { trailing: 4 } }, Link(p.url, picture(140, H + 8)),
      VStack({ align: "leading", spacing: 0, width: w, height: H }, Link(p.url, title(w, 78, lines(p.title, 8) <= 2 ? [28] : [20, 17]), { minHeight: 32, frameAlign: "topLeading" }), Spacer({ minLength: 0 }), HStack({ align: "bottom", spacing: 0, height: 42 }, VStack({ align: "leading", spacing: 8 }, by(short(p.by).length <= 13 ? 15 : 13), second(p.date, 13, LEFT)), again("bottomTrailing")))); }

    // The days before, each a small picture that opens its page.
    const before = (n, size) => HStack({ spacing: 8 }, [-1, -2, -3, -4, -5].map(d => days[day + d]).filter(Boolean).slice(0, n).map(q => Link(q.url, Image(q.src, { mode: "fill", media: true, width: size, height: size, label: q.title }))));
    if (f === "extraWide") { const [pw] = within(p.a, 400, H + 8), w = W + 4 - pw - 28, n = Math.min(5, Math.floor((w + 8) / 64)); return HStack({ ...root, spacing: 28, padding: { trailing: 4 } }, Link(p.url, picture(400, H + 8)),
      VStack({ align: "leading", spacing: 0, width: w, height: H }, HStack({ align: "top", spacing: 8 }, Link(p.url, title(w - 40, 108, [34, 28, 20])), again("topTrailing")), VStack({ align: "leading", spacing: 6, padding: { top: 12 } }, by(17), meta(15)),
        p.fact ? second(p.fact, 15, { lineLimit: 5, minScale: 0.85, padding: { top: 16 }, ...LEFT }) : null, Spacer({ minLength: 0 }), second("Previous days", 13, { padding: { bottom: 8 } }), before(n, 56))); }
    const xl = f === "extraLarge", ph = xl ? 264 : p.fact.length > 80 ? 174 : p.fact ? 188 : 224, small = Math.floor((W - 32) / 5);
    return VStack({ ...root, spacing: 0, align: "leading", padding: { horizontal: 4, bottom: 4 } }, Link(p.url, ZStack({ width: W + 8, height: ph, margin: { horizontal: -4 } }, picture(W + 8, ph))), Spacer({ minLength: 0 }), HStack({ align: "top", spacing: 8 }, Link(p.url, VStack({ align: "leading", spacing: 6 }, title(W - 40, 51, p.title.length <= 15 ? [28] : [20, 17]), by(15), meta(15))), again("topTrailing")),
       p.fact ? second(p.fact, 13, { lineLimit: 3, minScale: 0.85, padding: { top: 8 }, ...LEFT }) : null,
      xl ? [Spacer({ minLength: 0 }), before(5, small)] : null);
  },
};
