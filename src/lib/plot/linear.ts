// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-11-30
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// linear.ts -- 2 × 2 linear maps for the function plotting page's Linear map mode, pure: applying a matrix
// to a point, the determinant (how areas scale; negative = the plane is flipped; 0 = it is
// squashed onto a line or a point), the in-between matrix of the animation (identity at t = 0,
// the map at t = 1), an easing for it, and the presets (rotation, shear, scale, reflection,
// projection ...). A matrix [[a, b], [c, d]] sends î = (1, 0) to (a, c) and ĵ = (0, 1) to (b, d):
// its columns are where the basis vectors land.
// Details: docs/function-plotting.md
// -----------------------------------------------------------------------------------------

/** [[a, b], [c, d]] as a, b, c, d (row by row). */
export interface Mat2 {
	a: number;
	b: number;
	c: number;
	d: number;
}

export const IDENTITY: Mat2 = { a: 1, b: 0, c: 0, d: 1 };

/** The matrix applied to a point. */
export const apply = (m: Mat2, x: number, y: number): [number, number] => [m.a * x + m.b * y, m.c * x + m.d * y];

/** How the map scales areas; negative: it flips the plane; 0: it squashes it flat. */
export const det = (m: Mat2): number => m.a * m.d - m.b * m.c;

/** The matrix part way: identity at t = 0, m at t = 1 (straight in between). */
export const lerpMat = (m: Mat2, t: number): Mat2 => ({ a: 1 + (m.a - 1) * t, b: m.b * t, c: m.c * t, d: 1 + (m.d - 1) * t });

/** Smooth start and stop for the animation (t in 0..1). */
export const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** What the determinant says, in words. */
export function describeDet(value: number): string {
	if (Math.abs(value) < 1e-9) return 'areas become 0: the plane is squashed onto a line (or a point)';
	const scale = `areas × ${Math.abs(value).toFixed(3).replace(/\.?0+$/, '')}`;
	return value < 0 ? `${scale}, and the plane is flipped (orientation reversed)` : scale;
}

const round = (v: number) => Math.round(v * 1e6) / 1e6;
const rotation = (deg: number): Mat2 => {
	const r = (deg * Math.PI) / 180;
	return { a: round(Math.cos(r)), b: round(-Math.sin(r)), c: round(Math.sin(r)), d: round(Math.cos(r)) };
};

/** Example maps to start from. */
export const PRESETS: { name: string; m: Mat2; note: string }[] = [
	{ name: 'Rotation 45°', m: rotation(45), note: 'turns the plane; areas stay the same (det 1)' },
	{ name: 'Rotation 90°', m: rotation(90), note: 'î goes to ĵ, ĵ to −î' },
	{ name: 'Shear', m: { a: 1, b: 1, c: 0, d: 1 }, note: 'slides rows sideways; areas stay the same' },
	{ name: 'Scale', m: { a: 2, b: 0, c: 0, d: 0.5 }, note: 'stretches x by 2, squeezes y by 2' },
	{ name: 'Reflection (y-axis)', m: { a: -1, b: 0, c: 0, d: 1 }, note: 'mirrors left and right; det −1' },
	{ name: 'Projection onto x', m: { a: 1, b: 0, c: 0, d: 0 }, note: 'drops y: everything lands on the x-axis (det 0)' },
	{ name: 'Projection onto y = x', m: { a: 0.5, b: 0.5, c: 0.5, d: 0.5 }, note: 'each point goes straight to the line y = x' },
	{ name: 'Singular', m: { a: 1, b: 2, c: 0.5, d: 1 }, note: 'columns on one line: the plane collapses (det 0)' }
];
