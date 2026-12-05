// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-05
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// draw.ts -- the function plotting page's canvas drawing (routes/function_plotting/+page.svelte):
// the grid with axes and labels, function curves (sampled every half pixel; a curve breaks
// where it isn't defined or jumps across the screen, e.g. tan at pi/2), a point readout, the
// linear map scene (the moved grid, the unit square, î and ĵ with handles, a small "F" that
// shows whether the plane is flipped) and the projection scene (u onto v, after the figures
// of "Immersive Linear Algebra") and data series (Data mode: lines and / or points; the grid
// then has a step per axis, View.ppuY). Vector names are drawn as math letters (italic serif).
// Colours come from the page's theme (Theme, read from the CSS variables by the page).
// The math lives in view.ts and linear.ts; this file only draws.
// Details: docs/function-plotting.md
// -----------------------------------------------------------------------------------------

import { toScreen, toPlane, bounds, niceStep, label, ppuYOf, type View, type Size } from './view';
import { apply, det, type Mat2 } from './linear';
import { project, angle, length, scale, dot, mix, type Vec } from './vectors';
import { slopesDiffer, type SpecialPoint } from './calculus';

/** How the grid is drawn: faint squares (lines), or dots like the graph editor's dot grid. */
export type GridStyle = 'squares' | 'dots';
export const GRID_STYLES: GridStyle[] = ['squares', 'dots'];

/** The colours the drawing uses (from the page's CSS variables) and the grid style. */
export interface Theme {
	fg: string; // text, axes, grid (faded)
	bg: string; // behind labels
	grid: GridStyle;
}

// how strong the grid is: a hint of the plane, behind the curves (as the graph editor's dots)
const GRID_ALPHA = { minor: 0.035, major: 0.09, dot: 0.32 };

/** Curve colours, given in turn to the functions. */
export const CURVE_COLORS = ['#0090ff', '#e5484d', '#30a46c', '#f76b15', '#6e56cf', '#12a594'];
/** î, ĵ, the unit square, the F shape. */
export const LINEAR_COLORS = { i: '#30a46c', j: '#e5484d', square: '#f5d90a', flipped: '#e5484d', shape: '#f76b15' };

/** Clears the canvas and draws the grid, the axes and their labels (`xLabels` false: none
 *  along x, where the data plot writes its categories instead; 'whole': whole numbers only,
 *  for bars over whole-number X such as dice faces). */
export function drawGrid(ctx: CanvasRenderingContext2D, v: View, s: Size, t: Theme, faint = false, xLabels: boolean | 'whole' = true): void {
	// a step per axis: the same unless the view has its own y scale (the data plot)
	const ppy = ppuYOf(v);
	const step = niceStep(v.ppu);
	const stepY = niceStep(ppy);
	const { x0, x1, y0, y1 } = bounds(v, s);
	ctx.save();
	const fade = faint ? 0.6 : 1;
	if (t.grid === 'dots') {
		// a dot at every grid crossing, as the graph editor's dot grid: the minor step when
		// its dots are far enough apart, else the major one
		const minor = (step / 5) * v.ppu >= 16 && (stepY / 5) * ppy >= 16;
		const k = minor ? step / 5 : step;
		const ky = minor ? stepY / 5 : stepY;
		const r = Math.min(1.3, Math.max(0.8, (k * v.ppu) / 30));
		ctx.fillStyle = t.fg;
		ctx.globalAlpha = GRID_ALPHA.dot * fade;
		ctx.beginPath();
		for (let x = Math.ceil(x0 / k) * k; x <= x1; x += k) {
			const px = toScreen(v, s, x, 0)[0];
			for (let y = Math.ceil(y0 / ky) * ky; y <= y1; y += ky) {
				const py = toScreen(v, s, 0, y)[1];
				ctx.moveTo(px + r, py);
				ctx.arc(px, py, r, 0, Math.PI * 2);
			}
		}
		ctx.fill();
	} else {
		// faint squares: minor lines (5 per step), then major; the text colour, faded
		for (const [k, ky, alpha] of [
			[step / 5, stepY / 5, GRID_ALPHA.minor],
			[step, stepY, GRID_ALPHA.major]
		] as [number, number, number][]) {
			ctx.strokeStyle = t.fg;
			ctx.globalAlpha = alpha * fade;
			ctx.lineWidth = 1;
			ctx.beginPath();
			for (let x = Math.ceil(x0 / k) * k; x <= x1; x += k) {
				const [px] = toScreen(v, s, x, 0);
				ctx.moveTo(Math.round(px) + 0.5, 0);
				ctx.lineTo(Math.round(px) + 0.5, s.h);
			}
			for (let y = Math.ceil(y0 / ky) * ky; y <= y1; y += ky) {
				const [, py] = toScreen(v, s, 0, y);
				ctx.moveTo(0, Math.round(py) + 0.5);
				ctx.lineTo(s.w, Math.round(py) + 0.5);
			}
			ctx.stroke();
		}
	}
	// axes
	const [ox, oy] = toScreen(v, s, 0, 0);
	ctx.strokeStyle = t.fg;
	ctx.globalAlpha = faint ? 0.3 : 0.45;
	ctx.lineWidth = 1.2;
	ctx.beginPath();
	if (ox >= 0 && ox <= s.w) {
		ctx.moveTo(Math.round(ox) + 0.5, 0);
		ctx.lineTo(Math.round(ox) + 0.5, s.h);
	}
	if (oy >= 0 && oy <= s.h) {
		ctx.moveTo(0, Math.round(oy) + 0.5);
		ctx.lineTo(s.w, Math.round(oy) + 0.5);
	}
	ctx.stroke();
	// labels along the axes (kept on screen when an axis is off to the side)
	ctx.globalAlpha = faint ? 0.4 : 0.55;
	ctx.fillStyle = t.fg;
	ctx.font = '11px system-ui, sans-serif';
	const ly = Math.min(Math.max(oy + 4, 4), s.h - 16);
	// the y labels right-aligned left of the axis, never cut by the left edge (long data values)
	let widest = 24;
	for (let y = Math.ceil(y0 / stepY) * stepY; y <= y1; y += stepY) widest = Math.max(widest, ctx.measureText(label(y, stepY)).width);
	const lx = Math.min(Math.max(ox - 6, widest + 6), s.w - 6);
	ctx.textBaseline = 'top';
	ctx.textAlign = 'center';
	const stepX = xLabels === 'whole' ? Math.max(1, step) : step;
	if (xLabels) for (let x = Math.ceil(x0 / stepX) * stepX; x <= x1; x += stepX) {
		if (Math.abs(x) < stepX / 2) continue;
		ctx.fillText(label(x, stepX), toScreen(v, s, x, 0)[0], ly);
	}
	ctx.textAlign = 'right';
	ctx.textBaseline = 'middle';
	for (let y = Math.ceil(y0 / stepY) * stepY; y <= y1; y += stepY) {
		if (Math.abs(y) < stepY / 2) continue;
		ctx.fillText(label(y, stepY), lx, toScreen(v, s, 0, y)[1]);
	}
	ctx.restore();
}

/**
 * Draws y = f(x) across the canvas; breaks where f isn't a number, jumps across the screen,
 * or at the given break points (jumps found by calculus.ts: no vertical line drawn there).
 */
export function drawCurve(
	ctx: CanvasRenderingContext2D,
	v: View,
	s: Size,
	f: (x: number) => number,
	color: string,
	opts: { width?: number; dashed?: boolean; breaks?: number[] } = {}
): void {
	const breaks = [...(opts.breaks ?? [])].sort((a, b) => a - b);
	ctx.save();
	ctx.strokeStyle = color;
	ctx.lineWidth = opts.width ?? 2.2;
	ctx.lineJoin = 'round';
	if (opts.dashed) {
		ctx.setLineDash([7, 5]);
		ctx.globalAlpha = 0.85;
	}
	ctx.beginPath();
	let drawing = false;
	let prevY = 0;
	let prevX = -Infinity;
	let nextBreak = 0;
	const step = 0.5; // half a pixel: smooth at any zoom
	for (let px = 0; px <= s.w; px += step) {
		const [x] = toPlane(v, s, px, 0);
		const y = f(x);
		const py = toScreen(v, s, x, y)[1];
		// a break point between the last sample and this one: lift the pen
		while (nextBreak < breaks.length && breaks[nextBreak] <= x) {
			if (breaks[nextBreak] > prevX) drawing = false;
			nextBreak++;
		}
		prevX = x;
		if (!Number.isFinite(py) || Math.abs(py) > 1e6) {
			drawing = false;
			continue;
		}
		// a jump bigger than the screen between two half pixels: an asymptote, not a line
		if (drawing && Math.abs(py - prevY) > s.h * 1.5) drawing = false;
		if (drawing) ctx.lineTo(px, py);
		else ctx.moveTo(px, py);
		drawing = true;
		prevY = py;
	}
	ctx.stroke();
	ctx.restore();
}

/**
 * The marks of continuity / differentiability (calculus.ts), in the curve's colour:
 *   - jump: open dots at the one-sided limits, a filled dot at f(x) when defined
 *   - hole: an open dot at the limit (f isn't defined there)
 *   - asymptote: a dashed vertical line
 *   - end of the domain: a filled dot (defined there) or an open one (not)
 *   - corner / vertical tangent: a diamond on the curve (continuous, not differentiable)
 */
export function drawMarks(ctx: CanvasRenderingContext2D, v: View, s: Size, points: SpecialPoint[], color: string, t: Theme): void {
	const R = 4.5;
	const dot = (x: number, y: number, filled: boolean) => {
		if (!Number.isFinite(y) || Math.abs(y) > 1e6) return;
		const [px, py] = toScreen(v, s, x, y);
		ctx.beginPath();
		ctx.arc(px, py, R, 0, Math.PI * 2);
		ctx.fillStyle = filled ? color : t.bg;
		ctx.fill();
		ctx.strokeStyle = color;
		ctx.lineWidth = 2;
		ctx.stroke();
	};
	const same = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * (1 + Math.abs(a));
	ctx.save();
	for (const p of points) {
		if (p.kind === 'asymptote') {
			const [px] = toScreen(v, s, p.x, 0);
			ctx.save();
			ctx.strokeStyle = color;
			ctx.globalAlpha = 0.55;
			ctx.setLineDash([6, 5]);
			ctx.lineWidth = 1.3;
			ctx.beginPath();
			ctx.moveTo(px, 0);
			ctx.lineTo(px, s.h);
			ctx.stroke();
			ctx.restore();
		} else if (p.kind === 'jump') {
			const defined = Number.isFinite(p.value);
			if (!(defined && same(p.value, p.left))) dot(p.x, p.left, false);
			if (!(defined && same(p.value, p.right))) dot(p.x, p.right, false);
			if (defined) dot(p.x, p.value, true);
		} else if (p.kind === 'hole') {
			dot(p.x, p.left, false);
		} else if (p.kind === 'domain') {
			dot(p.x, Number.isFinite(p.value) ? p.value : Number.isFinite(p.left) ? p.left : p.right, Number.isFinite(p.value));
		} else {
			// corner or vertical tangent: a diamond on the curve
			if (!Number.isFinite(p.value)) continue;
			const [px, py] = toScreen(v, s, p.x, p.value);
			ctx.beginPath();
			ctx.moveTo(px, py - 6);
			ctx.lineTo(px + 6, py);
			ctx.lineTo(px, py + 6);
			ctx.lineTo(px - 6, py);
			ctx.closePath();
			ctx.fillStyle = t.bg;
			ctx.fill();
			ctx.strokeStyle = color;
			ctx.lineWidth = 2;
			ctx.stroke();
		}
	}
	ctx.restore();
}

/**
 * The slope at a point as a line: the tangent through (x, y) with that slope across the
 * screen, labelled; at a corner (left ≠ right) the two one-sided slopes as half-lines.
 */
export function drawSlope(ctx: CanvasRenderingContext2D, v: View, s: Size, x: number, y: number, left: number, right: number, color: string, t: Theme): void {
	const [px, py] = toScreen(v, s, x, y);
	if (!Number.isFinite(py)) return;
	const reach = (Math.hypot(s.w, s.h) / v.ppu) * 1.2;
	const half = (slope: number, dir: -1 | 1, dashed: boolean) => {
		if (!Number.isFinite(slope)) return;
		const d = reach / Math.hypot(1, slope); // the same length on screen whatever the slope
		const [ex, ey] = toScreen(v, s, x + dir * d, y + dir * d * slope);
		ctx.setLineDash(dashed ? [8, 5] : []);
		ctx.beginPath();
		ctx.moveTo(px, py);
		ctx.lineTo(ex, ey);
		ctx.stroke();
	};
	const differ = slopesDiffer(left, right);
	ctx.save();
	ctx.strokeStyle = color;
	ctx.lineWidth = 1.6;
	ctx.globalAlpha = 0.8;
	if (differ) {
		half(left, -1, true);
		half(right, 1, true);
	} else {
		const m = (left + right) / 2;
		half(m, -1, false);
		half(m, 1, false);
	}
	ctx.globalAlpha = 1;
	ctx.setLineDash([]);
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.arc(px, py, 4.5, 0, Math.PI * 2);
	ctx.fill();
	const fmt = (n: number) => (Math.abs(n) > 1e4 ? (n > 0 ? '∞' : '−∞') : Number(n.toFixed(3)).toString());
	const text = differ ? `slopes ${fmt(left)} | ${fmt(right)}` : `slope ${fmt((left + right) / 2)}`;
	ctx.font = '12px system-ui, sans-serif';
	ctx.textAlign = px > s.w - 160 ? 'right' : 'left';
	ctx.textBaseline = 'top';
	const tx = px + (ctx.textAlign === 'right' ? -10 : 10);
	ctx.lineWidth = 3;
	ctx.strokeStyle = t.bg;
	ctx.strokeText(text, tx, py + 8);
	ctx.fillText(text, tx, py + 8);
	ctx.restore();
}

/** A dot at a plane point with a text beside it (the hover readout). */
export function drawPoint(ctx: CanvasRenderingContext2D, v: View, s: Size, x: number, y: number, color: string, text: string, t: Theme): void {
	const [px, py] = toScreen(v, s, x, y);
	if (!Number.isFinite(py)) return;
	ctx.save();
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.arc(px, py, 4, 0, Math.PI * 2);
	ctx.fill();
	ctx.font = '12px system-ui, sans-serif';
	ctx.textBaseline = 'bottom';
	ctx.textAlign = px > s.w - 140 ? 'right' : 'left';
	const tx = px + (ctx.textAlign === 'right' ? -8 : 8);
	ctx.lineWidth = 3;
	ctx.strokeStyle = t.bg;
	ctx.strokeText(text, tx, py - 6);
	ctx.fillText(text, tx, py - 6);
	ctx.restore();
}

/** A vertical guide line at plane x (the hover position). */
export function drawGuide(ctx: CanvasRenderingContext2D, v: View, s: Size, x: number, t: Theme): void {
	const [px] = toScreen(v, s, x, 0);
	ctx.save();
	ctx.strokeStyle = t.fg;
	ctx.globalAlpha = 0.25;
	ctx.setLineDash([4, 4]);
	ctx.beginPath();
	ctx.moveTo(px, 0);
	ctx.lineTo(px, s.h);
	ctx.stroke();
	ctx.restore();
}

/** Vector labels as math letters (u, v, î, ĵ): bold italic serif, as in a textbook. */
const MATH_FONT = 'italic bold 17px "Cambria Math", "Times New Roman", serif';

/** An arrow between two canvas points, its label past the tip (exported for other scenes). */
export function arrow(ctx: CanvasRenderingContext2D, from: [number, number], to: [number, number], color: string, text: string, t: Theme): void {
	const [x0, y0] = from;
	const [x1, y1] = to;
	const len = Math.hypot(x1 - x0, y1 - y0);
	ctx.save();
	ctx.strokeStyle = color;
	ctx.fillStyle = color;
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.moveTo(x0, y0);
	ctx.lineTo(x1, y1);
	ctx.stroke();
	if (len > 4) {
		const ux = (x1 - x0) / len;
		const uy = (y1 - y0) / len;
		const head = Math.min(14, len * 0.4);
		ctx.beginPath();
		ctx.moveTo(x1, y1);
		ctx.lineTo(x1 - ux * head - uy * head * 0.5, y1 - uy * head + ux * head * 0.5);
		ctx.lineTo(x1 - ux * head + uy * head * 0.5, y1 - uy * head - ux * head * 0.5);
		ctx.closePath();
		ctx.fill();
	}
	ctx.font = MATH_FONT;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.lineWidth = 4;
	ctx.strokeStyle = t.bg;
	const lx = x1 + (len > 4 ? ((x1 - x0) / len) * 14 : 10);
	const ly = y1 + (len > 4 ? ((y1 - y0) / len) * 14 : -10);
	ctx.strokeText(text, lx, ly);
	ctx.fillText(text, lx, ly);
	ctx.restore();
}

/** The letter F as a polygon (unit-ish size, at (0.25, 0.25)): asymmetric, so a flip shows. */
const F_SHAPE: [number, number][] = [
	[0.25, 0.2], [0.4, 0.2], [0.4, 0.5], [0.6, 0.5], [0.6, 0.62], [0.4, 0.62], [0.4, 0.78], [0.72, 0.78], [0.72, 0.9], [0.25, 0.9]
];

/**
 * The linear map scene: the plane's grid as it was (faint), the grid moved by the map, the
 * unit square's image (its area = |det|; red when flipped), the F's image, and î, ĵ.
 */
export function drawLinear(ctx: CanvasRenderingContext2D, v: View, s: Size, m: Mat2, t: Theme): void {
	drawGrid(ctx, v, s, t, true);
	const P = (x: number, y: number) => toScreen(v, s, ...apply(m, x, y));
	// the moved grid: lines x = k and y = k of the unit grid (a coarser one when zoomed far out)
	const step = v.ppu < 12 ? niceStep(v.ppu, 40) : 1;
	const { x0, x1, y0, y1 } = bounds(v, s);
	const reach = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1));
	const spread = Math.max(1, Math.abs(m.a), Math.abs(m.b), Math.abs(m.c), Math.abs(m.d));
	const smallest = Math.max(1e-3, Math.min(...[Math.hypot(m.a, m.c), Math.hypot(m.b, m.d)].filter((n) => n > 1e-6), 1));
	const n = Math.min(160, Math.ceil(reach / smallest / step) + 2);
	const far = n * step * spread * 4;
	ctx.save();
	// dimmed grey (the text colour, faded): a grid, not a highlight; stronger than the faint original
	ctx.strokeStyle = t.fg;
	ctx.globalAlpha = 0.28;
	ctx.lineWidth = 1;
	ctx.beginPath();
	for (let k = -n; k <= n; k++) {
		const c = k * step;
		const a1 = P(c, -far);
		const a2 = P(c, far);
		ctx.moveTo(...a1);
		ctx.lineTo(...a2);
		const b1 = P(-far, c);
		const b2 = P(far, c);
		ctx.moveTo(...b1);
		ctx.lineTo(...b2);
	}
	ctx.stroke();
	ctx.restore();
	// the unit square's image
	const d = det(m);
	ctx.save();
	ctx.fillStyle = d < 0 ? LINEAR_COLORS.flipped : LINEAR_COLORS.square;
	ctx.globalAlpha = 0.22;
	ctx.beginPath();
	ctx.moveTo(...P(0, 0));
	ctx.lineTo(...P(1, 0));
	ctx.lineTo(...P(1, 1));
	ctx.lineTo(...P(0, 1));
	ctx.closePath();
	ctx.fill();
	ctx.globalAlpha = 0.8;
	ctx.strokeStyle = ctx.fillStyle;
	ctx.lineWidth = 1.5;
	ctx.stroke();
	// the F's image
	ctx.globalAlpha = 0.85;
	ctx.fillStyle = LINEAR_COLORS.shape;
	ctx.beginPath();
	F_SHAPE.forEach(([x, y], i) => (i ? ctx.lineTo(...P(x, y)) : ctx.moveTo(...P(x, y))));
	ctx.closePath();
	ctx.fill();
	ctx.restore();
	// î and ĵ, their tips draggable (they set the matrix's columns)
	const o = P(0, 0);
	arrow(ctx, o, P(1, 0), LINEAR_COLORS.i, 'î', t);
	arrow(ctx, o, P(0, 1), LINEAR_COLORS.j, 'ĵ', t);
	handle(ctx, P(1, 0), LINEAR_COLORS.i, t);
	handle(ctx, P(0, 1), LINEAR_COLORS.j, t);
}

/** A small round handle at a canvas point: "drag me". */
export function handle(ctx: CanvasRenderingContext2D, at: [number, number], color: string, t: Theme): void {
	ctx.save();
	ctx.fillStyle = t.bg;
	ctx.strokeStyle = color;
	ctx.lineWidth = 2;
	ctx.beginPath();
	ctx.arc(at[0], at[1], 5.5, 0, Math.PI * 2);
	ctx.fill();
	ctx.stroke();
	ctx.restore();
}

/** How a data series is drawn: discrete data (separate values: months, items) as bars or
 *  points, continuous data (a measurement along x) as lines. */
export type SeriesStyle = 'bars' | 'points' | 'both' | 'lines';
export const SERIES_STYLES: { id: SeriesStyle; label: string; kind: 'Discrete' | 'Continuous' }[] = [
	{ id: 'bars', label: 'Bars', kind: 'Discrete' },
	{ id: 'points', label: 'Points', kind: 'Discrete' },
	{ id: 'both', label: 'Lines and points', kind: 'Continuous' },
	{ id: 'lines', label: 'Lines', kind: 'Continuous' }
];

/**
 * A data series as bars: one per point, centred on x + `offset`, `width` wide (x units), from
 * 0 up (or down) to y; filled faintly in the series' colour, its edge in full colour.
 */
export function drawBars(ctx: CanvasRenderingContext2D, v: View, s: Size, points: [number, number][], color: string, offset: number, width: number): void {
	ctx.save();
	ctx.fillStyle = color;
	ctx.strokeStyle = color;
	ctx.lineWidth = 1.5;
	for (const [x, y] of points) {
		const [left, top] = toScreen(v, s, x + offset - width / 2, Math.max(y, 0));
		const [right, bottom] = toScreen(v, s, x + offset + width / 2, Math.min(y, 0));
		if (right < 0 || left > s.w) continue;
		const w = Math.max(1, right - left);
		const h = Math.max(1, bottom - top);
		ctx.globalAlpha = 0.55;
		ctx.fillRect(left, top, w, h);
		ctx.globalAlpha = 1;
		ctx.strokeRect(left + 0.5, top + 0.5, w - 1, h - 1);
	}
	ctx.restore();
}

/**
 * The labels of a column of labels used as X (Data mode): category k under x = k + 1, every
 * n-th one when they would crowd, over the bottom of the plot on the theme background.
 */
export function drawCategoryLabels(ctx: CanvasRenderingContext2D, v: View, s: Size, categories: string[], t: Theme): void {
	ctx.save();
	ctx.font = '12px system-ui, sans-serif';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'bottom';
	const widest = Math.max(...categories.map((c) => ctx.measureText(c).width), 1);
	const every = Math.max(1, Math.ceil((widest + 10) / v.ppu));
	const y = s.h - 6;
	ctx.lineWidth = 4;
	ctx.strokeStyle = t.bg;
	ctx.fillStyle = t.fg;
	ctx.globalAlpha = 0.85;
	categories.forEach((c, k) => {
		if (k % every) return;
		const [px] = toScreen(v, s, k + 1, 0);
		if (px < -widest || px > s.w + widest) return;
		ctx.strokeText(c, px, y);
		ctx.fillText(c, px, y);
	});
	ctx.restore();
}

/**
 * A data series (Data mode): its points joined in row order and / or as dots; the dots get
 * smaller when many are on screen, so a dense series stays readable.
 */
export function drawSeries(ctx: CanvasRenderingContext2D, v: View, s: Size, points: [number, number][], color: string, style: SeriesStyle): void {
	if (!points.length) return;
	const screen = points.map(([x, y]) => toScreen(v, s, x, y));
	ctx.save();
	ctx.strokeStyle = color;
	ctx.fillStyle = color;
	if (style !== 'points' && screen.length > 1) {
		ctx.lineWidth = 1.8;
		ctx.lineJoin = 'round';
		ctx.beginPath();
		screen.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
		ctx.stroke();
	}
	if (style !== 'lines') {
		const onScreen = screen.filter(([px, py]) => px >= 0 && px <= s.w && py >= 0 && py <= s.h).length;
		const r = onScreen > 2000 ? 1.4 : onScreen > 300 ? 2.2 : 3.2;
		ctx.beginPath();
		for (const [px, py] of screen) {
			if (px < -r || px > s.w + r || py < -r || py > s.h + r) continue;
			ctx.moveTo(px + r, py);
			ctx.arc(px, py, r, 0, Math.PI * 2);
		}
		ctx.fill();
	}
	ctx.restore();
}

/** Projection scene colours: u, v, the projection (cyan), angles and right angles (green). */
export const PROJECTION_COLORS = { u: '#e5484d', v: '#0090ff', p: '#00b8d9', angle: '#30a46c' };

/**
 * The projection scene (as the projection figures of "Immersive Linear Algebra"): the line
 * spanned by v (dashed), u and v as arrows with handles, the projection of u onto v (cyan),
 * the dashed perpendicular from u's tip down to it with a right-angle mark, and the angle θ
 * between u and v as an arc. `drop` (0 .. 1) moves a copy of u's tip down the perpendicular
 * onto v's line (the animation).
 */
export function drawProjection(ctx: CanvasRenderingContext2D, v: View, s: Size, u: Vec, w: Vec, drop: number, t: Theme): void {
	drawGrid(ctx, v, s, t);
	const S = (p: Vec) => toScreen(v, s, p[0], p[1]);
	const o = S([0, 0]);
	const { p, r } = project(u, w);
	const lw = length(w);
	ctx.save();
	// the line spanned by v
	if (lw > 0) {
		const far = (Math.hypot(s.w, s.h) / v.ppu + Math.hypot(v.cx, v.cy)) / lw;
		ctx.strokeStyle = PROJECTION_COLORS.v;
		ctx.globalAlpha = 0.35;
		ctx.setLineDash([6, 6]);
		ctx.lineWidth = 1.2;
		ctx.beginPath();
		ctx.moveTo(...S([-w[0] * far, -w[1] * far]));
		ctx.lineTo(...S([w[0] * far, w[1] * far]));
		ctx.stroke();
	}
	ctx.restore();
	const ok = Number.isFinite(p[0]);
	if (ok) {
		// the perpendicular from u's tip to its projection, and the right angle there
		ctx.save();
		ctx.strokeStyle = t.fg;
		ctx.globalAlpha = 0.6;
		ctx.setLineDash([5, 5]);
		ctx.lineWidth = 1.5;
		ctx.beginPath();
		ctx.moveTo(...S(u));
		ctx.lineTo(...S(p));
		ctx.stroke();
		ctx.restore();
		if (length(r) * v.ppu > 12 && length(p) * v.ppu > 12) {
			const size = 11 / v.ppu;
			const a = scale(w, size / lw);
			const b = scale(r, size / length(r));
			const back = dot(p, w) > 0 ? -1 : 1; // the square sits on the origin's side of p
			const c1 = [p[0] + back * a[0], p[1] + back * a[1]] as Vec;
			ctx.save();
			ctx.strokeStyle = PROJECTION_COLORS.angle;
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			ctx.moveTo(...S(c1));
			ctx.lineTo(...S([c1[0] + b[0], c1[1] + b[1]]));
			ctx.lineTo(...S([p[0] + b[0], p[1] + b[1]]));
			ctx.stroke();
			ctx.restore();
		}
		// the angle between u and v
		const th = angle(u, w);
		if (Number.isFinite(th) && length(u) > 0) {
			const radius = Math.min(34, 0.45 * Math.min(length(u), lw) * v.ppu);
			const a0 = Math.atan2(-u[1], u[0]);
			const a1 = Math.atan2(-w[1], w[0]);
			let d = a1 - a0;
			while (d > Math.PI) d -= 2 * Math.PI;
			while (d < -Math.PI) d += 2 * Math.PI;
			ctx.save();
			ctx.strokeStyle = PROJECTION_COLORS.angle;
			ctx.fillStyle = PROJECTION_COLORS.angle;
			ctx.lineWidth = 1.8;
			ctx.beginPath();
			ctx.arc(o[0], o[1], radius, a0, a0 + d, d < 0);
			ctx.stroke();
			ctx.font = MATH_FONT;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			const mid = a0 + d / 2;
			ctx.fillText('θ', o[0] + Math.cos(mid) * (radius + 12), o[1] + Math.sin(mid) * (radius + 12));
			ctx.restore();
		}
		// the projection
		arrow(ctx, o, S(p), PROJECTION_COLORS.p, '', t);
		// the animation: u's tip dropping onto v's line
		if (drop > 0) {
			ctx.save();
			ctx.globalAlpha = 0.85;
			arrow(ctx, o, S(mix(u, p, drop)), PROJECTION_COLORS.u, '', t);
			ctx.restore();
		}
	}
	arrow(ctx, o, S(w), PROJECTION_COLORS.v, 'v', t);
	arrow(ctx, o, S(u), PROJECTION_COLORS.u, 'u', t);
	handle(ctx, S(w), PROJECTION_COLORS.v, t);
	handle(ctx, S(u), PROJECTION_COLORS.u, t);
}
