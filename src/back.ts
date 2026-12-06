// The back display, 160x80 in gray (its right 12 px are the firmware's status bar): the date and time, today's path
// of the sun from midnight to midnight with where it is now, sunrise and sunset, the day's length, the moon and the
// place the sky is computed for.
//
// The chart is written row by row from one number per column: a full pixel canvas of it (148x32) would take a fifth
// of the app's 128 KiB heap.
import { sunPosition } from "./astro";

export const BACK_W = 148;
export const CHART_H = 32;
/** The horizon's row in the chart. */
const HZ = 21;

const PALETTE = [
  ". c none",
  "l c #606060", // horizon
  "t c #808080", // hour ticks
  "d c #A8A8A8", // the sun's path by day
  "n c #404040", // and under the horizon
  "m c #FFFFFF", // the sun now
  "k c #000000", // its outline
];

/**
 * The sun's altitude through a local day, as a curve over the horizon, with a dot where it is at `nowMs`.
 * `dayStartMs` is local midnight (UTC ms); `nowMs` may fall outside the day, then no dot.
 */
export function chartXpm(dayStartMs: number, nowMs: number, lat: number, lon: number): string {
  const n = BACK_W;
  // Altitudes in tenths of a degree: whole numbers, which the engine keeps without boxing them.
  const alt: number[] = [];
  let top = 300;
  let low = 300;
  for (let x = 0; x < n; x++) {
    const a = Math.round(sunPosition(dayStartMs + (x / (n - 1)) * 86400000, lat, lon).altitude * 10);
    alt.push(a);
    if (a > top) top = a;
    if (-a > low) low = -a;
  }
  const yOf = (a10: number) =>
    a10 >= 0
      ? Math.round(HZ - (a10 / top) * (HZ - 3))
      : Math.min(CHART_H - 1, Math.round(HZ - (a10 / low) * (CHART_H - 2 - HZ)));
  const ys: number[] = [];
  for (let x = 0; x < n; x++) ys.push(yOf(alt[x]));

  let mx = -100;
  let my = -100;
  const t = (nowMs - dayStartMs) / 86400000;
  if (t >= 0 && t <= 1) {
    mx = t * (n - 1) + 0.5;
    my = yOf(sunPosition(nowMs, lat, lon).altitude * 10) + 0.5;
  }

  const lines = ["! XPM2", `${n} ${CHART_H} ${PALETTE.length} 1`];
  for (const p of PALETTE) lines.push(p);
  const row: string[] = [];
  for (let y = 0; y < CHART_H; y++) {
    for (let x = 0; x < n; x++) {
      let ch = ".";
      if (y === HZ) ch = "l";
      else if (y > HZ && y <= HZ + 3) {
        const h = (x / (n - 1)) * 24;
        const near = Math.abs(h - Math.round(h / 3) * 3) * ((n - 1) / 24) < 0.5;
        if (near && (y === HZ + 1 || Math.round(h) % 6 === 0)) ch = "t";
      }
      const prev = x > 0 ? ys[x - 1] : ys[x];
      const from = prev < ys[x] ? prev : ys[x];
      const to = prev < ys[x] ? ys[x] : prev;
      if (y >= from && y <= to) {
        if (alt[x] >= -8) ch = "d";
        else if (y !== HZ) ch = "n";
      }
      const dx = x + 0.5 - mx;
      const dy = y + 0.5 - my;
      const d2 = dx * dx + dy * dy;
      if (d2 <= 9) ch = "m";
      else if (d2 <= 17.6) ch = "k";
      row[x] = ch;
    }
    lines.push(row.join(""));
  }
  return lines.join("\n");
}
