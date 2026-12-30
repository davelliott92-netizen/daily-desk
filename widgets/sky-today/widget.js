// Sky Today: the sun on its arc from sunrise to sunset (the moon by night), over the next 24 hours of temperature, rain and wind.
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const draw = (d, w, h, paint) => Path({ d, width: w, height: h, ...paint });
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
const line = (color, lineWidth = 2) => ({ stroke: color, lineWidth, lineCap: "round" });
const onGrid = s => s.match(/[A-Z][^A-Z]*/g).map(c => [c[0], ...(c.slice(1).match(/[\d.]+/g) || []).map((v, i) => (c[0] === "A" && i > 2 ? +v : v / 20))]);   // a line on a grid of 20 x 20
const SKY_GLYPHS = { low: "M5 17.4C3.3 17.4 2 16.1 2 14.4C2 12.9 3.1 11.6 4.6 11.4C5.3 9.6 7 8.4 9 8.4C11.4 8.4 13.3 10.1 13.7 12.4C14.9 12.7 15.8 13.7 15.8 14.9C15.8 16.3 14.7 17.4 13.3 17.4Z", mid: "M5.6 15.6C3.7 15.6 2.2 14.1 2.2 12.2C2.2 10.5 3.5 9 5.2 8.8C6 6.4 7.9 4.6 10.2 4.6C12.9 4.6 15.1 6.8 15.5 9.6C16.9 9.9 17.8 11.2 17.8 12.6C17.8 14.3 16.6 15.6 15 15.6Z", high: "M5.6 12.4C3.7 12.4 2.2 10.9 2.2 9C2.2 7.3 3.5 5.8 5.2 5.6C6 3.6 7.9 2.2 10.2 2.2C12.9 2.2 15.1 4.2 15.5 6.8C16.9 7.1 17.8 8.2 17.8 9.6C17.8 11.2 16.6 12.4 15 12.4Z",
  sun: "M9.4 6.8C9.9 5.2 11.4 4.2 13 4.2C15.1 4.2 16.8 5.9 16.8 8C16.8 9.1 16.3 10.1 15.6 10.8C15.3 10.7 15.1 10.6 14.9 10.6C14 8.4 11.9 6.9 9.4 6.8Z", rays: "M13 1L13 2.2M17.9 3.1L17.1 3.9M20 8L18.8 8M8.1 3.1L8.9 3.9", moon: "M10.4 6.9C10.5 4.6 11.9 2.7 13.9 2C13.5 4.9 15.6 7.6 18.6 7.7C18.1 9.3 16.9 10.5 15.4 11C15.2 10.9 15.1 10.8 14.9 10.7C14.1 8.7 12.4 7.3 10.4 6.9Z",
  rain: "M6.4 14.6L5.4 17.8M10.4 14.6L9.4 17.8M14.4 14.6L13.4 17.8", drizzle: "M6 14.8L5.7 15.8M10 16.6L9.7 17.6M14 14.8L13.7 15.8", snow: "M6 15.2L6 15.3M10 15.2L10 15.3M14 15.2L14 15.3M8 17.8L8 17.9M12 17.8L12 17.9", fog: "M4 14.9L14 14.9M6 17.6L16 17.6", storm: "M10.8 13.2L7.6 16.6L9.8 16.6L9 19.4L12.6 15.6L10.2 15.6Z" };
const skyGlyph = (kind, font, cloud, sun, wet = cloud, night = false) => { const s = font * 1.2, fill = (k, c) => draw(onGrid(SKY_GLYPHS[k]), s, s, { fill: c }), rule = (k, c, w = 13) => draw(onGrid(SKY_GLYPHS[k]), s, s, line(c, s / w));   // the weather. kind: clear, partly, cloud, fog, drizzle, rain, snow, storm. cloud, sun, wet: colors
  return kind === "clear" ? Icon(night ? "moon" : "sun", { style: "fill", font, color: sun, label: kind }) : ZStack({ width: s, height: s, label: kind }, kind === "partly" ? [fill("low", cloud), fill(night ? "moon" : "sun", sun), night ? null : rule("rays", sun, 16)] : kind === "cloud" ? fill("mid", cloud) : [fill("high", cloud), kind === "storm" ? fill(kind, sun) : rule(kind, kind === "rain" || kind === "drizzle" ? wet : cloud, kind === "snow" ? 11 : 13)]); };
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
const moonPhase = k => {
  const T = k / 1236.85, E = 1 - 0.002516 * T, r = Math.PI / 180, q = Math.round((k % 1 + 1) % 1 * 4);
  const M = (2.5534 + 29.1053567 * k) * r, A = (201.5643 + 385.81693528 * k + 0.0107582 * T * T) * r, F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T) * r, O = (124.7746 - 1.56375588 * k) * r, s = Math.sin, c = Math.cos;
  const fix = q % 2 === 0
    ? (q ? -0.40614 : -0.4072) * s(A) + (q ? 0.17302 : 0.17241) * E * s(M) + (q ? 0.01614 : 0.01608) * s(2 * A) + (q ? 0.01043 : 0.01039) * s(2 * F) + (q ? 0.00734 : 0.00739) * E * s(A - M) - (q ? 0.00515 : 0.00514) * E * s(A + M) + (q ? 0.00209 : 0.00208) * E * E * s(2 * M)
      - 0.00111 * s(A - 2 * F) - 0.00057 * s(A + 2 * F) + 0.00056 * E * s(2 * A + M) - 0.00042 * s(3 * A) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F) - 0.00024 * E * s(2 * A - M) - 0.00017 * s(O)
    : -0.62801 * s(A) + 0.17172 * E * s(M) - 0.01183 * E * s(A + M) + 0.00862 * s(2 * A) + 0.00804 * s(2 * F) + 0.00454 * E * s(A - M) + 0.00204 * E * E * s(2 * M) - 0.0018 * s(A - 2 * F) - 0.0007 * s(A + 2 * F) - 0.0004 * s(3 * A)
      - 0.00034 * E * s(2 * A - M) + 0.00032 * E * s(M + 2 * F) + 0.00032 * E * s(M - 2 * F) - 0.00028 * E * E * s(A + 2 * M) + 0.00027 * E * s(2 * A + M) - 0.00017 * s(O)
      + (q === 1 ? 1 : -1) * (0.00306 - 0.00038 * E * c(M) + 0.00026 * c(A));
  return (2451550.09766 + 29.530588861 * k + 0.00015437 * T * T + fix - 2440587.5) * DAY - 70000;   // the tables give Terrestrial Time, which is about 70 s ahead of the clocks
};
const MOON_0 = 10962.76, MOON_MONTH = 29.530588861;   // the new moon of k = 0 (Jan 6 2000), in days since 1970, and the mean month in days: only to find the k near a moment
const MOON_NAMES = ["New Moon", "Waxing Crescent", "First Quarter", "Waxing Gibbous", "Full Moon", "Waning Gibbous", "Last Quarter", "Waning Crescent"];
// The next n of the 4 main phases after now: [{ at: ms, name }]. For the date and the count: dayOf(at, zone), daysUntil(at, now, zone).
const nextMoonPhases = (now, n = 4) => { let k = Math.floor((now / DAY - MOON_0) / MOON_MONTH * 4) / 4 - 0.5; while (moonPhase(k) <= now) k += 0.25; return Array.from({ length: n }, (_, i) => ({ at: moonPhase(k + i / 4), name: MOON_NAMES[Math.round(((k + i / 4) % 1 + 1) % 1 * 4) % 4 * 2] })); };
// The moon at a moment. turn: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. lit: the lit share, 0 to 1. waxing: the lit part grows. Seen from the northern half of the Earth it is then on the right. name: the name of a main phase only on the calendar day of that phase, in the zone.
const moonAt = (now, zone) => {
  const next = nextMoonPhases(now, 1)[0], q = MOON_NAMES.indexOf(next.name) / 2, k = Math.round((next.at / DAY - MOON_0) / MOON_MONTH * 4) / 4, before = moonPhase(k - 0.25);
  const turn = (((q - 1 + (now - before) / (next.at - before)) / 4) % 1 + 1) % 1, today = dayOf(now, zone);
  const name = dayOf(next.at, zone) === today ? next.name : dayOf(before, zone) === today ? MOON_NAMES[(q + 3) % 4 * 2] : MOON_NAMES[Math.floor(turn * 4) * 2 + 1];
  return { turn, lit: (1 - Math.cos(turn * 2 * Math.PI)) / 2, waxing: turn < 0.5, name };
};

// Copy this line, and read values only by it: ctx.settings can be missing.
const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));
const HOUR = 3600000, INK = "#FFFFFF", SOFT = "#FFFFFFD9", TRACK = "#FFFFFF3D", SUN = "#FFD34D", MOON = "#E6ECFF", WET = "#8FD6FF";
const P = (light, dark) => ({ light, dark }), LEFT = { maxWidth: "infinity", frameAlign: "leading" };
// White ink passes on each ground.
const SKIES = { sun: P("#0F62BF", "#0B3D78"), grey: P("#2D62A3", "#1B3E6B"), wet: P("#27508C", "#183459"), night: "#131F5C" };
const snowy = c => (c >= 71 && c <= 77) || c === 85 || c === 86, rainy = c => c >= 51 && !snowy(c);
const word = c => (c === 0 ? "Clear" : c === 1 ? "Mostly clear" : c === 2 ? "Partly cloudy" : c === 3 ? "Overcast" : c <= 48 ? "Fog" : c <= 57 ? "Drizzle" : c <= 67 ? "Rain" : c <= 77 ? "Snow" : c <= 82 ? "Showers" : c <= 86 ? "Snow showers" : "Thunderstorm");
const glyph = (c, size) => skyGlyph(c === 0 ? "clear" : c <= 2 ? "partly" : c === 3 ? "cloud" : c <= 48 ? "fog" : c <= 57 ? "drizzle" : snowy(c) ? "snow" : c >= 95 ? "storm" : "rain", size, INK, SUN, WET);
// The lit part of the moon as 1 path in a square: the outer half circle, then the edge of the shadow back to the top.
const moonDisc = (m, d) => { const s = m.waxing ? 1 : -1, e = 0.5 * (1 - 2 * m.lit), x = v => 0.5 + s * v, k = 0.2761, a = 0.5523;
  return ZStack({ width: d, height: d, label: "Moon" }, Circle({ fill: "#FFFFFF33", width: d, height: d }), m.lit < 0.02 ? null : draw([["M", 0.5, 0], ["C", x(k), 0, x(0.5), 0.5 - k, x(0.5), 0.5], ["C", x(0.5), 0.5 + k, x(k), 1, 0.5, 1],
    ["C", x(e * a), 1, x(e), 0.5 + k, x(e), 0.5], ["C", x(e), 0.5 - k, x(e * a), 0, 0.5, 0], ["Z"]], d, d, { fill: MOON })); };

// Everything that the pictures say, worked out for the moment ctx.now.
const read = ctx => {
  const w = ctx.state.w, now = ctx.now, u = ctx.units, zone = w.zone, h12 = u.hours === 12, F = ctx.units.temperature === "fahrenheit", miles = u.system === "uk" || u.system === "us";
  const i = Math.max(0, Math.min(w.temp.length - 24, Math.floor((now - w.t0) / HOUR))), cut = a => a.slice(i, i + 24);
  const deg = c => Math.round(F ? c * 1.8 + 32 : c), wind = v => Math.round(miles ? v / 1.609344 : v);
  const clock = ms => formatOf(h12 ? "en-US" : "en-GB", { hour: h12 ? "numeric" : "2-digit", minute: "2-digit", hour12: h12, timeZone: zone }).format(new Date(ms));
  const hourAt = n => { const s = clock(w.t0 + (i + n) * HOUR); return h12 ? s.replace(/:00/, "") : s; };
  const day = w.days.filter(d => d.at <= now).pop() ?? w.days[0], next = w.days[w.days.indexOf(day) + 1] ?? day;
  const light = now >= day.rise && now < day.set, D = DAY, code = now - w.at < HOUR ? w.code : w.codes[i], temp = now - w.at < HOUR ? w.now : w.temp[i];
  const from = light ? day.rise : now < day.rise ? day.set - D : day.set, to = light ? day.set : now < day.rise ? day.rise : next.at > day.at ? next.rise : day.rise + D;
  // An hour is wet when rain is more likely than not.
  const wet = cut(w.rain).map(v => v >= 50), turn = wet.findIndex(v => v !== wet[0]), wetAt = wet[0] ? 0 : turn, what = wetAt >= 0 && snowy(cut(w.codes)[wetAt]) ? "Snow" : "Rain";
  const verdict = (wet[0] ? what : "Dry") + (turn < 0 ? " for 24 hours" : " until " + hourAt(turn));
  // The device can give its last known place. Say so once that is 3 hours old.
  const old = w.seen ? Math.floor((now - w.seen) / HOUR) : 0, stale = old < 3 ? "" : old < 48 ? "Place " + old + "h old" : "Place " + Math.floor(old / 24) + "d old";
  const left = Math.max(0, Math.round((to - now) / 60000));
  return { w, i, stale, deg, wind, clock, hourAt, day, light, code, k: Math.min(1, Math.max(0, (now - from) / (to - from))), from, to, verdict, temps: cut(w.temp).map(deg), rains: cut(w.rain), winds: cut(w.wind).map(wind),
    now: deg(temp) + (F ? "°F" : "°C"), unit: miles ? "mph" : "km/h", sunLine: (light ? "Sunset " : "Sunrise ") + clock(to), left: Math.floor(left / 60) + "h " + left % 60 + "m to " + (light ? "sunset" : "sunrise"), moon: moonAt(now, zone), zone };
};
const skyFor = (code, light) => SKIES[!light ? "night" : rainy(code) || snowy(code) ? "wet" : code >= 3 ? "grey" : "sun"];

const seek = async name => { const get = async q => { const r = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=" + encodeURIComponent(q)); return r.ok ? (await r.json()).results?.[0] : null; };
  const hit = await get(name); if (hit || name.includes(",")) return hit;
  const p = name.trim().split(/\s+/), tries = [1, 2].filter(n => p.length > n).map(n => p.slice(0, -n).join(" ") + ", " + p.slice(-n).join(" "));
  return (await Promise.all(tries.map(get))).find(Boolean); };

widget = {
  layout: 2,
  settings: { location: { title: "Location", type: "text", default: "", reload: true } },
  perSettings: ["w", "place", "missing"],
  initialState: { w: null, place: "", missing: "" },
  refreshMinutes: 30,
  async load(ctx) {
    // A place typed in Edit Widget wins. With none, the forecast follows the device.
    const name = String(settingsOf(ctx).location ?? "").trim();
    let spot, seen = 0;
    if (name) { spot = await seek(name); if (!spot) { ctx.state.w = null; ctx.state.missing = "City not found"; return; } }
    else {
      let here;
      try { here = await location.current({ maxAge: 600, place: true }); } catch (e) { if (!ctx.state.w) throw e; ctx.state.w = null; ctx.state.place = ""; ctx.state.missing = "No location yet"; return; }
      spot = { latitude: here.latitude, longitude: here.longitude, name: here.place?.city ?? here.place?.region ?? "Here" }; seen = here.timestamp;
    }
    const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + spot.latitude.toFixed(2) + "&longitude=" + spot.longitude.toFixed(2)
      + "&current=temperature_2m,weather_code&hourly=temperature_2m,precipitation_probability,wind_speed_10m,weather_code&past_hours=1&forecast_hours=36"
      + "&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,sunrise,sunset&forecast_days=7&timezone=auto&timeformat=unixtime");
    if (!r.ok) throw new Error("HTTP " + r.status + " for the forecast: " + (await r.text()).slice(0, 200));
    const d = await r.json(), h = d.hourly, y = d.daily, whole = a => a.map(v => Math.round(v ?? 0));
    ctx.state.w = { seen, zone: d.timezone, at: d.current.time * 1000, now: d.current.temperature_2m, code: d.current.weather_code, t0: h.time[0] * 1000, temp: h.temperature_2m.map((v, i, a) => v ?? a[i - 1] ?? 0), rain: whole(h.precipitation_probability), wind: whole(h.wind_speed_10m), codes: whole(h.weather_code),
      days: y.time.map((t, i) => ({ at: t * 1000, hi: y.temperature_2m_max[i], lo: y.temperature_2m_min[i], code: y.weather_code[i], rain: y.precipitation_probability_max[i] ?? 0, rise: y.sunrise[i] * 1000, set: y.sunset[i] * 1000 })) };
    ctx.state.place = spot.name + (spot.country ? ", " + (/^(US|CA|AU)$/.test(spot.country_code) && spot.admin1 ? spot.admin1 : spot.country_code === "GB" ? "UK" : spot.country.length > 9 ? spot.country_code : spot.country) : ""); ctx.state.missing = "";
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  timeline(ctx) { const next = Math.ceil((ctx.now + 1000) / HOUR) * HOUR; return Array.from({ length: 8 }, (_, i) => ({ at: next + i * HOUR, state: {} })); },
  lockScreen: {
    circular: ctx => { if (!ctx.state.w) return Icon("sun-horizon", { font: 28, label: "Sky" }); const s = read(ctx), lo = Math.min(...s.temps), hi = Math.max(...s.temps, lo + 1);
      return Gauge({ value: Math.min(hi, Math.max(lo, parseInt(s.now))), min: lo, max: hi, valueLabel: parseInt(s.now) + "°", label: "Temperature", style: "circular" }); },
    rectangular: ctx => { const s = ctx.state.w ? read(ctx) : null, l = (v, weight) => Text(v, { font: 15, weight, lineLimit: 1, minScale: 0.8 });
      return VStack({ align: "leading", spacing: 0, ...LEFT }, l(s ? s.now + " " + ctx.state.place.split(",")[0] : "Sky today", "semibold"), l(s ? s.verdict : "No forecast yet"), s ? l(s.sunLine) : null); },
    inline: ctx => Text(ctx.state.w ? read(ctx).now + " " + read(ctx).verdict : "No forecast yet"),
  },
  extraWide: ctx => widget.render(ctx),
  render(ctx) {
    const f = ctx.family, W = ctx.width, has = ctx.state.w, s = has ? read(ctx) : null, light = s ? s.light : true;
    const { t, second, round, root } = system({ ground: skyFor(s ? s.code : 0, light), well: TRACK, ink: INK, gray: SOFT, accent: light ? SUN : MOON, muted: "#FFFFFFC7" });
    // The motif. Its left end is sunrise and its right end sunset (by night the other way round). The disc stands where the time is.
    const dome = (r, ...kids) => { const k = s ? s.k : 0.5, a = Math.PI * k, d = f === "small" ? 14 : f === "medium" ? 20 : 24, tone = light ? SUN : MOON;
      return ZStack({ align: "bottom", width: r * 2, height: r + d / 2, label: "The sun or moon on its arc" },
        ZStack({ align: "topLeading", width: r * 2, height: r }, draw([["A", 0.5, 1, 1, 180, 360], ["Z"]], r * 2, r, { fill: "#FFFFFF1A" }), draw([["A", 0.5, 1, 1, 180, 360]], r * 2, r, line(TRACK, 4)),
          s && k > 0.02 ? draw([["A", 0.5, 1, 1, 180, 180 + 180 * k]], r * 2, r, line(tone, 4)) : null,
          ZStack({ width: d, height: d, offset: { x: r - r * Math.cos(a) - d / 2, y: r - r * Math.sin(a) - d / 2 } }, Circle({ fill: tone, width: d, height: d }))),
        VStack({ spacing: 0, padding: { bottom: 2 } }, kids)); };
    if (!s) { const big = f !== "small" && f !== "medium"; return VStack({ ...root, spacing: 12 }, Spacer({ minLength: 0 }), dome(big ? 110 : 52), t(ctx.state.missing ? ctx.state.missing : ctx.loadError ? "No forecast yet" : "Sky today", big ? 20 : 15, "semibold"), Spacer({ minLength: 0 })); }

    const place = (font, o) => second(ctx.state.place, font, { minScale: 0.75, ...o }), temp = font => t(s.now, font, "bold", { accentable: true, contentTransition: "numericText" });
    if (f === "small") return VStack({ ...root, spacing: 0 }, dome(50, temp(28)), Spacer({ minLength: 0 }), place(13, { padding: { bottom: 4 } }), t(s.verdict, 15, "semibold", { minScale: 0.8 }), second(s.stale || s.sunLine, 13, { padding: { top: 4 } }));

    // The strips: 24 columns for the next 24 hours, the same columns in each, so that they read down.
    const again = round("arrow-clockwise", "Refresh", "refresh", {}, { frameAlign: "topTrailing" });
    const curve = (v, w, h, color) => { const lo = Math.min(...v), span = Math.max(4, Math.max(...v) - lo), x = i => (i + 0.5) / 24, y = i => 0.1 + 0.8 * (1 - (v[i] - lo) / span), path = [["M", x(0), y(0)], ...v.slice(1, -1).map((_, n) => ["Q", x(n + 1), y(n + 1), x(n + 1.5), (y(n + 1) + y(n + 2)) / 2]), ["L", x(23), y(23)]];
      return ZStack({ align: "topLeading", width: w, height: h }, draw([...path, ["L", x(23), 1], ["L", x(0), 1], ["Z"]], w, h, { fill: { linear: [{ color, opacity: 0.4 }, { color, opacity: 0.04 }], from: "top", to: "bottom" } }), draw(path, w, h, line(color, 3)), Circle({ fill: color, width: 10, height: 10, offset: { x: x(0) * w - 5, y: y(0) * h - 5 } })); };
    const bars = (v, top, w, h, color) => { const c = w / 24, b = Math.round(c * 0.6); return HStack({ align: "bottom", spacing: 0, width: w, height: h }, v.map(n => ZStack({ align: "bottom", frameAlign: "bottom", width: c, height: h }, Capsule({ fill: n > 0 ? color : TRACK, width: b, height: Math.max(b, Math.min(1, n / top) * h) })))); };
    const hours = (w, step) => HStack({ spacing: 0, width: w }, Array.from({ length: 24 / step }, (_, n) => t(n ? s.hourAt(n * step) : "Now", 13, "regular", { color: SOFT, width: w * step / 24, frameAlign: "leading" })));
    const ends = w => HStack({ spacing: 0, width: w }, second(s.clock(s.from), 15), Spacer({ minLength: 0 }), second(s.clock(s.to), 15));
    const gust = Math.max(...s.winds), most = Math.max(...s.rains), lo = Math.min(...s.temps), hi = Math.max(...s.temps);

    if (f === "medium") { const w = W - 40 - 136 - 24; return HStack({ ...root, spacing: 24 },
      VStack({ spacing: 0, width: 136, maxHeight: "infinity" }, dome(68, temp(34)), ends(136), Spacer({ minLength: 0 }), second(s.stale || "Wind " + s.winds[0] + " " + s.unit, 15)),
      VStack({ align: "leading", spacing: 0, width: w, maxHeight: "infinity" }, HStack({ align: "top", spacing: 0, height: 38 }, VStack({ align: "leading", spacing: 4 }, place(13, LEFT), t(s.verdict, 15, "semibold", { minScale: 0.8, ...LEFT })), again), curve(s.temps, w, 28, SUN), Spacer({ minLength: 0 }), bars(s.rains, 100, w, 24, WET), Spacer({ minLength: 0 }), hours(w, 8))); }

    const wide = f === "extraWide", w = wide ? Math.floor((W - 72) / 2) : W - 40, r = 72, side = w - r * 2 - 24, m = s.moon;
    const strip = (name, note, graph) => VStack({ align: "leading", spacing: 4 }, HStack({ spacing: 8, width: w }, t(name, 13, "semibold", LEFT), second(note, 13)), graph);
    const phase = m.name[0] + m.name.slice(1).toLowerCase();
    const main = VStack({ align: "leading", spacing: 0, width: w, height: 318 },
      HStack({ align: "top", spacing: 8, height: 32 }, t(ctx.state.place, 17, "semibold", { minScale: 0.8, ...LEFT }), wide ? null : again),
      HStack({ align: "top", spacing: 24, height: 102 }, VStack({ spacing: 2, width: r * 2 }, dome(r, temp(34)), ends(r * 2)),
        VStack({ align: "leading", spacing: 0, width: side, height: 102 }, t(s.verdict, 17, "semibold", { lineLimit: 2, ...LEFT }), second(s.stale || word(s.code), 15, { padding: { top: 8 } }), Spacer({ minLength: 0 }),
          wide ? second(s.left, 13) : HStack({ spacing: 8 }, moonDisc(m, 24), second(phase, 13, { lineLimit: 2, ...LEFT })))),
      Spacer({ minLength: 0 }), strip("Temperature", lo + "° to " + hi + "°", curve(s.temps, w, 38, SUN)),
      Spacer({ minLength: 0 }), strip("Chance of rain", most + "% at most", bars(s.rains, 100, w, 26, WET)),
      Spacer({ minLength: 0 }), strip("Wind", "up to " + gust + " " + s.unit, bars(s.winds, Math.max(gust, 20), w, 20, "#FFFFFFB3")), Spacer({ height: 4 }), hours(w, wide ? 4 : 6));
    if (f === "large") return VStack({ ...root, spacing: 0 }, main);

    // The days: each with its span on the scale of the week.
    const days = s.w.days.filter(d => d.at >= s.day.at).slice(wide ? 0 : 1, wide ? 7 : 6), low = Math.min(...days.map(d => d.lo)), high = Math.max(...days.map(d => d.hi)), bar = w - 50 - 28 - 44 - 36 - 36 - 40, x = v => bar * (v - low) / Math.max(1, high - low), num = { width: 36, frameAlign: "trailing", monospacedDigit: true };
    const row = h => d => HStack({ spacing: 8, height: h, width: w }, t(d === s.day ? "Today" : sayDay(dayOf(d.at + 12 * HOUR, s.zone), ctx.locale, { weekday: "short" }), 15, "semibold", { width: 50, frameAlign: "leading" }), ZStack({ width: 28 }, glyph(d.code, 17)), t(d.rain + "%", 15, "regular", { ...num, width: 44, color: WET }),
      second(s.deg(d.lo) + "°", 15, num), ZStack({ align: "leading", width: bar, height: 8 }, Capsule({ fill: TRACK, width: bar, height: 8 }), Capsule({ fill: SUN, width: Math.max(8, x(d.hi) - x(d.lo)), height: 8, offset: { x: x(d.lo) } })), t(s.deg(d.hi) + "°", 15, "semibold", num));
    if (!wide) return VStack({ ...root, spacing: 0 }, main, Spacer({ minLength: 0 }), VStack({ spacing: 0 }, days.map(row(36))));
    const full = nextMoonPhases(ctx.now, 4).find(p => p.name === "Full Moon");
    return HStack({ ...root, spacing: 32 }, main, VStack({ align: "leading", spacing: 0, width: w, height: 318 }, HStack({ spacing: 16, height: 76 }, moonDisc(m, 72),
      VStack({ align: "leading", spacing: 8, ...LEFT }, t(phase, 17, "semibold"), second(Math.round(m.lit * 100) + "% lit", 15), full ? second("Full moon " + sayDay(dayOf(full.at, s.zone), ctx.locale, { weekday: "short", month: "short", day: "numeric" }), 15) : null), VStack({ height: 76 }, again, Spacer())),
      Spacer({ minLength: 0 }), VStack({ spacing: 0 }, days.map(row(32)))));
  },
};
