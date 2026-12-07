// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-04
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// routing.ts -- "avoid overlaps" link routing for the graph editor (a display mode,
// GraphLinks.svelte), pure: every link becomes an orthogonal path that goes around the nodes
// and keeps clear of the other links where it reasonably can.
//
// Coordinates are the links layer's "flow space" (GraphLinks): links leave their source to the
// right (+x) and enter their target from the left; top-to-bottom graphs are swapped before and
// after, as for every other shape. y grows downwards.
//
// The algorithm:
//   1. Obstacles: every node box (groups excluded: they are background), grown by CLEARANCE.
//   2. Each link starts with a straight stub out of its source and ends with one into its
//      target, long enough for the end's mark and label (`stub`).
//   3. A grid: the x of every obstacle's left / right edge and of every stub end, the same in
//      y (a Hanan grid), plus the lines halfway between neighbouring ones (so links run in the
//      middle of the gaps between nodes). Points and segments inside an obstacle are blocked.
//   4. Links are routed one by one (shortest first) with A* over (grid point, heading: right,
//      left, down or up): cost = length + BEND per turn + OVERLAP_COST per px of a segment
//      another link already uses + CROSS_COST per crossing of another link; never straight back
//      the way it came. Bends cost the most: a link rather shares a corridor or crosses another
//      than takes a detour with extra turns (a U-shaped hook costs two bends), so routes stay
//      calm: few turns, no curls. Links leaving the same port (or entering the same one) share
//      their stretches and cross each other for free: they fan out from one point.
//   5. Straightening (`straighten`): from each corner straight across to a later piece of the
//      route on the same line, when no obstacle stands between and the way is shorter: bumps
//      (out and back over other links) and hooks are cut out, whatever made the search take them.
//   6. Nudging: links that still run on the same line, overlapping, are spread a few px apart
//      (never further than the clearance allows), so every link stays traceable. The pieces at
//      the ports are kept where they are (marks and end labels sit there), and a piece isn't
//      moved where that would turn a short piece next to it around (that would draw a hook).
// A link no path is found for (shut in, e.g. inside overlapping nodes) gets null: the caller
// draws it the usual way.
// Details: docs/graph-layout-algorithms.md, docs/graph-editing.md#avoid-overlaps
// -----------------------------------------------------------------------------------------

export interface P {
	x: number;
	y: number;
}

/** A node's box in flow space (y down). */
export interface Box {
	left: number;
	right: number;
	top: number;
	bottom: number;
}

/** One link to route: its port points and how long its straight ends must be. */
export interface RouteRequest {
	id: string;
	from: P; // the source port (the link leaves it to the right)
	to: P; // the target port (entered from the left)
	stub: number; // straight piece at both ends (px): the end's mark and label lie on it
}

/** Distance kept between links and the nodes (px). */
export const CLEARANCE = 12;
/** Cost of one bend, in px of length. */
export const BEND = 44;
/** Extra cost per px of a segment another link already uses. */
export const OVERLAP_COST = 1.5;
/** Extra cost of crossing another link. */
export const CROSS_COST = 8;
/** Space between links spread apart on a shared line (px). */
export const NUDGE_STEP = 6;
/** The shortest a piece may get from nudging (px): room for its rounded corners. */
const MIN_PIECE = 12;

const H = 1; // axes on the grid (what a point is passed along)
const V = 2;
// headings in the search: 0 none yet, then right, left, down, up
const STEPS: [number, number, number][] = [
	[1, 0, 1],
	[-1, 0, 2],
	[0, 1, 3],
	[0, -1, 4]
];
const BACK = [0, 2, 1, 4, 3]; // the opposite heading
const HEADINGS = 5;

const uniqueSorted = (values: number[]): number[] => [...new Set(values.map((v) => Math.round(v * 2) / 2))].sort((a, b) => a - b);

// the first index whose value is >= x (binary search)
function lowerBound(a: number[], x: number): number {
	let lo = 0;
	let hi = a.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (a[mid] < x) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

// a small binary min-heap of [cost, state]
class Heap {
	private items: [number, number][] = [];
	get size(): number {
		return this.items.length;
	}
	push(cost: number, state: number): void {
		const a = this.items;
		a.push([cost, state]);
		let i = a.length - 1;
		while (i > 0) {
			const p = (i - 1) >> 1;
			if (a[p][0] <= a[i][0]) break;
			[a[p], a[i]] = [a[i], a[p]];
			i = p;
		}
	}
	pop(): [number, number] {
		const a = this.items;
		const top = a[0];
		const last = a.pop()!;
		if (a.length) {
			a[0] = last;
			let i = 0;
			for (;;) {
				const l = 2 * i + 1;
				const r = l + 1;
				let m = i;
				if (l < a.length && a[l][0] < a[m][0]) m = l;
				if (r < a.length && a[r][0] < a[m][0]) m = r;
				if (m === i) break;
				[a[m], a[i]] = [a[i], a[m]];
				i = m;
			}
		}
		return top;
	}
}

/**
 * Routes every link around the nodes and, where it reasonably can, around the other links.
 *
 * Args:
 *     boxes: the nodes' boxes (flow space), groups left out.
 *     links: the links, with their port points and stub lengths.
 *
 * Returns:
 *     Each link's path (from its source port to its target port, corners only), or null for a
 *     link no path was found for.
 */
export function routeLinks(boxes: Box[], links: RouteRequest[]): Map<string, P[] | null> {
	const result = new Map<string, P[] | null>();
	if (!links.length) return result;
	// grown by the clearance and rounded outwards to the grid's half pixels, so each edge is a
	// grid line exactly and an obstacle is never smaller than it should be
	const out = (v: number) => Math.floor(v * 2) / 2;
	const up = (v: number) => Math.ceil(v * 2) / 2;
	const grown = boxes.map((b) => ({ left: out(b.left - CLEARANCE), right: up(b.right + CLEARANCE), top: out(b.top - CLEARANCE), bottom: up(b.bottom + CLEARANCE) }));

	// 3. the grid: obstacle edges, stub ends, and the lines halfway between them
	const ends = links.map((l) => ({ s: { x: l.from.x + l.stub, y: l.from.y }, t: { x: l.to.x - l.stub, y: l.to.y } }));
	// beyond each stub end too (a link going back must reach its target's stub from the left,
	// and may first need to go further right than its own), and a frame around everything, so a
	// link can always go around the whole graph
	const frame = {
		left: Math.min(...grown.map((b) => b.left), ...ends.map((e) => e.t.x)) - 2 * CLEARANCE,
		right: Math.max(...grown.map((b) => b.right), ...ends.map((e) => e.s.x)) + 2 * CLEARANCE,
		top: Math.min(...grown.map((b) => b.top), ...ends.map((e) => Math.min(e.s.y, e.t.y))) - 2 * CLEARANCE,
		bottom: Math.max(...grown.map((b) => b.bottom), ...ends.map((e) => Math.max(e.s.y, e.t.y))) + 2 * CLEARANCE
	};
	const baseX = uniqueSorted([
		...grown.flatMap((b) => [b.left, b.right]),
		...ends.flatMap((e) => [e.s.x, e.t.x, e.s.x + CLEARANCE, e.t.x - CLEARANCE]),
		frame.left,
		frame.right
	]);
	const baseY = uniqueSorted([...grown.flatMap((b) => [b.top, b.bottom]), ...ends.flatMap((e) => [e.s.y, e.t.y]), frame.top, frame.bottom]);
	const withMid = (a: number[]) => uniqueSorted([...a, ...a.slice(1).map((v, i) => (v + a[i]) / 2)]);
	const xs = withMid(baseX);
	const ys = withMid(baseY);
	const W = xs.length;
	const Hn = ys.length;
	const at = (i: number, j: number) => j * W + i;

	// blocked points (strictly inside an obstacle) and segments (running through one)
	const blocked = new Uint8Array(W * Hn);
	const blockedH = new Uint8Array(W * Hn); // segment (i, j) -> (i + 1, j)
	const blockedV = new Uint8Array(W * Hn); // segment (i, j) -> (i, j + 1)
	for (const b of grown) {
		const i0 = lowerBound(xs, b.left);
		const i1 = lowerBound(xs, b.right); // xs[i1] === right (edges are grid lines)
		const j1 = lowerBound(ys, b.bottom);
		const j0 = lowerBound(ys, b.top);
		for (let j = j0; j < Hn && ys[j] <= b.bottom; j++) {
			const yInside = ys[j] > b.top && ys[j] < b.bottom;
			for (let i = i0; i < W && xs[i] <= b.right; i++) {
				const xInside = xs[i] > b.left && xs[i] < b.right;
				if (xInside && yInside) blocked[at(i, j)] = 1;
				// a horizontal segment starting here runs inside the box when its y is inside and
				// it lies within the box's x span
				if (yInside && i < i1 && xs[i] >= b.left) blockedH[at(i, j)] = 1;
				if (xInside && j < j1 && ys[j] >= b.top) blockedV[at(i, j)] = 1;
			}
		}
	}

	// what earlier routes use: segments (for overlaps) and points with their direction (crossings)
	const usedH = new Uint16Array(W * Hn);
	const usedV = new Uint16Array(W * Hn);
	const usedAt = new Uint8Array(W * Hn); // bit H / V: a route passes this point that way
	// the same per port: links leaving the same port (or entering the same one) may share a
	// stretch for free and cross freely there: they fan out from one point (fan in to one)
	const portSegs = new Map<string, Map<number, number>>(); // port -> segment key -> links
	const portPoints = new Map<string, Set<number>>(); // port -> points its links pass
	const sourceKey = (l: RouteRequest) => `s${l.from.x},${l.from.y}`;
	const targetKey = (l: RouteRequest) => `t${l.to.x},${l.to.y}`;
	let siblings: Map<number, number>[] = []; // the current link's two ports' maps
	let siblingPoints: Set<number>[] = [];
	const segKey = (index: number, horizontal: boolean) => index * 2 + (horizontal ? 0 : 1);

	// the search's tables, shared by every link's search (reset where they were touched)
	const states = W * Hn * HEADINGS;
	const best = new Float64Array(states).fill(Infinity);
	const prev = new Int32Array(states).fill(-1);
	const touched: number[] = [];

	// 4. route, shortest first
	const order = links
		.map((l, k) => ({ l, k, est: Math.abs(ends[k].t.x - ends[k].s.x) + Math.abs(ends[k].t.y - ends[k].s.y) }))
		.sort((a, b) => a.est - b.est);
	const gridPaths = new Map<string, number[]>(); // link id -> grid point indices
	for (const { l, k } of order) {
		const si = lowerBound(xs, Math.round(ends[k].s.x * 2) / 2);
		const sj = lowerBound(ys, Math.round(ends[k].s.y * 2) / 2);
		const ti = lowerBound(xs, Math.round(ends[k].t.x * 2) / 2);
		const tj = lowerBound(ys, Math.round(ends[k].t.y * 2) / 2);
		const keys = [sourceKey(l), targetKey(l)];
		for (const key of keys) {
			if (!portSegs.has(key)) portSegs.set(key, new Map());
			if (!portPoints.has(key)) portPoints.set(key, new Set());
		}
		siblings = keys.map((key) => portSegs.get(key)!);
		siblingPoints = keys.map((key) => portPoints.get(key)!);
		const path = search(si, sj, ti, tj);
		if (!path) {
			result.set(l.id, null);
			continue;
		}
		gridPaths.set(l.id, path);
		// mark it used
		const mark = (seg: number, point: number[]) => {
			for (const m of siblings) m.set(seg, (m.get(seg) ?? 0) + 1);
			for (const set of siblingPoints) point.forEach((q) => set.add(q));
		};
		for (let n = 1; n < path.length; n++) {
			const a = path[n - 1];
			const b = path[n];
			const [ia, ja] = [a % W, Math.floor(a / W)];
			const [ib, jb] = [b % W, Math.floor(b / W)];
			if (ja === jb) {
				const index = at(Math.min(ia, ib), ja);
				usedH[index]++;
				usedAt[a] |= H;
				usedAt[b] |= H;
				mark(segKey(index, true), [a, b]);
			} else {
				const index = at(ia, Math.min(ja, jb));
				usedV[index]++;
				usedAt[a] |= V;
				usedAt[b] |= V;
				mark(segKey(index, false), [a, b]);
			}
		}
	}

	// A* over (point, direction); the start may leave only to the right of the source stub's end
	// and the end must be reached moving right (into the target's stub)
	function search(si: number, sj: number, ti: number, tj: number): number[] | null {
		for (const s of touched) {
			best[s] = Infinity;
			prev[s] = -1;
		}
		touched.length = 0;
		const start = at(si, sj);
		const goal = at(ti, tj);
		const heap = new Heap();
		const s0 = start * HEADINGS; // heading 0: none yet
		best[s0] = 0;
		touched.push(s0);
		heap.push(Math.abs(xs[ti] - xs[si]) + Math.abs(ys[tj] - ys[sj]), s0);
		let found = -1;
		let guard = 0;
		while (heap.size && guard++ < 400000) {
			const [, state] = heap.pop();
			const point = Math.floor(state / HEADINGS);
			const dir = state % HEADINGS;
			const g = best[state];
			if (point === goal && dir === 1) {
				found = state;
				break;
			}
			const i = point % W;
			const j = Math.floor(point / W);
			// four neighbours, never straight back
			for (const [di, dj, nd] of STEPS) {
				if (dir && nd === BACK[dir]) continue;
				const ni = i + di;
				const nj = j + dj;
				if (ni < 0 || nj < 0 || ni >= W || nj >= Hn) continue;
				const np = at(ni, nj);
				const horizontal = dj === 0;
				// leaving the start: only along the stub's direction (right); arriving at the goal:
				// only moving right (the target's stub goes on to the right)
				if (point === start && !(di === 1)) continue;
				if (np === goal && !(di === 1)) continue;
				if (blocked[np] && np !== goal) continue;
				if (horizontal ? blockedH[at(Math.min(i, ni), j)] : blockedV[at(i, Math.min(j, nj))]) continue;
				const len = horizontal ? Math.abs(xs[ni] - xs[i]) : Math.abs(ys[nj] - ys[j]);
				const axis = horizontal ? H : V;
				let cost = len;
				if (dir && dir !== nd) cost += BEND;
				const index = horizontal ? at(Math.min(i, ni), j) : at(i, Math.min(j, nj));
				let used = horizontal ? usedH[index] : usedV[index];
				if (used) {
					// links from the same port or into the same one share for free
					const seg = segKey(index, horizontal);
					used -= Math.min(used, siblings.reduce((sum, m) => sum + (m.get(seg) ?? 0), 0));
					if (used) cost += len * OVERLAP_COST * used;
				}
				const other = horizontal ? V : H;
				if (usedAt[np] & other && !(usedAt[np] & axis) && !siblingPoints.some((set) => set.has(np))) cost += CROSS_COST;
				const ns = np * HEADINGS + nd;
				const ng = g + cost;
				if (ng < best[ns]) {
					if (best[ns] === Infinity) touched.push(ns);
					best[ns] = ng;
					prev[ns] = state;
					heap.push(ng + Math.abs(xs[ti] - xs[ni]) + Math.abs(ys[tj] - ys[nj]), ns);
				}
			}
		}
		if (found < 0) return null;
		const out: number[] = [];
		for (let s = found; s >= 0; s = prev[s]) out.push(Math.floor(s / HEADINGS));
		return out.reverse();
	}

	// grid paths -> points, the stubs added, straight runs merged
	const polylines = new Map<string, P[]>();
	for (const [k, l] of links.entries()) {
		const path = gridPaths.get(l.id);
		if (!path) continue;
		const pts: P[] = [l.from, ...path.map((p) => ({ x: xs[p % W], y: ys[Math.floor(p / W)] })), l.to];
		// the stub ends snap to the grid exactly (they are grid lines); keep the ports' own y
		pts[1] = { x: ends[k].s.x, y: l.from.y };
		pts[pts.length - 2] = { x: ends[k].t.x, y: l.to.y };
		polylines.set(l.id, straighten(simplify(pts), grown));
	}

	// 5. nudging: spread links running on the same line apart (not the pieces at the ports)
	nudge(polylines, 'x');
	nudge(polylines, 'y');
	for (const l of links) if (polylines.has(l.id)) result.set(l.id, polylines.get(l.id)!);
	return result;
}

/** Drops points in the middle of straight runs (and repeated points). */
export function simplify(pts: P[]): P[] {
	const out: P[] = [];
	for (const p of pts) {
		const last = out[out.length - 1];
		if (last && last.x === p.x && last.y === p.y) continue;
		if (out.length >= 2) {
			const a = out[out.length - 2];
			const b = last;
			if ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y)) {
				out[out.length - 1] = p;
				continue;
			}
		}
		out.push(p);
	}
	return out;
}

/**
 * Cuts out detours: from each corner of a route, straight across to a later piece of it that
 * lies on the same line (a corner, or a point where a later piece crosses that line) when
 * nothing stands between them and the way is shorter. So a link never steps out and back (a
 * bump over other links) or hooks around (up, over and down instead of over and down), whatever
 * made the search choose it. The pieces at the ports stay; a cut never turns the route straight
 * back on itself.
 *
 * Args:
 *     pts: the route (orthogonal, simplified): port, stub end, ..., stub end, port.
 *     obstacles: the nodes' boxes grown by the clearance.
 */
export function straighten(pts: P[], obstacles: Box[]): P[] {
	const heading = (a: P, b: P) => (a.x === b.x ? (b.y > a.y ? 'D' : 'U') : b.x > a.x ? 'R' : 'L');
	const back: Record<string, string> = { R: 'L', L: 'R', D: 'U', U: 'D' };
	const free = (a: P, b: P) =>
		obstacles.every((o) =>
			a.y === b.y
				? !(a.y > o.top && a.y < o.bottom && Math.max(a.x, b.x) > o.left && Math.min(a.x, b.x) < o.right)
				: !(a.x > o.left && a.x < o.right && Math.max(a.y, b.y) > o.top && Math.min(a.y, b.y) < o.bottom)
		);
	const length = (q: P[]) => q.slice(1).reduce((s, p, k) => s + Math.abs(p.x - q[k].x) + Math.abs(p.y - q[k].y), 0);
	const between = (v: number, a: number, b: number) => v >= Math.min(a, b) && v <= Math.max(a, b);
	let out = pts;
	for (let changed = true, guard = 0; changed && guard < 60; guard++) {
		changed = false;
		search: for (let i = 1; i < out.length - 3; i++) {
			const a = out[i];
			const into = heading(out[i - 1], a);
			// later pieces j -> j + 1, the target's stub (the last piece) left out; farthest first
			for (let j = out.length - 3; j >= i + 1; j--) {
				const b = out[j];
				const e = out[j + 1];
				// where this piece meets a's horizontal or vertical line
				const meets: P[] = [];
				if (b.x === e.x && between(a.y, b.y, e.y)) meets.push({ x: b.x, y: a.y });
				if (b.y === e.y && between(a.x, b.x, e.x)) meets.push({ x: a.x, y: b.y });
				for (const c of meets) {
					if (c.x === a.x && c.y === a.y) continue;
					const h = heading(a, c);
					if (h === back[into]) continue;
					const next = c.x === e.x && c.y === e.y ? out[j + 2] : e;
					if (heading(c, next) === back[h]) continue;
					if (!free(a, c)) continue;
					const cut = simplify([...out.slice(0, i + 1), c, ...out.slice(j + 1)]);
					if (length(cut) >= length(out) - 0.5) continue;
					out = cut;
					changed = true;
					break search;
				}
			}
		}
	}
	return out;
}

// spreads segments that run on the same line (vertical ones: same x, `axis` 'x'; horizontal:
// same y) and overlap, so each link stays traceable; segments touching a port stay put
function nudge(paths: Map<string, P[]>, axis: 'x' | 'y'): void {
	type Seg = { id: string; i: number; at: number; lo: number; hi: number };
	const segs: Seg[] = [];
	for (const [id, pts] of paths) {
		for (let i = 1; i < pts.length; i++) {
			if (i === 1 || i === pts.length - 1) continue; // touches a port
			const a = pts[i - 1];
			const b = pts[i];
			const along = axis === 'x' ? a.x === b.x && a.y !== b.y : a.y === b.y && a.x !== b.x;
			if (!along) continue;
			const at = axis === 'x' ? a.x : a.y;
			const [lo, hi] = axis === 'x' ? [Math.min(a.y, b.y), Math.max(a.y, b.y)] : [Math.min(a.x, b.x), Math.max(a.x, b.x)];
			segs.push({ id, i, at, lo, hi });
		}
	}
	// group by line, then into clusters of overlapping segments
	const byLine = new Map<number, Seg[]>();
	for (const s of segs) byLine.set(s.at, [...(byLine.get(s.at) ?? []), s]);
	for (const line of byLine.values()) {
		line.sort((a, b) => a.lo - b.lo);
		let cluster: Seg[] = [];
		let reach = -Infinity;
		const flush = () => {
			const ids = new Set(cluster.map((s) => s.id));
			if (ids.size > 1) spread(cluster);
			cluster = [];
		};
		for (const s of line) {
			if (s.lo >= reach) flush();
			cluster.push(s);
			reach = Math.max(reach, s.hi);
		}
		flush();
	}
	function spread(cluster: Seg[]): void {
		// one offset per link (a link's own segments on this line move together), in a stable order
		const ids = [...new Set(cluster.map((s) => s.id))].sort();
		const n = ids.length;
		const step = Math.min(NUDGE_STEP, (2 * CLEARANCE - 4) / (n - 1));
		ids.forEach((id, k) => {
			const off = (k - (n - 1) / 2) * step;
			if (!off) return;
			const pts = paths.get(id)!;
			// the pieces before and after each moved one get longer or shorter by `off`: none may
			// turn around or get too short for its corner (that would draw a little hook)
			const coord = (q: P) => (axis === 'x' ? q.x : q.y);
			const keeps = (from: P, to: P, moved: 'from' | 'to') => {
				const was = coord(to) - coord(from);
				const now = was + (moved === 'to' ? off : -off);
				return Math.sign(now) === Math.sign(was) && Math.abs(now) >= MIN_PIECE;
			};
			for (const s of cluster) {
				if (s.id !== id) continue;
				if (!keeps(pts[s.i - 2], pts[s.i - 1], 'to') || (s.i + 1 < pts.length && !keeps(pts[s.i], pts[s.i + 1], 'from'))) return;
			}
			for (const s of cluster) {
				if (s.id !== id) continue;
				const a = pts[s.i - 1];
				const b = pts[s.i];
				if (axis === 'x') {
					pts[s.i - 1] = { ...a, x: a.x + off };
					pts[s.i] = { ...b, x: b.x + off };
				} else {
					pts[s.i - 1] = { ...a, y: a.y + off };
					pts[s.i] = { ...b, y: b.y + off };
				}
			}
		});
	}
}

/**
 * An orthogonal path as SVG path data with softly rounded corners (radius up to `radius`, never
 * more than half of either segment), in the coordinates `map` gives each point.
 */
export function roundedPath(pts: P[], map: (p: P) => P = (p) => p, radius = 6): string {
	if (pts.length < 2) return '';
	const q = pts.map(map);
	let d = `M ${q[0].x} ${q[0].y}`;
	for (let i = 1; i < q.length - 1; i++) {
		const a = q[i - 1];
		const b = q[i];
		const c = q[i + 1];
		const lin = Math.hypot(b.x - a.x, b.y - a.y);
		const lout = Math.hypot(c.x - b.x, c.y - b.y);
		const r = Math.min(radius, lin / 2, lout / 2);
		if (r < 0.5 || !lin || !lout) {
			d += ` L ${b.x} ${b.y}`;
			continue;
		}
		const p1 = { x: b.x - ((b.x - a.x) / lin) * r, y: b.y - ((b.y - a.y) / lin) * r };
		const p2 = { x: b.x + ((c.x - b.x) / lout) * r, y: b.y + ((c.y - b.y) / lout) * r };
		d += ` L ${p1.x} ${p1.y} Q ${b.x} ${b.y} ${p2.x} ${p2.y}`;
	}
	const last = q[q.length - 1];
	return d + ` L ${last.x} ${last.y}`;
}
