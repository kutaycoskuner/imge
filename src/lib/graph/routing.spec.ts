// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-04
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// routing.spec.ts -- checks "avoid overlaps" routing (routing.ts): paths go around nodes, leave
// and enter their ports the right way, find a way back for backward links, keep links that
// share a gap apart (nudging), stay orthogonal; a dense graph routes completely and fast.
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';
import { routeLinks, simplify, straighten, roundedPath, CLEARANCE, type Box, type P, type RouteRequest } from './routing';

// does a segment run through a box's inside (touching its edge is fine)?
function crosses(a: P, b: P, box: Box, inset = 0.5): boolean {
	const l = box.left + inset;
	const r = box.right - inset;
	const t = box.top + inset;
	const bt = box.bottom - inset;
	if (a.y === b.y) return a.y > t && a.y < bt && Math.max(a.x, b.x) > l && Math.min(a.x, b.x) < r;
	return a.x > l && a.x < r && Math.max(a.y, b.y) > t && Math.min(a.y, b.y) < bt;
}
const segments = (pts: P[]) => pts.slice(1).map((b, i) => [pts[i], b] as const);
const orthogonal = (pts: P[]) => segments(pts).every(([a, b]) => a.x === b.x || a.y === b.y);
// a node 160 x 60 at (x, y): its ports at the middle of its left (in) and right (out) edges
const node = (x: number, y: number): Box => ({ left: x, right: x + 160, top: y, bottom: y + 60 });
const outPort = (b: Box): P => ({ x: b.right, y: (b.top + b.bottom) / 2 });
const inPort = (b: Box): P => ({ x: b.left, y: (b.top + b.bottom) / 2 });
const req = (id: string, a: Box, b: Box): RouteRequest => ({ id, from: outPort(a), to: inPort(b), stub: 24 });

describe('routing around nodes', () => {
	it('goes around a node in the way, leaving right and entering from the left', () => {
		const a = node(0, 0);
		const b = node(600, 0);
		const wall = node(280, -40); // straight in the way, taller than the others
		wall.bottom = 120;
		const path = routeLinks([a, b, wall], [req('l1', a, b)]).get('l1')!;
		expect(path).not.toBeNull();
		expect(path[0]).toEqual(outPort(a));
		expect(path[path.length - 1]).toEqual(inPort(b));
		expect(path[1].y).toBe(path[0].y); // first piece horizontal ...
		expect(path[1].x).toBeGreaterThan(path[0].x); // ... to the right
		const n = path.length;
		expect(path[n - 2].y).toBe(path[n - 1].y); // last piece horizontal ...
		expect(path[n - 2].x).toBeLessThan(path[n - 1].x); // ... entering from the left
		expect(orthogonal(path)).toBe(true);
		for (const box of [a, b, wall]) for (const [p, q] of segments(path)) expect(crosses(p, q, box)).toBe(false);
		// and it keeps the clearance from the wall
		for (const [p, q] of segments(path)) expect(crosses(p, q, { left: wall.left - CLEARANCE + 1, right: wall.right + CLEARANCE - 1, top: wall.top - CLEARANCE + 1, bottom: wall.bottom + CLEARANCE - 1 })).toBe(false);
	});
	it('finds a way back for a link whose target is left of its source (around both nodes)', () => {
		const a = node(400, 0);
		const b = node(0, 0);
		const path = routeLinks([a, b], [req('back', a, b)]).get('back')!;
		expect(path).not.toBeNull();
		for (const box of [a, b]) for (const [p, q] of segments(path)) expect(crosses(p, q, box)).toBe(false);
		expect(orthogonal(path)).toBe(true);
	});
	it('routes a self-loop around its own node', () => {
		const a = node(0, 0);
		const path = routeLinks([a], [req('self', a, a)]).get('self')!;
		expect(path).not.toBeNull();
		for (const [p, q] of segments(path)) expect(crosses(p, q, a)).toBe(false);
	});
});

describe('keeping links apart', () => {
	it('two links through one gap are spread apart, not drawn on top of each other', () => {
		// two sources on the left, two targets on the right, one gap between two walls
		const s1 = node(0, 0);
		const s2 = node(0, 200);
		const t1 = node(900, 0);
		const t2 = node(900, 200);
		const wallTop = { left: 420, right: 480, top: -300, bottom: 80 };
		const wallBottom = { left: 420, right: 480, top: 160, bottom: 600 };
		const routes = routeLinks([s1, s2, t1, t2, wallTop, wallBottom], [req('a', s1, t2), req('b', s2, t1)]);
		const a = routes.get('a')!;
		const b = routes.get('b')!;
		expect(a && b).toBeTruthy();
		// no stretch of one link lies on top of a stretch of the other
		const overlap = (p: readonly [P, P], q: readonly [P, P]) =>
			(p[0].x === p[1].x && q[0].x === q[1].x && p[0].x === q[0].x && Math.max(p[0].y, p[1].y) > Math.min(q[0].y, q[1].y) && Math.max(q[0].y, q[1].y) > Math.min(p[0].y, p[1].y)) ||
			(p[0].y === p[1].y && q[0].y === q[1].y && p[0].y === q[0].y && Math.max(p[0].x, p[1].x) > Math.min(q[0].x, q[1].x) && Math.max(q[0].x, q[1].x) > Math.min(p[0].x, p[1].x));
		for (const p of segments(a)) for (const q of segments(b)) expect(overlap(p, q)).toBe(false);
	});
	it('a dense graph: every link routed, none through a node, quickly', () => {
		const boxes: Box[] = [];
		for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) boxes.push(node(c * 300, r * 160));
		const links: RouteRequest[] = [];
		for (let k = 0; k < 60; k++) {
			const a = boxes[(k * 7) % boxes.length];
			const b = boxes[(k * 13 + 5) % boxes.length];
			if (a !== b) links.push(req(`l${k}`, a, b));
		}
		const t0 = performance.now();
		const routes = routeLinks(boxes, links);
		const ms = performance.now() - t0;
		const missing = links.filter((l) => !routes.get(l.id));
		expect(missing).toEqual([]);
		for (const l of links) {
			const path = routes.get(l.id)!;
			expect(orthogonal(path), l.id).toBe(true);
			for (const box of boxes) for (const [p, q] of segments(path)) expect(crosses(p, q, box), `${l.id} through a node`).toBe(false);
		}
		expect(ms).toBeLessThan(2000);
	});
});

describe('helpers', () => {
	it('simplify drops points in straight runs and repeats', () => {
		expect(simplify([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }])).toEqual([
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
			{ x: 10, y: 5 }
		]);
	});
	it('roundedPath rounds the corners only', () => {
		const d = roundedPath([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }]);
		expect(d).toBe('M 0 0 L 44 0 Q 50 0 50 6 L 50 50');
		expect(roundedPath([{ x: 0, y: 0 }, { x: 10, y: 0 }])).toBe('M 0 0 L 10 0');
	});
});

describe('no curls', () => {
	const pt = (x: number, y: number): P => ({ x, y });
	it('cuts out a bump when nothing stands in the way', () => {
		// right, up, right, down, right: out and back again over nothing
		const bump = [pt(0, 100), pt(30, 100), pt(30, 60), pt(90, 60), pt(90, 100), pt(200, 100), pt(230, 100)];
		expect(straighten(simplify(bump), [])).toEqual([pt(0, 100), pt(230, 100)]);
	});
	it('turns a hook (up, over and down) into over and down', () => {
		// the shape seen next to a port: out, up, right, then down past the start's line
		const hook = [pt(0, 260), pt(30, 260), pt(30, 195), pt(85, 195), pt(85, 500), pt(300, 500), pt(330, 500)];
		expect(straighten(hook, [])).toEqual([pt(0, 260), pt(85, 260), pt(85, 500), pt(330, 500)]);
	});
	it('keeps a detour that goes around a node', () => {
		const around = [pt(0, 100), pt(30, 100), pt(30, 60), pt(90, 60), pt(90, 100), pt(230, 100)];
		const node: Box = { left: 40, right: 80, top: 80, bottom: 120 };
		expect(straighten(around, [node])).toEqual(around);
	});
	it('never turns a route straight back on itself', () => {
		// a back link: right, down, left, down, right: the two horizontal runs share no line
		const back = [pt(0, 0), pt(30, 0), pt(30, 50), pt(-200, 50), pt(-200, 100), pt(-170, 100)];
		expect(straighten(back, [])).toEqual(back);
	});
	it('lets two links from one port share their first stretch instead of hooking apart', () => {
		const boxes: Box[] = [
			{ left: 0, right: 100, top: 200, bottom: 320 },
			{ left: 400, right: 500, top: 60, bottom: 160 },
			{ left: 400, right: 500, top: 440, bottom: 560 }
		];
		const r = routeLinks(boxes, [
			{ id: 'up', from: pt(100, 260), to: pt(400, 110), stub: 24 },
			{ id: 'down', from: pt(100, 260), to: pt(400, 500), stub: 24 }
		]);
		for (const id of ['up', 'down']) {
			const pts = r.get(id)!;
			expect(pts.length, id).toBe(4); // out, one turn, in: right, up / down, right
			expect(pts[1].y).toBe(260);
		}
	});
	it('routes a link straight across a bundle of others instead of stepping over it', () => {
		// five links running down a corridor right next to a port; a sixth leaves that port to the right
		const boxes: Box[] = [
			{ left: 0, right: 100, top: 0, bottom: 300 },
			{ left: 400, right: 500, top: 100, bottom: 200 },
			{ left: 150, right: 250, top: -400, bottom: -300 },
			{ left: 150, right: 250, top: 700, bottom: 800 }
		];
		const down = Array.from({ length: 5 }, (_, k): RouteRequest => ({ id: `d${k}`, from: pt(250, -390 + k * 15), to: pt(150, 710 + k * 15), stub: 24 }));
		const across: RouteRequest = { id: 'x', from: pt(100, 150), to: pt(400, 150), stub: 24 };
		const r = routeLinks(boxes, [...down, across]);
		expect(r.get('x')).toEqual([pt(100, 150), pt(400, 150)]);
	});
});
