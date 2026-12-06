// Sunclock: a clock for the BUSY Bar beside a little window on the sky. The sky follows the real sun and moon of the
// BUSY Bar's place: night with stars, dawn, sunrise, the day, sunset. It is computed again every half hour (or as
// often as the settings say); the clock changes every minute.
//
// Controls
//   Wheel          travel through the day, half an hour a click; back to now by itself after a few seconds
//   Wheel press    back to now; when already there, today's sunrise and sunset
//   Start          today's sunrise and sunset, for a few seconds
//   Start (hold)   the whole day in 20 seconds: night, dawn, sun, sunset, moon; any key stops it
//   Back           quit
import type { DisplayDrawParams } from "@busy-app/busy-lib";
import { device } from "@shared/device";
import { loadValues } from "@shared/settings";
import manifest from "./appmeta/manifest.json";
import { moonPhase, moonPosition, sunDay, sunPosition } from "./astro";
import { BACK_W, chartXpm } from "./back";
import { placeOfOffset, placeOfZone, type Place } from "./places";
import { clockColor, sceneXpm, SCENE_W, seasonOf } from "./scene";
import { css } from "./xpm";
import { bitmap, dateText, duration, hhmm, hhmmFull, text, wall, type El, type Wall } from "./view";

const APP = manifest.id;
const MIN = 60000;
/** How far the wheel goes per click, and at most. */
const TRAVEL_STEP = 30;
const TRAVEL_MAX = 24 * 60;
/** Back to now this long after the last turn of the wheel. */
const TRAVEL_IDLE_MS = 8000;
/** How long sunrise and sunset stay on the front display. */
const INFO_MS = 5000;
/** Ask the BUSY Bar for its time zone again at most this often (summer time). */
const ZONE_EVERY_MS = 30 * MIN;

const TRAVEL_COLOR = "#50E0FFFF";
const WHITE = "#FFFFFFFF";
const DIM = "#909090FF";

function report(err: unknown): void {
  console.error(`${APP}: ${err instanceof Error ? err.message : String(err)}`);
}

// ---------------------------------------------------------------- settings, zone and place

let hour24 = true;
/** Minutes between two skies: 30, 10 or 1. */
let stepMin = 30;
/** The place from the settings, when it is fixed there. */
let fixedPlace: Place | null = null;
/** The BUSY Bar's time zone: minutes east of UTC, and its name. */
let offsetMin = -new Date().getTimezoneOffset();
let zoneName = "";
let zoneAt = 0;
let ready = false;

function place(): Place {
  if (fixedPlace) return fixedPlace;
  return (zoneName ? placeOfZone(zoneName) : null) ?? placeOfOffset(offsetMin);
}

// The BUSY Bar's engine leaves accented letters as they are in toUpperCase(): both cases are listed.
const ACCENTED = "àáâãäåçèéêëìíîïñòóôõöøùúûüýÿÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝ";
const PLAIN = "AAAAAACEEEEIIIINOOOOOOUUUUYYAAAAAACEEEEIIIINOOOOOOUUUUY";

/** Letters, digits and a little punctuation, in capitals and without accents: the fonts have no other letters. */
function ascii(s: string): string {
  let out = "";
  for (let i = 0; i < s.length && out.length < 18; i++) {
    let ch = s[i];
    const k = ACCENTED.indexOf(ch);
    if (k >= 0) ch = PLAIN[k];
    else if (ch === "œ" || ch === "Œ") ch = "OE";
    else if (ch === "æ" || ch === "Æ") ch = "AE";
    else if (ch === "ß") ch = "SS";
    ch = ch.toUpperCase();
    if (ch.length > 1 || (ch >= "A" && ch <= "Z") || (ch >= "0" && ch <= "9") || " .,-'".indexOf(ch) >= 0) out += ch;
  }
  return out.trim();
}

function applySettings(values: Record<string, unknown>): void {
  hour24 = values.hour24 !== false;
  const step = Number(values.sky_step);
  stepMin = step === 1 || step === 10 || step === 30 ? step : 30;
  const geo = values.location as { mode?: unknown; name?: unknown; lat?: unknown; lon?: unknown } | undefined;
  fixedPlace = null;
  if (geo && geo.mode === "fixed" && typeof geo.lat === "number" && typeof geo.lon === "number" && isFinite(geo.lat) && isFinite(geo.lon)) {
    const name = typeof geo.name === "string" ? ascii(geo.name) : "";
    fixedPlace = { lat: geo.lat, lon: geo.lon, name: name || "MY PLACE", guess: false };
  }
}

/** "+05:30" or "-04:00" to minutes; null for anything else. */
function parseOffset(s: unknown): number | null {
  if (typeof s !== "string") return null;
  const m = /^([+-])(\d\d):?(\d\d)$/.exec(s.trim());
  if (!m) return s.trim() === "Z" ? 0 : null;
  const v = Number(m[2]) * 60 + Number(m[3]);
  return m[1] === "-" ? -v : v;
}

async function loadZone(): Promise<void> {
  zoneAt = Date.now();
  try {
    const tz = await device.TimeTimezoneGet();
    const off = parseOffset(tz.offset);
    if (off !== null) offsetMin = off;
    if (typeof tz.name === "string") zoneName = tz.name;
  } catch (err) {
    report(err);
  }
}

// ---------------------------------------------------------------- what is shown

/** Minutes the wheel has moved the sky and the clock away from now. */
let travelMin = 0;
let info = false;

/** The moment the sky shows: the start of the current step, plus the travel. */
function skyTime(now: number): number {
  const local = now + offsetMin * MIN;
  const step = (travelMin !== 0 ? TRAVEL_STEP : stepMin) * MIN;
  return Math.floor(local / step) * step - offsetMin * MIN + travelMin * MIN;
}

/** The moment the clock shows. */
function clockTime(now: number): number {
  return travelMin !== 0 ? skyTime(now) : now;
}

interface Sky {
  key: string;
  scene: string;
  chart: string;
  sunAlt: number;
  rise: string;
  set: string;
  length: string;
  moon: string;
}

let sky: Sky | null = null;

function localMidnight(w: Wall): number {
  return Date.UTC(w.year, w.month, w.day) - offsetMin * MIN;
}

function computeSky(at: number): Sky {
  const p = place();
  const key = `${at}|${p.lat}|${p.lon}|${offsetMin}|${hour24}`;
  if (sky && sky.key === key) return sky;
  // During the day in forty seconds the back chart stays as it was: it is the slow part, and the front is the show.
  const keepChart = lapseTimer !== null && sky ? sky.chart : null;
  // Let the old bitmaps go before the new ones are made: the heap is small.
  sky = null;

  const w = wall(at, offsetMin);
  const sun = sunPosition(at, p.lat, p.lon);
  const moon = moonPosition(at, p.lat, p.lon);
  const phase = moonPhase(at);
  const scene = sceneXpm({ sun, moon, moonPhase: phase.phase, lat: p.lat, season: seasonOf(w.month, p.lat) });

  const midnight = localMidnight(w);
  const day = sunDay(midnight + 12 * 3600000, p.lat, p.lon);
  const at24 = (ms: number | null) => (ms === null ? "--:--" : hhmmFull(wall(ms, offsetMin), hour24));
  let length = "";
  if (day.rise !== null && day.set !== null) length = duration(day.set - day.rise);
  else length = day.polar === "day" ? "24H00" : "0H00";

  sky = {
    key,
    scene,
    chart: keepChart ?? chartXpm(midnight, at, p.lat, p.lon),
    sunAlt: sun.altitude,
    rise: at24(day.rise),
    set: at24(day.set),
    length,
    moon: `${Math.round(phase.fraction * 100)}%`,
  };
  return sky;
}

// Sunrise and sunset marks for the front display: a triangle over the horizon.
const RISE_ICON = ["! XPM2", "5 5 3 1", ". c none", "a c #FFC040", "b c #806040", "..a..", ".aaa.", "aaaaa", ".....", "bbbbb"].join("\n");
const SET_ICON = ["! XPM2", "5 5 3 1", ". c none", "a c #FF6A3A", "b c #806040", "aaaaa", ".aaa.", "..a..", ".....", "bbbbb"].join("\n");

function frame(now: number): El[] {
  const els: El[] = [];
  const shown = clockTime(now);
  const w = wall(shown, offsetMin);
  const s = ready ? computeSky(skyTime(now)) : null;
  const travelling = travelMin !== 0;
  const color = travelling ? TRAVEL_COLOR : s ? css(clockColor(s.sunAlt)) : WHITE;
  const right = SCENE_W + 1 + (72 - SCENE_W - 1) / 2;

  if (s) els.push(bitmap("sky", s.scene, 0, 0));
  if (info && s) {
    // Two lines, each an icon and a time; the 12-hour clock leaves its AM and PM out here.
    const rise = s.rise.replace(/ [AP]M$/, "");
    const set = s.set.replace(/ [AP]M$/, "");
    els.push(bitmap("rise_i", RISE_ICON, SCENE_W + 6, 1));
    els.push(text("rise_t", rise, "small", SCENE_W + 13, 0, "#FFD070FF"));
    els.push(bitmap("set_i", SET_ICON, SCENE_W + 6, 9));
    els.push(text("set_t", set, "small", SCENE_W + 13, 8, "#FF9060FF"));
  } else if (dateOn && !travelling) {
    els.push(text("clock", `${w.day} ${MONTHS[w.month]}`, "bold", Math.round(right), 8, color, "center"));
  } else {
    els.push(text("clock", hhmm(w, hour24), "extra_large", Math.round(right), 8, color, "center"));
  }

  // The back display.
  const W = BACK_W;
  els.push(text("b_date", dateText(w), "bold", 3, 1, WHITE, "top_left", "back"));
  els.push(text("b_time", hhmmFull(w, hour24), "bold", W - 3, 1, travelling ? TRAVEL_COLOR : WHITE, "top_right", "back"));
  if (s) {
    const p = place();
    const col2 = 78;
    els.push(bitmap("b_chart", s.chart, 0, 14, "back"));
    els.push(bitmap("b_rise_i", RISE_ICON, 3, 50, "back"));
    els.push(text("b_rise", s.rise, "bold", 11, 47, WHITE, "top_left", "back"));
    els.push(bitmap("b_set_i", SET_ICON, col2, 50, "back"));
    els.push(text("b_set", s.set, "bold", col2 + 8, 47, WHITE, "top_left", "back"));
    els.push(text("b_day", `DAY ${s.length}`, "small", 3, 60, DIM, "top_left", "back"));
    els.push(text("b_moon", `MOON ${s.moon}`, "small", col2, 60, DIM, "top_left", "back"));
    els.push(text("b_place", p.guess ? `${p.name} (AUTO)` : p.name, "small", 3, 70, DIM, "top_left", "back"));
  }
  return els;
}

// ---------------------------------------------------------------- drawing

let inFlight = false;
let dirty = false;

/** What the device shows now: a signature of each element by id, as last sent. */
let sent: Record<string, string> = {};

/** FNV-1a of a string: the big bitmaps are remembered by it, not kept twice in the small heap. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h;
}

function signature(el: El): string {
  if (el.type === "xpmbitmap") return `${el.display}|${el.x}|${el.y}|${el.data.length}|${hash(el.data)}`;
  return JSON.stringify(el);
}

/** Sends the changed elements; at most one request at a time, later changes coalesce. */
async function flush(): Promise<void> {
  inFlight = true;
  try {
    while (dirty) {
      dirty = false;
      const els = frame(Date.now());
      const seen: Record<string, boolean> = {};
      const changed: El[] = [];
      for (const el of els) {
        seen[el.id] = true;
        const sig = signature(el);
        if (sent[el.id] !== sig) {
          changed.push(el);
          sent[el.id] = sig;
        }
      }
      const gone = Object.keys(sent).filter((id) => !seen[id]);
      for (const id of gone) delete sent[id];
      // Draw first, then clear: what goes away never leaves a gap while the new part is on its way.
      if (changed.length > 0) {
        const params: DisplayDrawParams = { application_name: APP, priority: 50, elements: changed };
        await device.DisplayDraw(params);
      }
      if (gone.length > 0) await device.DisplayClear({ application_name: APP, element_ids: gone });
    }
  } catch (err) {
    // Unsure what reached the screen: resend everything next time.
    sent = {};
    throw err;
  } finally {
    inFlight = false;
  }
}

function draw(): void {
  dirty = true;
  if (!inFlight) void flush().catch(report);
}

// ---------------------------------------------------------------- timers

let minuteTimer: ReturnType<typeof setTimeout> | null = null;
let travelTimer: ReturnType<typeof setTimeout> | null = null;
let infoTimer: ReturnType<typeof setTimeout> | null = null;
let quitting = false;

/** Wakes up just after the next minute of the BUSY Bar's clock. */
function scheduleMinute(): void {
  if (quitting) return;
  const local = Date.now() + offsetMin * MIN;
  const wait = Math.min(61000, Math.max(1000, MIN - (local % MIN) + 150));
  minuteTimer = setTimeout(onMinute, wait);
}

function onMinute(): void {
  minuteTimer = null;
  if (Date.now() - zoneAt >= ZONE_EVERY_MS || Date.now() < zoneAt) {
    void loadZone()
      .catch(report)
      .then(() => {
        draw();
        scheduleMinute();
      });
    return;
  }
  draw();
  scheduleMinute();
}

function stopTravel(): void {
  travelMin = 0;
  if (travelTimer !== null) clearTimeout(travelTimer);
  travelTimer = null;
}

// ---------------------------------------------------------------- the date, now and then

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** The clock shows the time for 12 s, then the date for 3 s. */
const TIME_SHOW_MS = 12000;
const DATE_SHOW_MS = 3000;
let dateOn = false;
let showDate = true;
let dateTimer: ReturnType<typeof setTimeout> | null = null;

function cycleDate(): void {
  dateTimer = null;
  if (quitting || !showDate) return;
  dateOn = !dateOn;
  if (travelMin === 0 && !info) draw();
  dateTimer = setTimeout(cycleDate, dateOn ? DATE_SHOW_MS : TIME_SHOW_MS);
}

// ---------------------------------------------------------------- the day in forty seconds

/**
 * Hold Start: the sky runs through the whole day, midnight to midnight, an hour a frame.
 * Drawing one sky takes about a second and a half, so the next hour is only asked for once
 * the last one is on the display: the day goes by in about forty seconds.
 */
const LAPSE_STEP_MS = 150;
const LAPSE_STEP_MIN = 60;
let lapseTimer: ReturnType<typeof setTimeout> | null = null;
let lapseEnd = 0;

function startLapse(): void {
  stopTravel();
  hideInfo();
  const local = Date.now() + offsetMin * MIN;
  const sinceMidnight = Math.floor((local % (24 * 60 * MIN)) / MIN);
  travelMin = -sinceMidnight;
  lapseEnd = travelMin + 24 * 60;
  const step = () => {
    lapseTimer = null;
    if (quitting) return;
    travelMin += LAPSE_STEP_MIN;
    if (travelMin >= lapseEnd || travelMin > TRAVEL_MAX) {
      travelMin = 0;
      draw();
      return;
    }
    draw();
    lapseTimer = setTimeout(step, LAPSE_STEP_MS);
  };
  draw();
  lapseTimer = setTimeout(step, LAPSE_STEP_MS);
}

function stopLapse(): void {
  if (lapseTimer === null) return;
  clearTimeout(lapseTimer);
  lapseTimer = null;
  travelMin = 0;
}

function showInfo(): void {
  info = true;
  if (infoTimer !== null) clearTimeout(infoTimer);
  infoTimer = setTimeout(() => {
    infoTimer = null;
    info = false;
    draw();
  }, INFO_MS);
}

function hideInfo(): void {
  info = false;
  if (infoTimer !== null) clearTimeout(infoTimer);
  infoTimer = null;
}

// ---------------------------------------------------------------- entry point

function main(): void {
  draw();

  void Promise.all([loadValues(), loadZone()])
    .then(([values]) => {
      if (values) applySettings(values);
      showDate = !values || values.show_date !== false;
      if (showDate && dateTimer === null) dateTimer = setTimeout(cycleDate, TIME_SHOW_MS);
      ready = true;
      const p = place();
      console.log(
        `${APP}: zone "${zoneName}" ${offsetMin} min, place ${p.name} ${p.lat},${p.lon}${p.guess ? " (guessed)" : ""}, ` +
          `sky every ${stepMin} min, now ${new Date().toISOString()}, js offset ${-new Date().getTimezoneOffset()} min`,
      );
      draw();
    })
    .catch((err) => {
      report(err);
      ready = true;
      draw();
    });
  scheduleMinute();

  const unbind = listen("input", (event) => {
    if (quitting) return;

    if (event.key === "back") {
      if (event.action !== "short") return;
      quitting = true;
      if (minuteTimer !== null) clearTimeout(minuteTimer);
      minuteTimer = null;
      if (dateTimer !== null) clearTimeout(dateTimer);
      dateTimer = null;
      stopLapse();
      stopTravel();
      hideInfo();
      // Not detached from inside the handler itself: it is the last handle, and the app stops on the spot.
      setTimeout(unbind, 0);
      return;
    }

    if (event.key === "start" && event.action === "long") {
      if (lapseTimer !== null) stopLapse();
      else startLapse();
      draw();
      return;
    }
    if (lapseTimer !== null && (event.key === "encoder" || event.action === "short")) {
      // Any key stops the day-in-20-seconds.
      stopLapse();
      draw();
      return;
    }

    if (event.key === "encoder") {
      hideInfo();
      travelMin = Math.max(-TRAVEL_MAX, Math.min(TRAVEL_MAX, travelMin + event.delta * TRAVEL_STEP));
      if (travelTimer !== null) clearTimeout(travelTimer);
      travelTimer = travelMin === 0 ? null : setTimeout(() => {
        travelTimer = null;
        travelMin = 0;
        draw();
      }, TRAVEL_IDLE_MS);
    } else if (event.action !== "short") {
      return;
    } else if (event.key === "ok") {
      if (travelMin !== 0) stopTravel();
      else if (info) hideInfo();
      else showInfo();
    } else if (event.key === "start") {
      stopTravel();
      if (info) hideInfo();
      else showInfo();
    } else return;

    draw();
  });
}

main();

