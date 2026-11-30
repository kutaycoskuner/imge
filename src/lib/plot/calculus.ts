// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-11-30
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// calculus.ts -- continuity and differentiability of a function on an interval, numerically,
// for the function plotting page, pure:
//   - slopes: one-sided difference quotients and the derivative (central difference)
//   - analyze(): the points in [x0, x1] where f is not continuous (jump, asymptote, removable
//     hole, end of its domain) or continuous but not differentiable (corner, vertical tangent
//     or cusp), each with its one-sided limits and slopes
// How: f is sampled (evenly, plus "nice" points: integers and multiples of π/2, where holes
// and breaks often sit); a pair of samples that changes much more than its neighbours is
// narrowed down by bisection: a real jump keeps its size however close the two points get, a
// steep but continuous stretch doesn't. Corners the same way on the slopes. Numerical, so it
// can miss what happens between samples narrower than the sampling (e.g. sin(1/x) near 0);
// the page says so.
// Details: docs/function-plotting.md
// -----------------------------------------------------------------------------------------

export type Fn1 = (x: number) => number;

export type PointKind = 'jump' | 'asymptote' | 'hole' | 'domain' | 'corner' | 'vertical';

/** A point where f is not continuous, or continuous but not differentiable. */
export interface SpecialPoint {
	x: number;
	kind: PointKind;
	value: number; // f(x), NaN when undefined there
	left: number; // limit from the left (NaN when f isn't defined on that side)
	right: number; // limit from the right
	slopeLeft: number; // one-sided derivatives (corners, vertical tangents); NaN otherwise
	slopeRight: number;
}

/** In words, for the panel. */
export const KIND_TEXT: Record<PointKind, string> = {
	jump: 'jump: not continuous',
	asymptote: 'asymptote: not continuous',
	hole: 'hole: not defined (removable)',
	domain: 'end of the domain',
	corner: 'corner: continuous, not differentiable',
	vertical: 'vertical tangent / cusp: not differentiable'
};

/** Which kinds break continuity. */
export const DISCONTINUOUS: PointKind[] = ['jump', 'asymptote', 'hole'];

const BIG = 1e6; // values beyond this near a point: it goes to infinity there
const steps = (x: number) => 1e-6 * (1 + Math.abs(x));

/** Slope from the left and from the right at x (difference quotients with a small step). */
export function oneSided(f: Fn1, x: number, h = steps(x)): { left: number; right: number } {
	const y = f(x);
	return { left: (y - f(x - h)) / h, right: (f(x + h) - y) / h };
}

/** f′(x) by the central difference; NaN where f isn't defined around x. */
export function derivative(f: Fn1, x: number): number {
	const h = 1e-5 * (1 + Math.abs(x));
	return (f(x + h) - f(x - h)) / (2 * h);
}

/** Whether the one-sided slopes differ: a corner (or a vertical tangent when one is huge). */
export function slopesDiffer(left: number, right: number): boolean {
	if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
	return Math.abs(left - right) > 1e-3 * (1 + Math.abs(left) + Math.abs(right));
}

// "nice" x values in [x0, x1] where breaks and holes often sit: integers and multiples of π/2
function nicePoints(x0: number, x1: number): number[] {
	const out: number[] = [];
	const add = (step: number) => {
		const n = (x1 - x0) / step;
		if (n > 400) return;
		for (let k = Math.ceil(x0 / step); k * step <= x1; k++) out.push(k * step);
	};
	add(1);
	add(Math.PI / 2);
	return out;
}

const fin = Number.isFinite;

// whether f keeps growing towards x from one side (an asymptote, even a slow one like ln at
// 0) rather than settling on a value (the end of sqrt's domain): probes ever closer, and
// compares how much the value still changes
function diverges(f: Fn1, x: number, side: -1 | 1): boolean {
	const s = 1 + Math.abs(x);
	const [a, b, c] = [1e-4, 1e-8, 1e-12].map((e) => f(x + side * e * s));
	if (!fin(a) || !fin(b) || !fin(c)) return true;
	if (Math.abs(c) > BIG) return true;
	return Math.abs(c - b) > 0.5 * Math.abs(b - a) && Math.abs(c - b) > 1e-6;
}

// whether the slope at x from one side keeps getting steeper as the step shrinks: a
// vertical tangent or cusp (sqrt(abs(x)) at 0), not just a steep line
function steepens(f: Fn1, x: number, side: -1 | 1): boolean {
	const s = 1 + Math.abs(x);
	const y = f(x);
	const slope = (h: number) => (f(x + side * h * s) - y) / (side * h * s);
	const s1 = Math.abs(slope(1e-5));
	const s2 = Math.abs(slope(1e-7));
	return s2 > 10 && s2 > 3 * s1;
}

// the biggest of a list's values two places away (skipping the direct neighbours, which a
// break can share: when f is sampled exactly at a jump, both pairs around it jump)
const aroundOf = (list: number[], i: number) => Math.max(...[list[i - 2], list[i + 2]].map((v) => (fin(v) ? v : 0)));

// narrows [a, b] down to where f jumps: the half that changes more, 60 times
function narrowJump(f: Fn1, a: number, b: number): [number, number] {
	let fa = f(a);
	let fb = f(b);
	for (let i = 0; i < 60 && b - a > 1e-12 * (1 + Math.abs(a)); i++) {
		const m = (a + b) / 2;
		const fm = f(m);
		if (!fin(fm)) return [m, m];
		if (Math.abs(fm - fa) >= Math.abs(fb - fm)) {
			b = m;
			fb = fm;
		} else {
			a = m;
			fa = fm;
		}
	}
	return [a, b];
}

// narrows [a, b] down to the edge of f's domain: a defined, b not (or the other way round)
function narrowEdge(f: Fn1, a: number, b: number): number {
	const aOk = fin(f(a));
	for (let i = 0; i < 60; i++) {
		const m = (a + b) / 2;
		if (fin(f(m)) === aOk) a = m;
		else b = m;
	}
	return (a + b) / 2;
}

// narrows [a, b] down to a corner: where the slopes of neighbouring quarters differ most
function narrowCorner(f: Fn1, a: number, b: number): number {
	for (let i = 0; i < 50 && b - a > 1e-10 * (1 + Math.abs(a)); i++) {
		const q = (b - a) / 4;
		const xs = [a, a + q, a + 2 * q, a + 3 * q, b];
		const ys = xs.map(f);
		const s = [0, 1, 2, 3].map((k) => (ys[k + 1] - ys[k]) / q);
		const d = [Math.abs(s[1] - s[0]), Math.abs(s[2] - s[1]), Math.abs(s[3] - s[2])];
		const k = d.indexOf(Math.max(...d)); // the kink is near xs[k + 1]
		a = xs[k];
		b = xs[k + 2];
	}
	return (a + b) / 2;
}

// a value close to a nice number is that number (0.9999999999 -> 1), for readable output
function tidy(x: number, near: number[]): number {
	for (const n of near) if (Math.abs(x - n) < 1e-7 * (1 + Math.abs(n))) return n;
	return Math.abs(x) < 1e-9 ? 0 : x;
}

/**
 * The points in [x0, x1] where f is not continuous or not differentiable.
 *
 * Args:
 *     f: the function (NaN or ±Infinity where it isn't defined).
 *     x0, x1: the interval (the visible part of the plot).
 *     n: number of even samples (more finds narrower features, costs more).
 *
 * Returns:
 *     The points, sorted by x, at most one per place.
 */
export function analyze(f: Fn1, x0: number, x1: number, n = 600): SpecialPoint[] {
	if (!(x1 > x0)) return [];
	const nice = nicePoints(x0, x1);
	const xs = [...new Set([...Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n), ...nice])].sort((a, b) => a - b);
	const ys = xs.map(f);
	const found: SpecialPoint[] = [];
	const add = (p: SpecialPoint) => {
		if (!found.some((q) => Math.abs(q.x - p.x) < 1e-6 * (1 + Math.abs(p.x)))) found.push(p);
	};
	const point = (x: number, kind: PointKind, extra: Partial<SpecialPoint> = {}): SpecialPoint => {
		const e = steps(x);
		return { x, kind, value: f(x), left: f(x - e), right: f(x + e), slopeLeft: NaN, slopeRight: NaN, ...extra };
	};

	// 1. undefined samples: an isolated one is a hole or an asymptote, a run is outside the domain
	for (let i = 0; i < xs.length; i++) {
		if (fin(ys[i])) continue;
		const prevOk = i > 0 && fin(ys[i - 1]);
		const nextOk = i < xs.length - 1 && fin(ys[i + 1]);
		if (prevOk && nextOk) {
			const p = point(xs[i], 'hole');
			if (diverges(f, xs[i], -1) || diverges(f, xs[i], 1)) add({ ...p, kind: 'asymptote' });
			else if (Math.abs(p.left - p.right) <= 1e-4 * (1 + Math.abs(p.left))) add(p);
			else add({ ...p, kind: 'jump' });
			continue;
		}
		// the edges of a run of undefined samples: ends of the domain (or an asymptote: ln at 0)
		if (prevOk) {
			const b = narrowEdge(f, xs[i - 1], xs[i]);
			add(domainOrAsymptote(f, tidy(b, nice), -1));
		}
		if (nextOk) {
			const b = narrowEdge(f, xs[i], xs[i + 1]);
			add(domainOrAsymptote(f, tidy(b, nice), 1));
		}
	}

	// 2. jumps and asymptotes between defined samples: a step much bigger than its neighbours'
	const dy = xs.map((_, i) => (i < xs.length - 1 ? Math.abs(ys[i + 1] - ys[i]) : NaN));
	for (let i = 0; i < xs.length - 1; i++) {
		if (!fin(dy[i])) continue;
		if (dy[i] <= 4 * aroundOf(dy, i) + 1e-9) continue;
		const [a, b] = narrowJump(f, xs[i], xs[i + 1]);
		const fa = f(a);
		const fb = f(b);
		if (!fin(fa) || !fin(fb)) continue; // an undefined point: step 1 has it
		const gap = Math.abs(fb - fa);
		if (gap <= 1e-6 * (1 + Math.abs(fa))) continue; // steep but continuous
		const x = tidy((a + b) / 2, nice);
		if (Math.abs(fa) > BIG / 10 || Math.abs(fb) > BIG / 10 || diverges(f, x, -1) || diverges(f, x, 1)) add(point(x, 'asymptote'));
		else add(point(x, 'jump'));
	}

	// 3. corners: on a continuous stretch, a slope change much bigger than its neighbours'
	const slope = xs.map((_, i) => (i < xs.length - 1 ? (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) : NaN));
	const turn = slope.map((s, i) => (i > 0 ? Math.abs(s - slope[i - 1]) : NaN));
	for (let i = 2; i < xs.length - 2; i++) {
		if (!fin(turn[i])) continue;
		if (turn[i] <= 6 * aroundOf(turn, i) + 1e-6) continue;
		if (found.some((p) => p.x >= xs[i - 2] && p.x <= xs[i + 2])) continue; // a break, already found
		const x = tidy(narrowCorner(f, xs[i - 1], xs[i + 1]), nice);
		const { left, right } = oneSided(f, x);
		if (!fin(f(x))) continue;
		if (steepens(f, x, -1) || steepens(f, x, 1)) add(point(x, 'vertical', { slopeLeft: left, slopeRight: right }));
		else if (slopesDiffer(left, right)) add(point(x, 'corner', { slopeLeft: left, slopeRight: right }));
	}

	return found.filter((p) => p.x >= x0 && p.x <= x1).sort((a, b) => a.x - b.x);
}

// the edge of f's domain at x, defined on side `side` (-1: left, 1: right): going to infinity
// there is an asymptote (ln at 0), else an end of the domain (sqrt at 0), with its slope
function domainOrAsymptote(f: Fn1, x: number, side: -1 | 1): SpecialPoint {
	const e = steps(x);
	const inside = f(x + side * e);
	const value = f(x);
	const limit = fin(value) ? value : inside;
	if (diverges(f, x, side)) {
		return { x, kind: 'asymptote', value, left: side < 0 ? inside : NaN, right: side > 0 ? inside : NaN, slopeLeft: NaN, slopeRight: NaN };
	}
	const slope = (f(x + side * 2 * e) - limit) / (side * 2 * e);
	return {
		x,
		kind: 'domain',
		value,
		left: side < 0 ? limit : NaN,
		right: side > 0 ? limit : NaN,
		slopeLeft: side < 0 ? slope : NaN,
		slopeRight: side > 0 ? slope : NaN
	};
}
