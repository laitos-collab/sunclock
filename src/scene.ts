// The front display's window on the sky: 35x16 pixels of sky, sun, moon and stars over a lake, a cabin and two firs.
// The sun and the moon are where they really are from the BUSY Bar's place: east on the left and west on the right
// (looking south; looking north south of the equator), higher in the sky in summer than in winter.
import type { Position } from "./astro";
import { Canvas, hex, mix, NONE, rgb, scale, type Rgb } from "./xpm";

export const SCENE_W = 35;
export const SCENE_H = 16;

/** Where the land meets the sky, for the sun and the moon: they rise and set here, behind the far hills. */
const HORIZON = 12.6;

// The land, row by row: . sky, F far hills, w water, g ground, G its edge, t fir, r roof, h wall, o window, d door,
// c chimney.
const LAND = [
  "...................................",
  "...................................",
  "...................................",
  "...................................",
  "...................................",
  "...................................",
  "...................................",
  ".....................t.............",
  "....................ttt............",
  ".....................t.............",
  ".............rrrc...ttt............",
  "...FF.......rrrrrr.ttttt......F....",
  "..FFFF.......hohd...ttt.....FFFFF..",
  "FFFFFFFFFFFFghhhdggggtggFFFFFFFFFFF",
  "wwwwwwwwwwwGggggggggggggGwwwwwwwwww",
  "wwwwwwwwwwGggggggggggggggGwwwwwwwww",
];

const STARS: number[][] = [
  [2, 1], [7, 4], [12, 0], [15, 3], [19, 6], [22, 1], [26, 4], [30, 0], [33, 3], [17, 9], [29, 8], [24, 7], [5, 2],
];

/** Sky colors at the top and at the horizon, by the sun's altitude. */
const SKY: [number, string, string][] = [
  [-90, "#00000A", "#02051A"],
  [-15, "#00000C", "#03081F"],
  [-10, "#00041C", "#0A1238"],
  [-6, "#050C34", "#2A1A55"],
  [-3, "#0C1850", "#7A3060"],
  [-1, "#152660", "#C04A40"],
  [1, "#1E3A7C", "#F07830"],
  [4, "#2A5098", "#F8A050"],
  [8, "#2E62B0", "#F0C888"],
  [14, "#2A68C0", "#A8CCE8"],
  [25, "#2264C8", "#7CB6EC"],
  [90, "#1C5CD0", "#6CACF0"],
];

function keyframe(table: [number, string, string][], h: number, which: 1 | 2): Rgb {
  if (h <= table[0][0]) return hex(table[0][which]);
  for (let i = 1; i < table.length; i++) {
    if (h <= table[i][0]) {
      const a = table[i - 1];
      const b = table[i];
      return mix(hex(a[which]), hex(b[which]), (h - a[0]) / (b[0] - a[0]));
    }
  }
  return hex(table[table.length - 1][which]);
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Horizontal place of a body on the scene, from its azimuth; may fall outside, where it is not drawn. */
function xOf(azimuth: number, lat: number): number {
  const az = lat >= 0 ? azimuth : (azimuth + 180) % 360;
  return ((az - 45) / 270) * SCENE_W;
}

/** Vertical place from the altitude: a body climbs fast just above the horizon, so a low winter sun clears the land. */
function yOf(altitude: number): number {
  const s = Math.sin((altitude * Math.PI) / 180);
  return HORIZON - 11 * (s > 0 ? Math.sqrt(s) : s);
}

export type Season = "spring" | "summer" | "autumn" | "winter" | "tropic";

/** The season of a month (0..11) at a latitude; flipped south of the equator, none near it. */
export function seasonOf(month: number, lat: number): Season {
  if (Math.abs(lat) < 23.5) return "tropic";
  const m = lat >= 0 ? month : (month + 6) % 12;
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return m === 2 && Math.abs(lat) > 45 ? "winter" : "spring";
  if (m <= 8) return "summer";
  return "autumn";
}

/** Ground and fir colors by day; by night they go to their dark ones. */
const GROUND: Record<Season, [string, string, string, string]> = {
  // ground by day, edge by day, ground by night, edge by night
  spring: ["#4AA83C", "#2E8030", "#071808", "#041004"],
  summer: ["#2E8C30", "#1E6A24", "#041406", "#020C04"],
  autumn: ["#B07A26", "#8A5418", "#160E04", "#0E0802"],
  winter: ["#E4ECF8", "#B8C8E0", "#2A3452", "#1A2240"],
  tropic: ["#3A9A34", "#24782A", "#061606", "#030E04"],
};

export interface SkyInput {
  sun: Position;
  moon: Position;
  /** 0 new, 0.5 full. */
  moonPhase: number;
  lat: number;
  season: Season;
}

/** The sun's color by its altitude: deep orange at the horizon, pale gold high up. */
function sunColor(h: number): [Rgb, Rgb] {
  const t = smooth(-1, 14, h);
  return [mix(hex("#FF7020"), hex("#FFF4C0"), t), mix(hex("#E84010"), hex("#FFD040"), t)];
}

/** How dark it is for the land: 0 full night, 1 full day. Moonlight lifts the night a little. */
function daylight(h: number): number {
  return smooth(-9, 6, h);
}

export function sceneXpm(s: SkyInput): string {
  const W = SCENE_W;
  const H = SCENE_H;
  const c = new Canvas(W, H, NONE);
  const h = s.sun.altitude;
  const top = keyframe(SKY, h, 1);
  const bottom = keyframe(SKY, h, 2);
  const sunX = xOf(s.sun.azimuth, s.lat);
  const sunY = yOf(h);
  // A warm glow around where the sun is, near the horizon, at dawn and dusk.
  const glow = smooth(-10, -1, h) * (1 - smooth(4, 14, h));
  const glowColor = mix(hex("#FF4A30"), hex("#FFB050"), smooth(-4, 6, h));

  const sky = (x: number, y: number): Rgb => {
    const t = Math.pow(Math.min(1, y / (HORIZON - 1)), 1.5);
    let col = mix(top, bottom, t);
    if (glow > 0) {
      const dx = (x + 0.5 - sunX) / 9;
      const dy = (HORIZON - y - 0.5) / 4.5;
      const w = glow * Math.exp(-dx * dx - dy * dy);
      col = mix(col, glowColor, w * 0.85);
    }
    return col;
  };

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) c.set(x, y, sky(x, y));

  // Stars, on dark nights only.
  const starLight = 1 - smooth(-12, -5, h);
  if (starLight > 0) {
    for (const [x, y] of STARS) c.set(x, y, mix(c.get(x, y), hex("#C8D0FF"), 0.35 + 0.6 * starLight));
  }

  // The moon, with its phase: lit on the right while it waxes (north of the equator).
  const moonX = xOf(s.moon.azimuth, s.lat);
  const moonY = yOf(s.moon.altitude);
  const moonUp = s.moon.altitude > -2;
  if (moonUp) {
    // On the pixel grid, a round 5x5 disc; its unlit side shows faintly at night, so the shape reads as a moon.
    const mx = Math.floor(moonX) + 0.5;
    const my = Math.floor(moonY) + 0.5;
    const k = Math.cos(2 * Math.PI * s.moonPhase);
    const waxing = s.moonPhase < 0.5;
    const lit = mix(hex("#C8D4F0"), hex("#FFF8E0"), 1 - smooth(-6, 4, h));
    const shade = 1 - smooth(-6, -1, h);
    c.disc(mx, my, 2.5, (dx, dy, x, y) => {
      const r = 2.5;
      let u = dx / r;
      if (s.lat < 0) u = -u;
      const half = Math.sqrt(Math.max(0, 1 - (dy / r) * (dy / r)));
      const t = k * half - 0.1;
      const on = waxing ? u > t : u < -t;
      if (on) return lit;
      return shade > 0 ? mix(c.get(x, y), hex("#2A3048"), 0.55 * shade) : NONE;
    });
  }

  // The sun.
  const [core, rim] = sunColor(h);
  if (h > -3) {
    c.disc(sunX, sunY, 2.4, (dx, dy) => (dx * dx + dy * dy < 1.6 * 1.6 ? core : rim));
  }

  // The land: lit by the sun, a little by a high bright moon, dark at night.
  const moonGlow = moonUp && s.moon.altitude > 5 ? 0.12 * Math.abs(Math.cos(Math.PI * (s.moonPhase - 0.5))) : 0;
  const day = Math.min(1, daylight(h) + moonGlow);
  const g = GROUND[s.season];
  const ground = mix(hex(g[2]), hex(g[0]), day);
  const edge = mix(hex(g[3]), hex(g[1]), day);
  const winter = s.season === "winter";
  const fir = mix(hex("#020A04"), hex(winter ? "#1A5A30" : "#145A28"), day);
  const far = mix(mix(hex("#02040A"), hex("#1E4A50"), day), bottom, 0.35);
  const roof = mix(hex("#140604"), hex(winter ? "#D8E2F4" : "#9A2E1C"), day);
  const wall = mix(hex("#100A06"), hex("#8A5A30"), day);
  const door = mix(hex("#080402"), hex("#4A2A12"), day);
  const chimney = mix(hex("#080606"), hex("#5A4A48"), day);
  // The window glows from dusk to dawn.
  const window = h < 2 ? mix(hex("#FFC040"), hex("#FFE080"), 0.3) : mix(hex("#2A3A50"), hex("#FFC040"), 1 - smooth(2, 8, h));
  const reflect = 0.55 * (0.4 + 0.6 * day);

  for (let y = 0; y < H; y++) {
    const row = LAND[y];
    for (let x = 0; x < W; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      let col: Rgb;
      switch (ch) {
        case "F": col = far; break;
        case "g": col = ground; break;
        case "G": col = edge; break;
        case "t": col = fir; break;
        case "r": col = roof; break;
        case "h": col = wall; break;
        case "o": col = window; break;
        case "d": col = door; break;
        case "c": col = chimney; break;
        case "w": {
          // The lake mirrors the sky above the hills.
          const mirrored = Math.max(0, 26 - y);
          col = scale(sky(x, mirrored), reflect);
          if (winter) col = mix(col, hex("#B8C8E0"), 0.25 * day); // some ice
          break;
        }
        default: col = rgb(255, 0, 255);
      }
      c.set(x, y, col);
    }
  }

  // The sun's (or the bright moon's) road on the water, while it is low: a few glints under it.
  const sunRoad = h > -1 && h < 20;
  const moonRoad = !sunRoad && h < -4 && s.moon.altitude > 0 && s.moon.altitude < 25 && Math.abs(s.moonPhase - 0.5) < 0.3;
  const roadX = sunRoad ? sunX : moonRoad ? moonX : NaN;
  if (!isNaN(roadX) && roadX >= 0 && roadX < W) {
    const src = sunRoad ? core : hex("#E8ECFF");
    const strength = sunRoad ? 0.8 * (1 - smooth(8, 20, h)) + 0.2 : 0.5;
    const x0 = Math.floor(roadX);
    for (let y = 13; y < H; y++) {
      for (let x = x0 - 1; x <= x0 + 1; x++) {
        if (LAND[y] === undefined || LAND[y][x] !== "w") continue;
        if ((x + y) % 2 === 1) continue;
        c.set(x, y, mix(c.get(x, y), src, strength * (x === x0 ? 1 : 0.5)));
      }
    }
  }

  return c.toXpm();
}

/** The clock's color: cool blue at night, warm at dawn and dusk, white by day. */
export function clockColor(h: number): Rgb {
  if (h < -8) return hex("#8CA6FF");
  if (h < -2) return mix(hex("#8CA6FF"), hex("#FFB070"), smooth(-8, -2, h));
  if (h < 8) return mix(hex("#FFB070"), hex("#FFE6B0"), smooth(-2, 8, h));
  return mix(hex("#FFE6B0"), hex("#FFFFFF"), smooth(8, 16, h));
}
