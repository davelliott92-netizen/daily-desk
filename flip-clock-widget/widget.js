// Flip clock: two split cards (hours, minutes) on a background color picked in Edit Widget.
const DAY = 86400000, MINUTE = 60000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));

const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));

const P = (light, dark) => ({ light, dark });
const WHITE = "#FFFFFF";
const DARK_CARD = { top: "#25272C", bottom: "#17181B", digits: WHITE };
// ground: the background, in light and dark mode. ink: the date on it.
const COLORS = {
  Blue: { ground: P("#1F5FBF", "#1B4F9E"), ink: WHITE },
  Teal: { ground: P("#0F6E73", "#0D5C60"), ink: WHITE },
  Green: { ground: P("#1F7044", "#1B5E3A"), ink: WHITE },
  Purple: { ground: P("#6240B0", "#523596"), ink: WHITE },
  Red: { ground: P("#B3262E", "#962027"), ink: WHITE },
  Orange: { ground: P("#FF9440", "#9A4A0C"), ink: P("#331700", WHITE) },
  Yellow: { ground: P("#FFD23F", "#7A5B00"), ink: P("#2E2300", WHITE) },
  Pink: { ground: P("#FF9EBB", "#98355A"), ink: P("#3D0A1C", WHITE) },
  White: { ground: P("#FFFFFF", "#3E4147"), ink: P("#17181B", WHITE) },
  Black: { ground: "#000000", ink: WHITE, leaf: { top: "#42454C", bottom: "#33363C", digits: WHITE } }, // lighter cards, to stand off the black
};

// One card: a lighter upper leaf, a darker lower leaf, the digits, and the hinge line in the background color.
const card = (value, label, w, h, font, ground, leaf) => ZStack(
  { width: w, height: h, background: leaf.bottom, cornerRadius: "concentric", label },
  Rectangle({ fill: leaf.top, width: w, height: h / 2, offset: { x: 0, y: -h / 4 } }),
  Text(value, { id: label + value, font, weight: "bold", minScale: 0.7, color: leaf.digits, lineLimit: 1, accentable: true, transition: "push:top", animation: { curve: "snappy", duration: 0.5, value } }),
  Rectangle({ fill: ground, width: w, height: h > 150 ? 4 : 2 }),
);

widget = {
  layout: 2,
  settings: {
    option: { title: "Background", type: "list", choices: Object.keys(COLORS), default: "Blue" },
  },
  initialState: {},
  refreshMinutes: 15,
  // iOS gets the picture of each of the next 60 minutes ahead of time.
  timeline(ctx) {
    const next = (Math.floor(ctx.now / MINUTE) + 1) * MINUTE;
    return Array.from({ length: 60 }, (_, i) => ({ at: next + i * MINUTE, state: {} }));
  },
  render(ctx) {
    const { ground, ink, leaf = DARK_CARD } = COLORS[settingsOf(ctx).option] ?? COLORS.Blue;
    const d = new Date(ctx.now), hr = d.getHours(), h12 = ctx.units?.hours === 12;
    const hours = h12 ? String(hr % 12 || 12) : String(hr).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");
    const half = h12 ? " · " + (hr < 12 ? "AM" : "PM") : "";
    const today = dayAt(d.getFullYear(), d.getMonth() + 1, d.getDate());

    const f = ctx.family, W = ctx.width - 32, H = ctx.height - 32, small = f === "small", tall = f === "extraLarge";
    const gap = small ? 6 : 8;
    // [height of the date's room, its font, digit font]
    const LOW = 4; // the date stands 20 from the edge, the cards 16
    const [room, dateFont, digits] = { small: [28, 13, 42], medium: [32, 15, 80], large: [76, 28, 100], extraLarge: [80, 28, 176], extraWide: [48, 20, 224] }[f] ?? [28, 15, 48];
    const cw = tall ? W : (W - gap) / 2, ch = tall ? (H - room - gap) / 2 : H - room;
    const cards = [card(hours, "Hours " + hours, cw, ch, digits, ground, leaf), card(minutes, "Minutes " + minutes, cw, ch, digits, ground, leaf)];
    const dateText = (s, font, weight) => Text(s, { font, weight, color: ink, lineLimit: 1, minScale: 0.8 });
    const long = f === "large" || tall;

    return VStack({ containerBackground: { linear: [ground, ground] }, tint: ink, color: ink, spacing: 0, maxWidth: "infinity", maxHeight: "infinity", frameAlign: "top" },
      tall ? VStack({ spacing: gap }, cards) : HStack({ spacing: gap }, cards),
      long
        ? VStack({ spacing: 2, height: room - LOW, frameAlign: "bottom" },
          dateText(sayDay(today, ctx.locale, { weekday: "long" }), dateFont, "bold"),
          dateText(sayDay(today, ctx.locale, { month: "long", day: "numeric" }) + half, 17, "regular"))
        : Text(sayDay(today, ctx.locale, small ? undefined : { weekday: "long", month: "long", day: "numeric" }) + half, { font: dateFont, weight: "semibold", color: ink, lineLimit: 1, minScale: 0.8, height: room - LOW, frameAlign: "bottom" }));
  },
  extraWide: ctx => widget.render(ctx),
};
