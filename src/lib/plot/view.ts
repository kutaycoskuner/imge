// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-05
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// view.ts -- the function plotting page's view of the plane, pure: which point of the math plane is at
// the canvas centre and how many pixels one unit is; turning plane points into canvas pixels
// (y up in the plane, down on the canvas) and back; zooming around a point; and "nice" grid
// steps (1, 2 or 5 times a power of ten) so grid lines are about 80 px apart at any zoom.
// A view may have its own scale for y (`ppuY`, the data plot: a column of thousands against
// one of years); without it both axes use `ppu`.
// Details: docs/function-plotting.md
// -----------------------------------------------------------------------------------------

/** The plane point at the canvas centre and the pixels per unit. */
export interface View {
	cx: number;
	cy: number;
	ppu: number;
	ppuY?: number; // pixels per unit along y, when not the same as along x
}

/** Pixels per unit along y. */
export const ppuYOf = (v: View): number => v.ppuY ?? v.ppu;

/** A canvas size in CSS pixels. */
export interface Size {
	w: number;
	h: number;
}

/** The view a page starts with: the origin in the middle, 60 px per unit. */
export const DEFAULT_VIEW: View = { cx: 0, cy: 0, ppu: 60 };

/** How far one can zoom (pixels per unit). */
export const PPU_MIN = 0.5;
export const PPU_MAX = 20000;

/** A plane point as canvas pixels. */
export const toScreen = (v: View, s: Size, x: number, y: number): [number, number] => [s.w / 2 + (x - v.cx) * v.ppu, s.h / 2 - (y - v.cy) * ppuYOf(v)];

/** Canvas pixels as a plane point. */
export const toPlane = (v: View, s: Size, px: number, py: number): [number, number] => [v.cx + (px - s.w / 2) / v.ppu, v.cy - (py - s.h / 2) / ppuYOf(v)];

/** The plane's visible rectangle. */
export function bounds(v: View, s: Size): { x0: number; x1: number; y0: number; y1: number } {
	const [x0, y1] = toPlane(v, s, 0, 0);
	const [x1, y0] = toPlane(v, s, s.w, s.h);
	return { x0, x1, y0, y1 };
}

/** The view zoomed by `factor` around a canvas pixel, which stays over the same plane point.
 *  A view with its own y scale zooms both axes alike; `limits` bound ppu (data spans any size). */
export function zoomAt(v: View, s: Size, px: number, py: number, factor: number, limits: [number, number] = [PPU_MIN, PPU_MAX]): View {
	const ppu = Math.min(limits[1], Math.max(limits[0], v.ppu * factor));
	const [x, y] = toPlane(v, s, px, py);
	if (v.ppuY === undefined) return { ppu, cx: x - (px - s.w / 2) / ppu, cy: y + (py - s.h / 2) / ppu };
	const ppuY = v.ppuY * (ppu / v.ppu);
	return { ppu, ppuY, cx: x - (px - s.w / 2) / ppu, cy: y + (py - s.h / 2) / ppuY };
}

/** The view moved by a drag of (dx, dy) canvas pixels (the plane follows the pointer). */
export const panBy = (v: View, dx: number, dy: number): View => ({ ...v, cx: v.cx - dx / v.ppu, cy: v.cy + dy / ppuYOf(v) });

/** A grid step (1, 2 or 5 × 10^k units) close to `targetPx` pixels at this zoom. */
export function niceStep(ppu: number, targetPx = 80): number {
	const raw = targetPx / ppu;
	const pow = Math.pow(10, Math.floor(Math.log10(raw)));
	for (const m of [1, 2, 5, 10]) if (m * pow >= raw * 0.75) return m * pow;
	return 10 * pow;
}

/** A grid value as a short label: no float noise (0.30000000000000004 → 0.3). */
export function label(value: number, step: number): string {
	const decimals = Math.max(0, -Math.floor(Math.log10(step)));
	const text = value.toFixed(decimals);
	return text === '-0' || /^-0\.0*$/.test(text) ? text.slice(1) : text;
}
