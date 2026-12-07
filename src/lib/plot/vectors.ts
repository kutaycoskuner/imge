// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-11-30
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// vectors.ts -- 2D vectors for the function plotting page's Projection mode, pure: dot
// product, length, the angle between two vectors, and the orthogonal projection of u onto
// the line spanned by v (proj_v u = (u·v / v·v) v), with the part of u perpendicular to it.
// In the spirit of the projection figures of "Immersive Linear Algebra" (Ström, Åström,
// Akenine-Möller): drag u and v, see the projection, the right angle and the numbers.
// Details: docs/function-plotting.md
// -----------------------------------------------------------------------------------------

export type Vec = [number, number];

export const dot = (u: Vec, v: Vec): number => u[0] * v[0] + u[1] * v[1];
export const length = (u: Vec): number => Math.hypot(u[0], u[1]);
export const scale = (u: Vec, k: number): Vec => [u[0] * k, u[1] * k];
export const sub = (u: Vec, v: Vec): Vec => [u[0] - v[0], u[1] - v[1]];
/** Straight in between: a at t = 0, b at t = 1. */
export const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The angle from u to v in radians, 0 .. π; NaN when either is the zero vector. */
export function angle(u: Vec, v: Vec): number {
	const l = length(u) * length(v);
	return l === 0 ? NaN : Math.acos(Math.min(1, Math.max(-1, dot(u, v) / l)));
}

/**
 * The orthogonal projection of u onto the line through the origin along v.
 *
 * Returns:
 *     p: the projection (on v's line), r: u − p (perpendicular to v), k: p = k·v; all NaN
 *     when v is the zero vector (no line to project onto).
 */
export function project(u: Vec, v: Vec): { p: Vec; r: Vec; k: number } {
	const vv = dot(v, v);
	if (vv === 0) return { p: [NaN, NaN], r: [NaN, NaN], k: NaN };
	const k = dot(u, v) / vv;
	const p = scale(v, k);
	return { p, r: sub(u, p), k };
}

/** Signed length of the projection along v (negative when it points against v). */
export const scalarProjection = (u: Vec, v: Vec): number => (length(v) === 0 ? NaN : dot(u, v) / length(v));
