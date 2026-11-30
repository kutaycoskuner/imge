// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-11-30
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// plot.spec.ts -- checks the function plotting page's math (expr.ts, view.ts, linear.ts): expressions
// (precedence, implicit multiplication, functions, constants, parameters, error positions),
// plane <-> canvas pixels, zooming around a point, grid steps and labels, and 2 × 2 maps
// (apply, determinant, the animation's in-between matrix, presets).
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';
import { compile, isError, type Compiled } from './expr';
import { toScreen, toPlane, zoomAt, panBy, niceStep, label, bounds } from './view';
import { apply, det, lerpMat, ease, describeDet, IDENTITY, PRESETS } from './linear';
import { dot, length, angle, project, scalarProjection, mix } from './vectors';

describe('vectors and projection', () => {
	it('dot product, length, angle', () => {
		expect(dot([1, 2], [3, 4])).toBe(11);
		expect(length([3, 4])).toBe(5);
		expect(angle([1, 0], [0, 2])).toBeCloseTo(Math.PI / 2);
		expect(angle([1, 1], [-1, -1])).toBeCloseTo(Math.PI);
		expect(angle([0, 0], [1, 0])).toBeNaN();
	});
	it('projects u onto v: on v’s line, the rest perpendicular', () => {
		const { p, r, k } = project([3, 4], [2, 0]);
		expect(p).toEqual([3, 0]);
		expect(r).toEqual([0, 4]);
		expect(k).toBe(1.5);
		const q = project([2, 5], [1, 1]);
		expect(dot(q.r, [1, 1])).toBeCloseTo(0);
		expect(q.p[0]).toBeCloseTo(3.5);
		expect(scalarProjection([-3, 1], [1, 0])).toBe(-3);
		expect(project([1, 1], [0, 0]).k).toBeNaN();
		expect(mix([0, 0], [2, 4], 0.5)).toEqual([1, 2]);
	});
});

const ok = (src: string): Compiled => {
	const r = compile(src);
	if (isError(r)) throw new Error(`${src}: ${r.message} at ${r.at}`);
	return r;
};
const at = (src: string, x: number, p: Record<string, number> = {}) => ok(src).fn(x, p);

describe('expressions', () => {
	it('follow the usual precedence', () => {
		expect(at('1 + 2 * 3', 0)).toBe(7);
		expect(at('(1 + 2) * 3', 0)).toBe(9);
		expect(at('2^3^2', 0)).toBe(512);
		expect(at('-x^2', 3)).toBe(-9);
		expect(at('2^-1', 0)).toBe(0.5);
		expect(at('10 / 4 / 5', 0)).toBe(0.5);
		expect(at('x - 1 - 1', 5)).toBe(3);
	});
	it('multiply without a * sign', () => {
		expect(at('2x', 3)).toBe(6);
		expect(at('3(x + 1)', 1)).toBe(6);
		expect(at('(x + 1)(x - 1)', 3)).toBe(8);
		expect(at('2 sin(x)', Math.PI / 2)).toBeCloseTo(2);
		expect(at('2pi', 0)).toBeCloseTo(2 * Math.PI);
	});
	it('know functions and constants', () => {
		expect(at('sqrt(16) + abs(-2) + ln(e) + log(100)', 0)).toBeCloseTo(9);
		expect(at('max(x, 2) + min(x, 2) + pow(2, 3)', 5)).toBe(15);
		expect(at('cos(tau)', 0)).toBeCloseTo(1);
		expect(at('1e-3 * 1000 + .5', 0)).toBeCloseTo(1.5);
	});
	it('find the parameters, and skip "y =" or "f(x) ="', () => {
		const c = ok('y = a*sin(b*x) + c');
		expect(c.params).toEqual(['a', 'b', 'c']);
		expect(c.fn(Math.PI / 2, { a: 2, b: 1, c: 1 })).toBeCloseTo(3);
		expect(ok('f(x) = k x').params).toEqual(['k']);
		expect(ok('x^2 + pi').params).toEqual([]);
		expect(at('a x', 2, {})).toBeNaN(); // a parameter without a value
	});
	it('say what is wrong and where', () => {
		const err = (src: string) => {
			const r = compile(src);
			return isError(r) ? r : null;
		};
		expect(err('')?.message).toBe('empty');
		expect(err('(x + 1')).toMatchObject({ message: 'missing )' });
		expect(err('x +')).toMatchObject({ message: 'the expression ends too early', at: 3 });
		expect(err('sin x')).toMatchObject({ message: 'sin needs ( ): sin(x)', at: 0 });
		expect(err('x # 2')).toMatchObject({ message: 'unexpected "#"', at: 2 });
		expect(err('y = x )')).toMatchObject({ message: 'unexpected ")"', at: 6 });
		expect(err('max(1)')?.message).toContain('two values');
	});
});

describe('the view', () => {
	const s = { w: 800, h: 600 };
	const v = { cx: 1, cy: 2, ppu: 50 };
	it('turns plane points into pixels (y up) and back', () => {
		expect(toScreen(v, s, 1, 2)).toEqual([400, 300]);
		expect(toScreen(v, s, 2, 3)).toEqual([450, 250]);
		expect(toPlane(v, s, 450, 250)).toEqual([2, 3]);
		expect(bounds(v, s)).toEqual({ x0: -7, x1: 9, y0: -4, y1: 8 });
	});
	it('zooms around a pixel, which keeps its plane point', () => {
		const z = zoomAt(v, s, 100, 100, 2);
		expect(z.ppu).toBe(100);
		expect(toPlane(z, s, 100, 100)).toEqual(toPlane(v, s, 100, 100));
		expect(zoomAt(v, s, 0, 0, 1e9).ppu).toBe(20000);
	});
	it('pans with the pointer', () => {
		expect(panBy(v, 50, -100)).toEqual({ cx: 0, cy: 0, ppu: 50 });
	});
	it('picks grid steps of 1, 2 or 5 × 10^k, labelled without float noise', () => {
		expect(niceStep(60)).toBe(1);
		expect(niceStep(30)).toBe(2);
		expect(niceStep(15)).toBe(5);
		expect(niceStep(600)).toBe(0.1);
		expect(niceStep(0.6)).toBe(100);
		expect(label(0.1 + 0.2, 0.1)).toBe('0.3');
		expect(label(-0.0000001, 1)).toBe('0');
		expect(label(250, 50)).toBe('250');
	});
});

describe('linear maps', () => {
	const shear = { a: 1, b: 1, c: 0, d: 1 };
	it('send î and ĵ to the columns, and scale areas by the determinant', () => {
		expect(apply(shear, 1, 0)).toEqual([1, 0]);
		expect(apply(shear, 0, 1)).toEqual([1, 1]);
		expect(det(shear)).toBe(1);
		expect(det({ a: 2, b: 0, c: 0, d: 3 })).toBe(6);
		expect(det({ a: 1, b: 2, c: 0.5, d: 1 })).toBe(0);
	});
	it('animate from the identity to the map', () => {
		expect(lerpMat(shear, 0)).toEqual(IDENTITY);
		expect(lerpMat(shear, 1)).toEqual(shear);
		expect(lerpMat({ a: 3, b: 2, c: 0, d: 1 }, 0.5)).toEqual({ a: 2, b: 1, c: 0, d: 1 });
		expect([ease(0), ease(0.5), ease(1), ease(2)]).toEqual([0, 0.5, 1, 1]);
	});
	it('describe the determinant; presets say what they show', () => {
		expect(describeDet(0)).toContain('squashed');
		expect(describeDet(-1)).toContain('flipped');
		expect(describeDet(2)).toBe('areas × 2');
		const byName = Object.fromEntries(PRESETS.map((p) => [p.name, p.m]));
		expect(det(byName['Rotation 45°'])).toBeCloseTo(1);
		expect(det(byName['Reflection (y-axis)'])).toBe(-1);
		expect(det(byName['Projection onto x'])).toBe(0);
		expect(det(byName['Projection onto y = x'])).toBe(0);
		expect(apply(byName['Rotation 90°'], 1, 0)).toEqual([0, 1]);
	});
});
