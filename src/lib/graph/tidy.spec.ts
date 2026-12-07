// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-04
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// tidy.spec.ts -- checks the tidy layout (tidy.ts): the "Zugang" part of a database schema
// comes out the way it was arranged by hand (the tables holding a key on the left, the table
// they point to on the right, level with them); no two nodes overlap, not even in groups;
// groups keep their children inside and don't overlap each other; a crossing that can be
// undone is; top-to-bottom graphs flow down; cycles and loops of groups don't hang it; the
// graph's corner stays put; isotonic regression and packing on their own.
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';
import { tidyLayout, isotonic, pack, layered } from './tidy';
import { groupFrames, type Sizes, type Rect } from './groups';
import { withPositions } from './gravity';
import type { Graph, GraphNode, Link } from './types';

const node = (id: string, x = 0, y = 0, type = 'basic'): GraphNode => ({ id, type, typeVersion: 1, position: { x, y }, ports: [], content: { name: id } });
const group = (id: string, children: string[]): GraphNode => ({ ...node(id, 0, 0, 'group'), content: { name: id, children } });
let n = 0;
const link = (a: string, b: string): Link =>
	({ id: `l${n++}`, type: 'basic', shape: 'line', arrow: 'none', line: 'solid', mark: 'arrow', route: 'above', source: { node: a, port: 'o1' }, target: { node: b, port: 'i1' } }) as Link;
const G = (nodes: GraphNode[], links: Link[], direction = 'left-to-right'): Graph =>
	({ metadata: { format: 'imge-graph', version: 7, direction }, data: { nodes, links } }) as Graph;

// rects (y up) of the laid-out graph, groups by their frames
function rects(g: Graph, sizes: Sizes): Record<string, Rect> {
	const laid = withPositions(g, tidyLayout(g, sizes));
	const frames = groupFrames(laid, sizes);
	const out: Record<string, Rect> = {};
	for (const v of laid.data.nodes) out[v.id] = frames[v.id] ?? { x: v.position.x, y: v.position.y, w: sizes[v.id].w, h: sizes[v.id].h };
	return out;
}
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y - a.h < b.y && b.y - b.h < a.y;
const inside = (a: Rect, b: Rect) => a.x >= b.x && a.x + a.w <= b.x + b.w && a.y <= b.y && a.y - a.h >= b.y - b.h;
const centre = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y - r.h / 2 });
// whether the straight line a-b passes through rect r (sampled)
const through = (a: Rect, b: Rect, r: Rect) => {
	const p = centre(a);
	const q = centre(b);
	for (let t = 0.02; t < 0.98; t += 0.01) {
		const x = p.x + (q.x - p.x) * t;
		const y = p.y + (q.y - p.y) * t;
		if (x > r.x && x < r.x + r.w && y < r.y && y > r.y - r.h) return true;
	}
	return false;
};
// straight centre-to-centre links that cross each other
function crossings(g: Graph, r: Record<string, Rect>): number {
	const segs = g.data.links.map((l) => [centre(r[l.source.node]), centre(r[l.target.node])]);
	const side = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
	let c = 0;
	for (let i = 0; i < segs.length; i++)
		for (let j = i + 1; j < segs.length; j++) {
			const [a, b] = segs[i];
			const [p, q] = segs[j];
			if (side(a, b, p) * side(a, b, q) < 0 && side(p, q, a) * side(p, q, b) < 0) c++;
		}
	return c;
}
const sizesOf = (g: Graph, f: (id: string) => { w: number; h: number } = () => ({ w: 180, h: 90 })): Sizes =>
	Object.fromEntries(g.data.nodes.map((v) => [v.id, f(v.id)]));

describe('the Zugang tables', () => {
	// arranged by hand: audit_events, api_tokens and users_roles on the left pointing to users;
	// users_roles also points to roles, which sits under users
	const tables = ['users', 'audit_events', 'api_tokens', 'users_roles', 'roles'];
	const g = G(
		tables.map((t, i) => node(t, i * 50, -i * 40)), // all in a heap
		[link('audit_events', 'users'), link('api_tokens', 'users'), link('users_roles', 'users'), link('users_roles', 'roles')]
	);
	const sizes = sizesOf(g, (id) => ({ w: 200, h: id === 'users' ? 220 : 120 }));
	const r = rects(g, sizes);

	it('puts the tables with keys on the left, the ones they point to on the right', () => {
		for (const t of ['audit_events', 'api_tokens', 'users_roles']) {
			expect(r[t].x + r[t].w).toBeLessThan(r.users.x);
			expect(r[t].x + r[t].w).toBeLessThan(r.roles.x);
		}
		expect(r.roles.x).toBe(r.users.x); // one column
	});
	it('keeps users level with the tables pointing to it', () => {
		const ys = ['audit_events', 'api_tokens', 'users_roles'].map((t) => centre(r[t]).y);
		expect(centre(r.users).y).toBeLessThanOrEqual(Math.max(...ys));
		expect(centre(r.users).y).toBeGreaterThanOrEqual(Math.min(...ys));
	});
	it('has no overlaps, no crossings and no link through a table', () => {
		for (const a of tables) for (const b of tables) if (a < b) expect(overlap(r[a], r[b]), `${a} / ${b}`).toBe(false);
		expect(crossings(g, r)).toBe(0);
		for (const l of g.data.links)
			for (const t of tables) if (t !== l.source.node && t !== l.target.node) expect(through(r[l.source.node], r[l.target.node], r[t]), `${l.source.node}→${l.target.node} through ${t}`).toBe(false);
	});
});

describe('layout', () => {
	it('undoes a crossing', () => {
		// a over b, c over d, but a→d and b→c: crossing as placed
		const g = G([node('a', 0, 0), node('b', 0, -200), node('c', 400, 0), node('d', 400, -200)], [link('a', 'd'), link('b', 'c')]);
		expect(crossings(g, rects(g, sizesOf(g)))).toBe(0);
	});

	it('keeps groups apart, their children inside, and nothing overlapping', () => {
		const ids = (p: string, k: number) => Array.from({ length: k }, (_, i) => `${p}${i}`);
		const A = ids('a', 6);
		const B = ids('b', 5);
		const C = ids('c', 4);
		const loose = ids('x', 3);
		const all = [...A, ...B, ...C, ...loose];
		const links: Link[] = [];
		let seed = 7;
		const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
		for (let i = 0; i < 30; i++) {
			const a = all[Math.floor(rnd() * all.length)];
			const b = all[Math.floor(rnd() * all.length)];
			if (a !== b) links.push(link(a, b));
		}
		const g = G([...all.map((id) => node(id, rnd() * 600, -rnd() * 600)), group('GA', A), group('GB', B), group('GC', [...C, 'GA'])], links);
		const sizes = sizesOf(g, (id) => ({ w: 120 + (id.charCodeAt(1) % 3) * 40, h: 60 + (id.charCodeAt(0) % 4) * 30 }));
		const r = rects(g, sizes);
		for (const a of all) for (const b of all) if (a < b) expect(overlap(r[a], r[b]), `${a} / ${b}`).toBe(false);
		for (const a of A) expect(inside(r[a], r.GA)).toBe(true);
		for (const b of B) expect(inside(r[b], r.GB)).toBe(true);
		for (const c of [...C, ...A]) expect(inside(r[c], r.GC)).toBe(true);
		expect(inside(r.GA, r.GC)).toBe(true);
		expect(overlap(r.GB, r.GC)).toBe(false);
		for (const x of [...B, ...loose]) expect(overlap(r[x], r.GC)).toBe(false);
		for (const x of [...A, ...C, ...loose]) expect(overlap(r[x], r.GB)).toBe(false);
	});

	it('flows down in a top-to-bottom graph', () => {
		const g = G([node('a'), node('b'), node('c')], [link('a', 'b'), link('b', 'c')], 'top-to-bottom');
		const r = rects(g, sizesOf(g));
		expect(r.a.y - r.a.h).toBeGreaterThan(r.b.y);
		expect(r.b.y - r.b.h).toBeGreaterThan(r.c.y);
		expect(r.a.x).toBe(r.c.x);
	});

	it('lays out cycles, self-loops and a loop of groups', () => {
		const g = G([node('a'), node('b'), node('c'), group('g1', ['a', 'g2']), group('g2', ['b', 'g1'])], [link('a', 'b'), link('b', 'c'), link('c', 'a'), link('a', 'a')]);
		const p = tidyLayout(g, sizesOf(g));
		expect(Object.keys(p).sort()).toEqual(['a', 'b', 'c', 'g1', 'g2']);
		for (const v of Object.values(p)) expect(Number.isFinite(v.x) && Number.isFinite(v.y)).toBe(true);
	});

	it("keeps the graph's top-left corner", () => {
		const g = G([node('a', 100, 50), node('b', 400, -300), node('c', 250, 0)], [link('a', 'b')]);
		const p = tidyLayout(g, sizesOf(g));
		expect(Math.min(...Object.values(p).map((v) => v.x))).toBe(100);
		expect(Math.max(...Object.values(p).map((v) => v.y))).toBe(50);
	});

	it('is quick for a big graph', () => {
		const ids = Array.from({ length: 300 }, (_, i) => `n${i}`);
		const links: Link[] = [];
		let seed = 3;
		const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
		for (let i = 1; i < ids.length; i++) links.push(link(ids[Math.floor(rnd() * i)], ids[i]));
		for (let i = 0; i < 150; i++) links.push(link(ids[Math.floor(rnd() * 300)], ids[Math.floor(rnd() * 300)]));
		const g = G(ids.map((id) => node(id, rnd() * 2000, -rnd() * 2000)), links);
		const t = performance.now();
		tidyLayout(g, sizesOf(g));
		expect(performance.now() - t).toBeLessThan(3000);
	});
});

describe('parts', () => {
	it('isotonic: the closest non-decreasing sequence', () => {
		expect(isotonic([1, 3, 2, 4], [1, 1, 1, 1])).toEqual([1, 2.5, 2.5, 4]);
		expect(isotonic([5, 1], [3, 1])).toEqual([4, 4]);
		expect(isotonic([0, 1, 2], [1, 1, 1])).toEqual([0, 1, 2]);
	});
	it('pack: rows, nothing overlapping', () => {
		const blocks = [100, 80, 60, 40, 200].map((s) => ({ w: s, h: s }));
		const { at } = pack(blocks);
		const r = blocks.map((b, i) => ({ x: at[i].x, y: -at[i].y, w: b.w, h: b.h }));
		for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) expect(overlap(r[i], r[j])).toBe(false);
	});
	it('layered: a long link keeps a lane free between the nodes it passes', () => {
		// a→b→c→d and a→d: the long link passes the layers of b and c next to them
		const b = layered(['a', 'b', 'c', 'd'].map((id) => ({ id, w: 100, h: 60 })), [['a', 'b'], ['b', 'c'], ['c', 'd'], ['a', 'd']]);
		expect(b.place.get('b')!.x).toBeGreaterThan(b.place.get('a')!.x);
		expect(b.place.get('d')!.x).toBeGreaterThan(b.place.get('c')!.x);
	});
});
