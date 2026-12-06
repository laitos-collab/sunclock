// Where the sun and the moon are, from the date and a place: low-precision formulas from the astronomical almanac
// (Astronomy Answers' approximations), good to well under a minute for sunrise and sunset, more than enough for a sky
// drawn on 72x16 LEDs. Everything is in UTC milliseconds and degrees; no network, no tables.

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
/** Julian day of the Unix epoch, and of J2000.0. */
const J1970 = 2440588;
const J2000 = 2451545;
/** Obliquity of the ecliptic. */
const E = RAD * 23.4397;

function toDays(ms: number): number {
  return ms / DAY_MS - 0.5 + J1970 - J2000;
}

function fromJulian(j: number): number {
  return (j + 0.5 - J1970) * DAY_MS;
}

function rightAscension(l: number, b: number): number {
  return Math.atan2(Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E), Math.cos(l));
}

function declination(l: number, b: number): number {
  return Math.asin(Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l));
}

function siderealTime(d: number, lw: number): number {
  return RAD * (280.16 + 360.9856235 * d) - lw;
}

function solarMeanAnomaly(d: number): number {
  return RAD * (357.5291 + 0.98560028 * d);
}

function eclipticLongitude(m: number): number {
  const center = RAD * (1.9148 * Math.sin(m) + 0.02 * Math.sin(2 * m) + 0.0003 * Math.sin(3 * m));
  const perihelion = RAD * 102.9372;
  return m + center + perihelion + Math.PI;
}

interface Equatorial {
  ra: number;
  dec: number;
}

function sunCoords(d: number): Equatorial {
  const l = eclipticLongitude(solarMeanAnomaly(d));
  return { ra: rightAscension(l, 0), dec: declination(l, 0) };
}

interface MoonCoords extends Equatorial {
  /** Distance to the moon, km. */
  dist: number;
}

function moonCoords(d: number): MoonCoords {
  const l0 = RAD * (218.316 + 13.176396 * d);
  const m = RAD * (134.963 + 13.064993 * d);
  const f = RAD * (93.272 + 13.22935 * d);
  const l = l0 + RAD * 6.289 * Math.sin(m);
  const b = RAD * 5.128 * Math.sin(f);
  return { ra: rightAscension(l, b), dec: declination(l, b), dist: 385001 - 20905 * Math.cos(m) };
}

/** A body in the sky: altitude above the horizon and azimuth from north, clockwise (90 east, 180 south), degrees. */
export interface Position {
  altitude: number;
  azimuth: number;
}

function horizontal(c: Equatorial, d: number, lat: number, lon: number): Position {
  const phi = RAD * lat;
  const h = siderealTime(d, RAD * -lon) - c.ra;
  const altitude = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(h));
  // From south, westward; turned into from north, eastward.
  const fromSouth = Math.atan2(Math.sin(h), Math.cos(h) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi));
  let azimuth = fromSouth / RAD + 180;
  if (azimuth >= 360) azimuth -= 360;
  return { altitude: altitude / RAD, azimuth };
}

export function sunPosition(ms: number, lat: number, lon: number): Position {
  const d = toDays(ms);
  return horizontal(sunCoords(d), d, lat, lon);
}

export function moonPosition(ms: number, lat: number, lon: number): Position {
  const d = toDays(ms);
  const p = horizontal(moonCoords(d), d, lat, lon);
  // Refraction lifts a body near the horizon by about half a degree.
  const h = Math.max(0, p.altitude) * RAD;
  p.altitude += 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179)) / RAD;
  return p;
}

/** The moon's phase: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter; and its lit fraction, 0..1. */
export function moonPhase(ms: number): { phase: number; fraction: number } {
  const d = toDays(ms);
  const s = sunCoords(d);
  const m = moonCoords(d);
  const sunDist = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sunDist * Math.sin(phi), m.dist - sunDist * Math.cos(phi));
  const angle = Math.atan2(
    Math.cos(s.dec) * Math.sin(s.ra - m.ra),
    Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra),
  );
  return { phase: 0.5 + (0.5 * inc * (angle < 0 ? -1 : 1)) / Math.PI, fraction: (1 + Math.cos(inc)) / 2 };
}

/** Sunrise, solar noon and sunset of a day, UTC ms. `rise` and `set` are null where the sun never crosses the horizon. */
export interface SunDay {
  rise: number | null;
  noon: number;
  set: number | null;
  /** When the sun neither rises nor sets: up all day (polar day) or down all day (polar night). */
  polar: "day" | "night" | null;
}

/**
 * The sun's times for the solar day nearest `ms` (give the local noon of a date to get that date's times).
 * Rise and set are when the sun's upper edge meets the horizon, with refraction: -0.833 degrees.
 */
export function sunDay(ms: number, lat: number, lon: number): SunDay {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const d = toDays(ms);
  const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
  const ds = 0.0009 + lw / (2 * Math.PI) + n;
  const m = solarMeanAnomaly(ds);
  const l = eclipticLongitude(m);
  const dec = declination(l, 0);
  const transit = (j: number) => J2000 + j + 0.0053 * Math.sin(m) - 0.0069 * Math.sin(2 * l);
  const noon = transit(ds);

  const cosW = (Math.sin(RAD * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (cosW < -1) return { rise: null, noon: fromJulian(noon), set: null, polar: "day" };
  if (cosW > 1) return { rise: null, noon: fromJulian(noon), set: null, polar: "night" };
  const w = Math.acos(cosW);
  const set = transit(0.0009 + (w + lw) / (2 * Math.PI) + n);
  const rise = noon - (set - noon);
  return { rise: fromJulian(rise), noon: fromJulian(noon), set: fromJulian(set), polar: null };
}
