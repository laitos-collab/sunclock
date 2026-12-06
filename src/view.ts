// Display elements, and what the screens are drawn from.
import type { DisplayDrawParams } from "@busy-app/busy-lib";

/** One DisplayDraw element. */
export type El = DisplayDrawParams["elements"][number];

export type Font = "tiny" | "small" | "normal" | "bold" | "large" | "extra_large";
export type Screen = "front" | "back";

/** Text placed by x, y and align; no layout, so no font metrics are needed. */
export function text(
  id: string,
  value: string,
  font: Font,
  x: number,
  y: number,
  color: string,
  align: El["align"] = "top_left",
  display: Screen = "front",
): El {
  return { id, type: "text", text: value, font, color, x, y, align, display };
}

/** An XPM2 bitmap, its top left corner at x, y. */
export function bitmap(id: string, data: string, x: number, y: number, display: Screen = "front", z = 0): El {
  return { id, type: "xpmbitmap", data, x, y, align: "top_left", display, z_index: z };
}

const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Wall-clock fields of a moment, in a zone `offsetMin` minutes east of UTC. */
export interface Wall {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
}

export function wall(ms: number, offsetMin: number): Wall {
  const d = new Date(ms + offsetMin * 60000);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

const two = (n: number) => (n < 10 ? "0" : "") + n;

/** "07:05" or, on a 12-hour clock, "7:05". */
export function hhmm(w: Wall, hour24: boolean): string {
  if (hour24) return `${two(w.hour)}:${two(w.minute)}`;
  const h = w.hour % 12 === 0 ? 12 : w.hour % 12;
  return `${h}:${two(w.minute)}`;
}

/** hhmm with " AM" / " PM" on a 12-hour clock. */
export function hhmmFull(w: Wall, hour24: boolean): string {
  return hour24 ? hhmm(w, true) : `${hhmm(w, false)} ${w.hour < 12 ? "AM" : "PM"}`;
}

/** "SUN 15 NOV". */
export function dateText(w: Wall): string {
  return `${DAYS[w.weekday]} ${w.day} ${MONTHS[w.month]}`;
}

/** "9H25" for a length of time. */
export function duration(ms: number): string {
  const min = Math.round(ms / 60000);
  return `${Math.floor(min / 60)}H${two(min % 60)}`;
}
