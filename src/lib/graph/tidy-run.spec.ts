// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-04
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// tidy-run.spec.ts -- checks that tidy isn't destructive: Revert hands back the very graph
// from before (no undo step), Keep leaves the layout as one undo step, Again lays out from
// where the nodes are now, and a graph failing the checks isn't touched. Animation frames
// are stubbed (never called): stopping jumps the glide to its end.
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { get } from 'svelte/store';
import { graph, moveNodes } from './store';
import { trackHistory, clearHistory, historySize, undo } from './history';
import { startTidy, stopTidy, tidyAgain, tidyOn } from './tidy-run';
import type { Graph, GraphNode, Link } from './types';

const node = (id: string, x: number, y: number): GraphNode => ({ id, type: 'basic', typeVersion: 2, position: { x, y }, ports: [], content: { name: id } });
const link = (id: string, a: string, b: string): Link =>
	({ id, type: 'basic', shape: 'line', arrow: 'none', line: 'solid', mark: 'arrow', route: 'above', source: { node: a, port: 'o1' }, target: { node: b, port: 'i1' } }) as Link;
// c points to a, both from b: drawn backwards on purpose
const start = (): Graph => ({
	metadata: { format: 'imge-graph', version: 7, direction: 'left-to-right' },
	data: { nodes: [node('a', 0, 0), node('b', 500, 0), node('c', 250, -300)], links: [link('l1', 'b', 'a'), link('l2', 'c', 'a'), link('l3', 'b', 'c')] }
});
const xs = () => Object.fromEntries(get(graph).data.nodes.map((n) => [n.id, n.position.x]));

describe('tidy run', () => {
	let untrack: () => void;
	beforeEach(() => {
		vi.stubGlobal('requestAnimationFrame', () => 1);
		vi.stubGlobal('cancelAnimationFrame', () => undefined);
		graph.set(start());
		clearHistory();
		untrack = trackHistory();
	});
	afterEach(() => {
		stopTidy();
		untrack();
		vi.unstubAllGlobals();
	});

	it('Keep: the layout stays, one undo step', () => {
		const before = get(graph);
		startTidy();
		expect(get(tidyOn)).toBe(true);
		stopTidy('keep');
		const x = xs();
		expect(x.b).toBeLessThan(x.c); // b first, then c, then a
		expect(x.c).toBeLessThan(x.a);
		expect(historySize().undo).toBe(1);
		undo();
		expect(get(graph)).toEqual(before);
	});

	it('Revert: the very graph from before, no undo step', () => {
		const before = get(graph);
		startTidy();
		stopTidy('revert');
		expect(get(graph)).toBe(before);
		expect(historySize().undo).toBe(0);
	});

	it('Again: from where the nodes are now', () => {
		startTidy();
		stopTidy('keep');
		const once = xs();
		startTidy();
		graph.update((g) => moveNodes(g, ['a'], 900, 0));
		tidyAgain();
		stopTidy('keep');
		expect(xs()).toEqual(once);
	});

	it("doesn't touch a graph failing the checks", () => {
		const lone = { ...start(), data: { nodes: [node('a', 0, 0)], links: [] } };
		graph.set(lone);
		const results = startTidy();
		expect(results.some((r) => !r.ok)).toBe(true);
		expect(get(tidyOn)).toBe(false);
		expect(get(graph)).toBe(lone);
	});
});
