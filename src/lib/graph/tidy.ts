// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-04
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// tidy.ts -- the tidy layout augmentation's layout (augmentations.ts), pure: places every
// node so links read along the graph's direction, cross each other as little as possible and
// never run through a node. A layered layout (after Sugiyama), the way one arranges such a
// graph by hand: the nodes links come from on the left, the ones they lead to on the right
// (top / bottom for top-to-bottom graphs), each node level with the nodes it is linked to.
// Steps, per container (the whole graph, and each group inside out):
//   1. components: items that are linked (directly or not) are laid out together, the rest
//      packed beside them in rows
//   2. cycles are broken (a link going back is laid out as if it went forward)
//   3. layers: the longest path from the first nodes; a node nothing leads to moves up
//      next to the first node it leads to, so its links stay short
//   4. links spanning several layers get placeholders in the layers between, which keep
//      a free lane for them
//   5. order inside each layer: barycentre sweeps down and up (each node to the average
//      place of its neighbours), the order with the fewest crossings is kept; it starts from
//      the order the nodes have now, so a layout made by hand is kept where it can be
//   6. places across the layers: each node as close as possible to the middle of its
//      neighbours without overlapping, in the order found (isotonic regression)
//   7. the space between two layers grows with the links between them (room for routing)
// A group is laid out first (its children), then moves as one block in its own container
// with its frame margin (groups.ts GROUP_MARGIN) around them; links into a group count for
// the group. Positions are the nodes' top-left corners with y up (graph format); the
// result keeps the graph's top-left corner where it was.
// The page runs it (tidy-run.ts); everything here is testable without a browser.
// Details: docs/graph-layout-algorithms.md, docs/graph-augmentations.md
// -----------------------------------------------------------------------------------------

import type { Graph, GraphNode } from './types';
import type { Point } from '$lib/camera';
import { groupChildren, GROUP_MARGIN, CIRCLE_MARGIN, UNMEASURED, type Sizes } from './groups';
import { groupSize, nodeShape } from './node-types';

/** The layout's spacing (world units) and effort. */
export const TIDY = {
	layerGap: 110, // the least space between two layers
	perLink: 12, // more space between two layers for every link between them (room for routing)
	maxLayerGap: 280, // ... but never more than this
	nodeGap: 40, // the least space between two nodes in a layer
	laneGap: 14, // the least space next to a link's placeholder (a lane between nodes)
	lane: 8, // a placeholder's own size across the layer
	componentGap: 96, // the space between unlinked parts and between packed rows
	sweeps: 24, // barycentre sweeps when ordering the layers
	placements: 12, // rounds of placing across the layers
	aspect: 1.6 // the width / height the packed parts aim for
};

interface Size {
	w: number;
	h: number;
}
interface Block extends Size {
	place: Map<string, Point>; // every node inside: top-left, y down, relative to the block
}

// ---- the layered layout of one component --------------------------------------------------

interface Vertex {
	id: string; // an item id, or a placeholder's
	w: number; // along the layers (flow)
	h: number; // across
	dummy: boolean;
	layer: number;
	preds: number[]; // vertex indices one layer before (with repeats: several links)
	succs: number[];
	pos: number; // order key while ordering, then the top across the layer
}

/**
 * Lays out linked items in layers along x (flow), y across, both down from 0.
 *
 * Args:
 *     items: the items' ids with their sizes (in flow space), in the order they are now
 *         (across the flow): the start of the ordering.
 *     edges: [from, to] item ids; several between the same two items allowed, none to itself.
 *
 * Returns:
 *     Each item's top-left corner, and the size of the whole.
 */
export function layered(items: { id: string; w: number; h: number }[], edges: [string, string][]): Block {
	const index = new Map(items.map((it, i) => [it.id, i]));
	const n = items.length;
	const out: number[][] = items.map(() => []);
	const inn: number[][] = items.map(() => []);
	for (const [a, b] of edges) {
		const i = index.get(a);
		const j = index.get(b);
		if (i === undefined || j === undefined || i === j) continue;
		out[i].push(j);
		inn[j].push(i);
	}

	// 2. cycles: depth first from the nodes nothing leads to (then the rest, in order); a link
	// back to a node on the current path turns around
	const state = new Array(n).fill(0); // 0 new, 1 on the path, 2 done
	const fwd: [number, number][] = [];
	const visit = (v: number) => {
		state[v] = 1;
		for (const w of out[v]) {
			if (state[w] === 1) fwd.push([w, v]);
			else {
				fwd.push([v, w]);
				if (state[w] === 0) visit(w);
			}
		}
		state[v] = 2;
	};
	const starts = [...items.keys()].sort((a, b) => (inn[a].length === 0 ? 0 : 1) - (inn[b].length === 0 ? 0 : 1));
	for (const v of starts) if (state[v] === 0) visit(v);

	// 3. layers: longest path from the start, in topological order
	const fout: number[][] = items.map(() => []);
	const fin: number[][] = items.map(() => []);
	for (const [a, b] of fwd) {
		fout[a].push(b);
		fin[b].push(a);
	}
	const order: number[] = [];
	const left = fin.map((l) => l.length);
	const queue = [...items.keys()].filter((v) => left[v] === 0);
	while (queue.length) {
		const v = queue.shift()!;
		order.push(v);
		for (const w of fout[v]) if (--left[w] === 0) queue.push(w);
	}
	const layer = new Array(n).fill(0);
	for (const v of order) for (const w of fout[v]) layer[w] = Math.max(layer[w], layer[v] + 1);
	// a node nothing leads to sits right before the first node it leads to
	for (const v of [...order].reverse()) {
		if (fin[v].length === 0 && fout[v].length) layer[v] = Math.min(...fout[v].map((w) => layer[w])) - 1;
	}
	const low = Math.min(...layer);
	for (let v = 0; v < n; v++) layer[v] -= low;

	// 4. vertices: the items, plus a placeholder per layer a link passes
	const V: Vertex[] = items.map((it, i) => ({ id: it.id, w: it.w, h: it.h, dummy: false, layer: layer[i], preds: [], succs: [], pos: i }));
	for (const [a, b] of fwd) {
		let prev = a;
		for (let l = layer[a] + 1; l < layer[b]; l++) {
			const d = V.length;
			V.push({ id: `~${a}.${b}.${l}`, w: 0, h: TIDY.lane, dummy: true, layer: l, preds: [prev], succs: [], pos: (a + b) / 2 });
			V[prev].succs.push(d);
			prev = d;
		}
		V[prev].succs.push(b);
		V[b].preds.push(prev);
	}
	const layers: number[][] = [];
	for (let v = 0; v < V.length; v++) (layers[V[v].layer] ??= []).push(v);
	for (const l of layers) l.sort((a, b) => V[a].pos - V[b].pos);

	// 5. order: barycentre sweeps, keeping the order with the fewest crossings
	const rank = new Array(V.length).fill(0);
	const ranked = () => layers.forEach((l) => l.forEach((v, i) => (rank[v] = i)));
	// crossings between layer i and the next
	const between = (i: number) => {
		if (i < 0 || i + 1 >= layers.length) return 0;
		let c = 0;
		const segs: [number, number][] = [];
		for (const v of layers[i]) for (const w of V[v].succs) segs.push([rank[v], rank[w]]);
		for (let a = 0; a < segs.length; a++)
			for (let b = a + 1; b < segs.length; b++) if ((segs[a][0] - segs[b][0]) * (segs[a][1] - segs[b][1]) < 0) c++;
		return c;
	};
	const crossings = () => layers.reduce((c, _, i) => c + between(i), 0);
	const sortBy = (l: number[], near: (v: number) => number[]) => {
		const key = new Map<number, number>();
		for (const v of l) {
			const ns = near(v);
			key.set(v, ns.length ? ns.reduce((s, w) => s + rank[w], 0) / ns.length : rank[v]);
		}
		l.sort((a, b) => key.get(a)! - key.get(b)! || rank[a] - rank[b]);
		l.forEach((v, i) => (rank[v] = i));
	};
	ranked();
	let best = layers.map((l) => [...l]);
	let fewest = crossings();
	for (let s = 0; s < TIDY.sweeps && fewest > 0; s++) {
		if (s % 2 === 0) for (let i = 1; i < layers.length; i++) sortBy(layers[i], (v) => V[v].preds);
		else for (let i = layers.length - 2; i >= 0; i--) sortBy(layers[i], (v) => V[v].succs);
		const c = crossings();
		if (c < fewest) {
			fewest = c;
			best = layers.map((l) => [...l]);
		}
	}
	// then neighbours in a layer swap where that crosses less
	for (let i = 0; i < layers.length; i++) layers[i] = best[i];
	ranked();
	const swapAt = (l: number[], k: number) => {
		[l[k], l[k + 1]] = [l[k + 1], l[k]];
		rank[l[k]] = k;
		rank[l[k + 1]] = k + 1;
	};
	for (let improved = true, rounds = 0; improved && rounds < 8 && fewest > 0; rounds++) {
		improved = false;
		layers.forEach((l, i) => {
			for (let k = 0; k + 1 < l.length; k++) {
				const before = between(i - 1) + between(i);
				swapAt(l, k);
				if (between(i - 1) + between(i) < before) improved = true;
				else swapAt(l, k);
			}
		});
	}

	// 6. across the layers: start stacked, then each node towards the middle of its neighbours
	const gapAfter = (a: number, b: number) => (V[a].dummy || V[b].dummy ? TIDY.laneGap : TIDY.nodeGap);
	for (const l of layers) {
		let y = 0;
		l.forEach((v, k) => {
			V[v].pos = y;
			y += V[v].h + (k + 1 < l.length ? gapAfter(v, l[k + 1]) : 0);
		});
		const shift = y / 2;
		l.forEach((v) => (V[v].pos -= shift));
	}
	const mid = (v: number) => V[v].pos + V[v].h / 2;
	const placeLayer = (l: number[], near: (v: number) => number[]) => {
		// the wanted top of each, as an offset from packing them tight: then the tops only need
		// to be non-decreasing, which pool-adjacent-violators solves exactly (least squares)
		const off: number[] = [];
		let acc = 0;
		l.forEach((v, k) => {
			off.push(acc);
			acc += V[v].h + (k + 1 < l.length ? gapAfter(v, l[k + 1]) : 0);
		});
		const want = l.map((v, k) => {
			const ns = near(v);
			const m = ns.length ? ns.reduce((s, w) => s + mid(w), 0) / ns.length : mid(v);
			return m - V[v].h / 2 - off[k];
		});
		const weight = l.map((v) => Math.max(1, near(v).length) * (V[v].dummy ? 2 : 1)); // lanes run straight
		const z = isotonic(want, weight);
		l.forEach((v, k) => (V[v].pos = z[k] + off[k]));
	};
	const both = (v: number) => [...V[v].preds, ...V[v].succs];
	for (let r = 0; r < TIDY.placements; r++) {
		if (r % 2 === 0) for (let i = 1; i < layers.length; i++) placeLayer(layers[i], (v) => V[v].preds);
		else for (let i = layers.length - 2; i >= 0; i--) placeLayer(layers[i], (v) => V[v].succs);
	}
	for (let i = 0; i < layers.length; i++) placeLayer(layers[i], both);

	// 7. along: each layer as wide as its widest node, items centred in it
	const place = new Map<string, Point>();
	let x = 0;
	let top = Infinity;
	let bottom = -Infinity;
	for (let i = 0; i < layers.length; i++) {
		const width = Math.max(0, ...layers[i].map((v) => V[v].w));
		for (const v of layers[i]) {
			top = Math.min(top, V[v].pos);
			bottom = Math.max(bottom, V[v].pos + V[v].h);
			if (!V[v].dummy) place.set(V[v].id, { x: x + (width - V[v].w) / 2, y: V[v].pos });
		}
		x += width;
		if (i + 1 < layers.length) {
			const between = layers[i].reduce((s, v) => s + V[v].succs.length, 0);
			x += Math.min(TIDY.maxLayerGap, TIDY.layerGap + TIDY.perLink * Math.max(0, between - 1));
		}
	}
	for (const p of place.values()) p.y -= top;
	return { w: x, h: bottom - top, place };
}

/**
 * Weighted isotonic regression (pool adjacent violators): the non-decreasing sequence
 * closest to `want` in weighted least squares.
 */
export function isotonic(want: number[], weight: number[]): number[] {
	const blocks: { sum: number; w: number; n: number }[] = [];
	want.forEach((v, i) => {
		blocks.push({ sum: v * weight[i], w: weight[i], n: 1 });
		while (blocks.length > 1) {
			const b = blocks[blocks.length - 1];
			const a = blocks[blocks.length - 2];
			if (a.sum / a.w <= b.sum / b.w) break;
			blocks.splice(-2, 2, { sum: a.sum + b.sum, w: a.w + b.w, n: a.n + b.n });
		}
	});
	return blocks.flatMap((b) => new Array(b.n).fill(b.sum / b.w));
}

// ---- packing unlinked parts ---------------------------------------------------------------

/**
 * Packs blocks in rows (biggest first), the rows about TIDY.aspect times as wide as high
 * all together, never narrower than the widest block.
 */
export function pack(blocks: Size[]): { at: Point[]; w: number; h: number } {
	if (blocks.length === 0) return { at: [], w: 0, h: 0 };
	const gap = TIDY.componentGap;
	const area = blocks.reduce((s, b) => s + (b.w + gap) * (b.h + gap), 0);
	const rowWidth = Math.max(...blocks.map((b) => b.w), Math.sqrt(area * TIDY.aspect));
	const order = [...blocks.keys()].sort((a, b) => blocks[b].w * blocks[b].h - blocks[a].w * blocks[a].h || a - b);
	const at: Point[] = new Array(blocks.length);
	let x = 0;
	let y = 0;
	let rowH = 0;
	let w = 0;
	for (const i of order) {
		const b = blocks[i];
		if (x > 0 && x + b.w > rowWidth) {
			x = 0;
			y += rowH + gap;
			rowH = 0;
		}
		at[i] = { x, y };
		x += b.w + gap;
		w = Math.max(w, x - gap);
		rowH = Math.max(rowH, b.h);
	}
	return { at, w, h: y + rowH };
}

// ---- the whole graph ----------------------------------------------------------------------

/**
 * The tidy layout of a graph: a new top-left corner (y up, graph format) for every node,
 * groups included; the graph's top-left corner stays where it was.
 *
 * Args:
 *     g: the graph.
 *     sizes: measured node sizes (world units); unmeasured nodes count as UNMEASURED.
 */
export function tidyLayout(g: Graph, sizes: Sizes): Record<string, Point> {
	const nodes = g.data.nodes;
	if (nodes.length === 0) return {};
	const swap = g.metadata.direction === 'top-to-bottom'; // laid out along x, turned afterwards
	const byId = new Map(nodes.map((n) => [n.id, n]));
	const parent = new Map<string, string>();
	for (const n of nodes) for (const c of groupChildren(g, n)) if (!parent.has(c) && c !== n.id) parent.set(c, n.id);
	// a loop of groups holding each other: cut where it closes
	for (const n of nodes) {
		const seen = new Set<string>([n.id]);
		for (let p = parent.get(n.id); p; p = parent.get(p)) {
			if (seen.has(p)) {
				parent.delete(n.id);
				break;
			}
			seen.add(p);
		}
	}
	const kids = new Map<string | undefined, string[]>();
	for (const n of nodes) {
		const p = parent.get(n.id);
		(kids.get(p) ?? kids.set(p, []).get(p)!).push(n.id);
	}
	const sizeOf = (id: string): Size => {
		const s = sizes[id] ?? UNMEASURED;
		return swap ? { w: s.h, h: s.w } : { w: s.w, h: s.h };
	};
	// the item of container c holding a node (itself or a group around it), if inside c
	const itemIn = (id: string, c: string | undefined): string | undefined => {
		for (let at: string | undefined = id; at !== undefined; at = parent.get(at)) if (parent.get(at) === c) return at;
		return undefined;
	};
	// where a node is now, across the flow (centre): the ordering starts from it
	const across = (n: GraphNode) => {
		const s = sizes[n.id] ?? UNMEASURED;
		return swap ? n.position.x + s.w / 2 : -(n.position.y - s.h / 2);
	};

	function container(c: string | undefined): Block {
		const items = (kids.get(c) ?? []).map((id) => byId.get(id)!).sort((a, b) => across(a) - across(b));
		const blocks = new Map<string, Block>();
		for (const it of items) blocks.set(it.id, it.type === 'group' ? groupBlock(it) : { ...sizeOf(it.id), place: new Map() });

		// links between the items (a link into a group counts for the group)
		const edges: [string, string][] = [];
		for (const l of g.data.links) {
			const a = itemIn(l.source.node, c);
			const b = itemIn(l.target.node, c);
			if (a !== undefined && b !== undefined && a !== b) edges.push([a, b]);
		}
		// 1. components
		const root = new Map(items.map((it) => [it.id, it.id]));
		const find = (x: string): string => (root.get(x) === x ? x : (root.set(x, find(root.get(x)!)), root.get(x)!));
		for (const [a, b] of edges) root.set(find(a), find(b));
		const parts = new Map<string, string[]>();
		for (const it of items) (parts.get(find(it.id)) ?? parts.set(find(it.id), []).get(find(it.id))!).push(it.id);

		const laid: Block[] = [];
		for (const ids of parts.values()) {
			const set = new Set(ids);
			const part = layered(
				ids.map((id) => ({ id, w: blocks.get(id)!.w, h: blocks.get(id)!.h })),
				edges.filter(([a]) => set.has(a))
			);
			laid.push(part);
		}
		const packed = pack(laid);
		const place = new Map<string, Point>();
		laid.forEach((part, k) => {
			for (const [id, p] of part.place) {
				const x = packed.at[k].x + p.x;
				const y = packed.at[k].y + p.y;
				place.set(id, { x, y });
				for (const [inner, q] of blocks.get(id)!.place) place.set(inner, { x: x + q.x, y: y + q.y });
			}
		});
		return { w: packed.w, h: packed.h, place };
	}

	// a group as one block: its children laid out, its frame margin around them
	function groupBlock(group: GraphNode): Block {
		const inner = container(group.id);
		const own = groupSize(group);
		const ownF = swap ? { w: own.h, h: own.w } : own;
		if (inner.place.size === 0) {
			const side = Math.max(ownF.w, ownF.h);
			return nodeShape(group) === 'circle' ? { w: side, h: side, place: new Map() } : { ...ownF, place: new Map() };
		}
		let w: number;
		let h: number;
		let dx: number;
		let dy: number;
		if (nodeShape(group) === 'circle') {
			w = h = Math.max(Math.hypot(inner.w, inner.h) + 2 * CIRCLE_MARGIN, ownF.w, ownF.h);
			dx = (w - inner.w) / 2;
			dy = (h - inner.h) / 2;
		} else {
			w = Math.max(inner.w + 2 * GROUP_MARGIN, ownF.w);
			h = Math.max(inner.h + 2 * GROUP_MARGIN, ownF.h);
			dx = dy = GROUP_MARGIN;
		}
		const place = new Map<string, Point>();
		for (const [id, p] of inner.place) place.set(id, { x: p.x + dx, y: p.y + dy });
		return { w, h, place };
	}

	// every node's top-left corner (a group: its block's), y down, from the graph's corner
	const whole = container(undefined);

	// the graph's top-left corner now (y up)
	let x0 = Infinity;
	let y0 = -Infinity;
	for (const n of nodes) {
		x0 = Math.min(x0, n.position.x);
		y0 = Math.max(y0, n.position.y);
	}
	const result: Record<string, Point> = {};
	for (const n of nodes) {
		const p = whole.place.get(n.id);
		if (!p) continue;
		const real = swap ? { x: p.y, y: p.x } : p;
		result[n.id] = { x: Math.round(x0 + real.x), y: Math.round(y0 - real.y) };
	}
	return result;
}
