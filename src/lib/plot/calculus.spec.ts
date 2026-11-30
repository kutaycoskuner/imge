// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-11-30
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// calculus.spec.ts -- checks continuity / differentiability analysis (calculus.ts) on the
// textbook cases: jumps (floor, sign), asymptotes (tan, 1/x, ln at 0), a removable hole
// (sin(x)/x), the end of a domain (sqrt), corners (abs, max), a cusp (sqrt(abs(x))), and
// functions that must come out clean (x^2, sin, a steep tanh); plus slopes and f′.
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';
import { compile, isError } from './expr';
import { analyze, derivative, oneSided, slopesDiffer, type SpecialPoint } from './calculus';

const fn = (src: string) => {
	const c = compile(src);
	if (isError(c)) throw new Error(c.message);
	return (x: number) => c.fn(x, {});
};
const kinds = (src: string, x0 = -5, x1 = 5) => analyze(fn(src), x0, x1).map((p) => `${p.kind}@${Number(p.x.toFixed(4))}`);
const only = (src: string, x0 = -5, x1 = 5): SpecialPoint => {
	const ps = analyze(fn(src), x0, x1);
	expect(ps, src).toHaveLength(1);
	return ps[0];
};

describe('continuous and differentiable: nothing found', () => {
	it.each(['x^2', 'sin(x)', '3x - 1', 'exp(x)', 'tanh(50x)', 'x^3 - 2x'])('%s', (src) => {
		expect(kinds(src)).toEqual([]);
	});
});

describe('not continuous', () => {
	it('floor jumps at every integer, with both one-sided limits', () => {
		expect(kinds('floor(x)', -2.5, 2.5)).toEqual(['jump@-2', 'jump@-1', 'jump@0', 'jump@1', 'jump@2']);
		const p = analyze(fn('floor(x)'), 0.5, 1.5)[0];
		expect(p.left).toBeCloseTo(0);
		expect(p.right).toBeCloseTo(1);
		expect(p.value).toBe(1);
	});
	it('sign jumps at 0', () => {
		expect(only('sign(x)').kind).toBe('jump');
	});
	it('tan has asymptotes at ±π/2', () => {
		const ps = analyze(fn('tan(x)'), -2, 2);
		expect(ps.map((p) => p.kind)).toEqual(['asymptote', 'asymptote']);
		expect(ps[0].x).toBeCloseTo(-Math.PI / 2, 5);
		expect(ps[1].x).toBeCloseTo(Math.PI / 2, 5);
	});
	it('1/x has an asymptote at 0', () => {
		const p = only('1/x');
		expect(p.kind).toBe('asymptote');
		expect(p.x).toBeCloseTo(0, 6);
	});
	it('sin(x)/x has a removable hole at 0 (its limit is 1)', () => {
		const p = only('sin(x)/x');
		expect(p.kind).toBe('hole');
		expect(p.x).toBe(0);
		expect(p.left).toBeCloseTo(1, 5);
	});
	it('ln goes to −∞ at 0: an asymptote at the edge of its domain', () => {
		const p = only('ln(x)');
		expect(p.kind).toBe('asymptote');
		expect(p.x).toBeCloseTo(0, 6);
	});
	it('sqrt starts at 0: the end of its domain, with a vertical slope', () => {
		const p = only('sqrt(x)');
		expect(p.kind).toBe('domain');
		expect(p.x).toBeCloseTo(0, 6);
		expect(p.slopeRight).toBeGreaterThan(100);
	});
});

describe('continuous but not differentiable', () => {
	it('abs has a corner at 0, slopes −1 and 1', () => {
		const p = only('abs(x)');
		expect(p.kind).toBe('corner');
		expect(p.x).toBe(0);
		expect(p.slopeLeft).toBeCloseTo(-1, 3);
		expect(p.slopeRight).toBeCloseTo(1, 3);
	});
	it('a corner away from a nice point: max(x, 0.3) at 0.3', () => {
		const p = only('max(x, 0.3)');
		expect(p.kind).toBe('corner');
		expect(p.x).toBeCloseTo(0.3, 5);
	});
	it('sqrt(abs(x)) has a cusp at 0', () => {
		expect(only('sqrt(abs(x))').kind).toBe('vertical');
	});
});

describe('away from nice points, and smooth look-alikes', () => {
	it('finds breaks at any x', () => {
		const jumps = analyze(fn('floor(x - 0.37)'), -1, 2);
		expect(jumps.map((p) => p.kind)).toEqual(['jump', 'jump', 'jump']);
		expect(jumps.map((p) => Number(p.x.toFixed(5)))).toEqual([-0.63, 0.37, 1.37]);
		const a = only('1/(x - 0.5)');
		expect(a.kind).toBe('asymptote');
		expect(a.x).toBeCloseTo(0.5, 6);
		const c = only('abs(x - 1.234)');
		expect(c.kind).toBe('corner');
		expect(c.x).toBeCloseTo(1.234, 5);
	});
	it.each(['x*abs(x)', 'sin(20x)', 'x^2 sin(x)', 'exp(-x^2)', 'atan(x)'])('%s is clean', (src) => {
		expect(kinds(src)).toEqual([]);
	});
});

describe('slopes', () => {
	it('derivative and one-sided slopes', () => {
		expect(derivative(fn('x^2'), 3)).toBeCloseTo(6, 4);
		expect(derivative(fn('sin(x)'), 0)).toBeCloseTo(1, 6);
		const s = oneSided(fn('abs(x)'), 0);
		expect(s.left).toBeCloseTo(-1);
		expect(s.right).toBeCloseTo(1);
		expect(slopesDiffer(s.left, s.right)).toBe(true);
		expect(slopesDiffer(2, 2.0000001)).toBe(false);
	});
});
