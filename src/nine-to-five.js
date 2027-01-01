// A year of GDP made between 9:00 and 17:00, so 1% of GDP is 4.8 minutes.
export const DAY = 480;
// Below this many minutes the two IMF accounts are treated as agreeing.
export const doubt = 10;
export const functions = [
  "interest",
  "pensions",
  "social",
  "health",
  "education",
  "safety",
  "economy",
  "other",
];
const exact = (percent) => (percent * DAY) / 100;
const whole = (percent) => Math.round(exact(percent));

// Largest remainder rounding: the minutes always add up to the closing time
// and stay the same whatever the order of the day.
export function day(record) {
  const { pensions, social, ...rest } = record.shares;
  // Some countries report pensions inside social protection only.
  const shares =
    pensions === null ? { ...rest, benefits: social } : record.shares;
  const parts = Object.entries(shares).map(([key, share]) => ({
    key,
    share,
    minutes: Math.floor(exact(share)),
  }));
  const end = whole(record.total);
  const missing = end - parts.reduce((n, p) => n + p.minutes, 0);
  const remainder = (p) => exact(p.share) - p.minutes;
  for (const part of [...parts]
    .sort((a, b) => remainder(b) - remainder(a))
    .slice(0, missing))
    part.minutes++;
  return { end, parts };
}

const covers = (choice, key) =>
  choice === key ||
  (choice === "benefits" && ["pensions", "social"].includes(key));

// The chosen function opens the day. Everything else follows longest first.
export function schedule(record, choice = "all") {
  let at = 0;
  return day(record)
    .parts.sort(
      (a, b) =>
        covers(choice, b.key) - covers(choice, a.key) || b.share - a.share,
    )
    .map(({ key, share, minutes }) => ({
      key,
      share,
      from: at,
      to: (at += minutes),
      chosen: covers(choice, key),
    }));
}

// Turn a requested function into one that this country reports.
export function option(record, key) {
  if (key !== "benefits" && !functions.includes(key)) return "all";
  return record?.shares.pensions === null && covers("benefits", key)
    ? "benefits"
    : key;
}

function measure(record, choice) {
  const { end, parts } = day(record);
  if (choice === "all") return { share: record.total, minutes: end };
  const own = parts.filter((p) => covers(choice, p.key));
  const total = (field) => own.reduce((n, p) => n + p[field], 0);
  return own.length
    ? { share: total("share"), minutes: total("minutes") }
    : { share: null, minutes: null };
}

// Order by the minutes on screen, then by the exact share. Countries without
// the figure go last and get no place.
export function ranking(countries, choice) {
  return Object.entries(countries)
    .map(([code, record]) => ({ code, record, ...measure(record, choice) }))
    .sort(
      (a, b) =>
        (b.minutes ?? -1) - (a.minutes ?? -1) ||
        b.share - a.share ||
        a.code.localeCompare(b.code),
    )
    .map((row, i) => ({ ...row, place: row.minutes === null ? null : i + 1 }));
}

export function funding(record) {
  const tax = whole(record.tax),
    revenue = whole(record.revenue);
  return { tax, revenue, gap: whole(record.total) - revenue };
}

// Minutes between this account and the outlook that sets TAXDAQ's totals.
export function difference({ total, outlook }) {
  const gap = whole(total - outlook);
  return Math.abs(gap) < doubt ? 0 : gap;
}

// The table by function misses or repeats more than 5% of the account, so its
// shares were stretched or shrunk to the total. The total and the interest come
// from the account itself.
export const scaled = ({ byFunction, total }, key) =>
  !["all", "interest"].includes(key) && Math.abs(byFunction / total - 1) > 0.05;

export function reading(minute, pt = false) {
  const hour = 9 + Math.floor(minute / 60);
  const rest = String(minute % 60).padStart(2, "0");
  return pt
    ? [hour + "h" + rest, ""]
    : [((hour + 11) % 12) + 1 + ":" + rest, hour < 12 ? "am" : "pm"];
}

// Hour hand geometry: 9:00 points left, noon up and 17:00 down to the right.
export function point(minute, radius) {
  const angle = ((270 + minute / 2) * Math.PI) / 180;
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}
const at = (minute, radius) =>
  point(minute, radius)
    .map((v) => +v.toFixed(1))
    .join(" ");
export const arc = (from, to, radius) =>
  `M${at(from, radius)}A${radius} ${radius} 0 ${+(to - from > 360)} 1 ${at(to, radius)}`;
// One line per minute, drawn at the middle of that minute.
export const lines = (from, to, inner, outer, step = 1) =>
  Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => {
    const middle = from + i * step + 0.5;
    return `M${at(middle, inner)}L${at(middle, outer)}`;
  }).join("");
export function minuteAt(x, y) {
  const degrees = (Math.atan2(x, -y) * 180) / Math.PI;
  const minute = Math.floor(2 * ((degrees + 450) % 360) + 1e-9);
  return minute < DAY ? minute : minute < 600 ? DAY - 1 : 0;
}
