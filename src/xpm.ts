// A small pixel canvas that becomes the XPM2 text of an `xpmbitmap` element. The BUSY Bar takes at most 32 colors in
// one bitmap (one of them "none"), so the canvas merges near colors until the rest fit.

/** A color as 0xRRGGBB; -1 is transparent (an unlit LED, or what is under the bitmap). */
export type Rgb = number;

export const NONE: Rgb = -1;

export function rgb(r: number, g: number, b: number): Rgb {
  const c = (v: number) => (v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v));
  return (c(r) << 16) | (c(g) << 8) | c(b);
}

export function hex(s: string): Rgb {
  return parseInt(s.slice(1, 7), 16);
}

export function red(c: Rgb): number {
  return (c >> 16) & 255;
}
export function green(c: Rgb): number {
  return (c >> 8) & 255;
}
export function blue(c: Rgb): number {
  return c & 255;
}

/** a + (b - a) * t, per channel; t is clamped to 0..1. */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return rgb(red(a) + (red(b) - red(a)) * k, green(a) + (green(b) - green(a)) * k, blue(a) + (blue(b) - blue(a)) * k);
}

export function scale(c: Rgb, k: number): Rgb {
  return rgb(red(c) * k, green(c) * k, blue(c) * k);
}

/** "#RRGGBB" + alpha "FF", as the display's elements take colors. */
export function css(c: Rgb): string {
  return "#" + (0x1000000 + c).toString(16).slice(1).toUpperCase() + "FF";
}

export class Canvas {
  readonly width: number;
  readonly height: number;
  readonly px: Rgb[];

  constructor(width: number, height: number, fill: Rgb = NONE) {
    this.width = width;
    this.height = height;
    this.px = new Array<Rgb>(width * height);
    for (let i = 0; i < width * height; i++) this.px[i] = fill;
  }

  get(x: number, y: number): Rgb {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return NONE;
    return this.px[y * this.width + x];
  }

  set(x: number, y: number, c: Rgb): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.px[y * this.width + x] = c;
  }

  /** A filled disc of radius r around (cx, cy), pixel centers at +0.5; `paint` picks each pixel's color or skips it. */
  disc(cx: number, cy: number, r: number, paint: (dx: number, dy: number, x: number, y: number) => Rgb): void {
    const x0 = Math.floor(cx - r);
    const x1 = Math.ceil(cx + r);
    const y0 = Math.floor(cy - r);
    const y1 = Math.ceil(cy + r);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy > r * r) continue;
        const c = paint(dx, dy, x, y);
        if (c !== NONE) this.set(x, y, c);
      }
    }
  }

  /** The XPM2 text, with at most `maxColors` colors besides "none". */
  toXpm(maxColors = 31): string {
    const px = this.px;
    // Merge colors on a coarser grid until they fit; each merged color is the average of what it stands for.
    let shift = 2;
    let keys: number[] = [];
    let index: Record<number, number> = {};
    let sums: number[][] = [];
    for (;;) {
      keys = [];
      index = {};
      sums = [];
      const mask = 255 >> shift;
      for (let i = 0; i < px.length; i++) {
        const c = px[i];
        if (c === NONE) continue;
        const key = (((c >> 16) >> shift) & mask) * 65536 + (((c >> 8) >> shift) & mask) * 256 + ((c >> shift) & mask);
        let k = index[key];
        if (k === undefined) {
          k = keys.length;
          index[key] = k;
          keys.push(key);
          sums.push([0, 0, 0, 0]);
        }
        const s = sums[k];
        s[0] += (c >> 16) & 255;
        s[1] += (c >> 8) & 255;
        s[2] += c & 255;
        s[3] += 1;
      }
      if (keys.length <= maxColors || shift >= 7) break;
      shift++;
    }

    const SYMBOLS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    const mask = 255 >> shift;
    const lines = ["! XPM2", `${this.width} ${this.height} ${keys.length + 1} 1`, ". c none"];
    for (let k = 0; k < keys.length; k++) {
      const s = sums[k];
      lines.push(`${SYMBOLS[k]} c #${(0x1000000 + rgb(s[0] / s[3], s[1] / s[3], s[2] / s[3])).toString(16).slice(1)}`);
    }
    for (let y = 0; y < this.height; y++) {
      let row = "";
      for (let x = 0; x < this.width; x++) {
        const c = px[y * this.width + x];
        if (c === NONE) {
          row += ".";
          continue;
        }
        const key = (((c >> 16) >> shift) & mask) * 65536 + (((c >> 8) >> shift) & mask) * 256 + ((c >> shift) & mask);
        row += SYMBOLS[index[key]];
      }
      lines.push(row);
    }
    return lines.join("\n");
  }
}
