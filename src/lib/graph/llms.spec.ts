// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-11-30
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// llms.spec.ts -- keeps the instructions for AI tools (static/llms.txt) true to the graph
// format: its example graph loads as the current version with unique ids, links between
// existing out / in ports and every content key its node type defines; its node type table
// names each type's current version and content keys. A change to the format or a node type
// that the guide doesn't follow fails here.
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';
import guide from '../../../static/llms.txt?raw';
import { migrateGraph, CURRENT_GRAPH_VERSION } from './migrations';
import { nodeType, NODE_TYPES } from './node-types';

// content keys a type reads but its template leaves out (groupSize in node-types.ts)
const OPTIONAL: Record<string, string[]> = { group: ['width', 'height'] };

// the JSON blocks of the guide; the last one is the full example
const blocks = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]);
// the node type table's rows: | type | typeVersion | ports | content |
const rows = [...guide.matchAll(/^\| ([a-z-]+) \| (\d+) \| [^|]+\| (.+) \|$/gm)].map((m) => ({ type: m[1], version: Number(m[2]), content: m[3] }));

describe('instructions for AI tools (static/llms.txt)', () => {
	it('its example loads as the current format with consistent ids, ports and links', () => {
		const raw = JSON.parse(blocks[blocks.length - 1]);
		const { graph, applied } = migrateGraph(raw);
		expect(graph.metadata.version).toBe(CURRENT_GRAPH_VERSION);
		expect(applied).toEqual([]);
		const ids = graph.data.nodes.map((n) => n.id);
		expect(new Set(ids).size).toBe(ids.length);
		for (const n of graph.data.nodes) {
			const t = nodeType(n.type)!;
			expect(t, n.type).toBeDefined();
			expect(n.typeVersion, n.id).toBe(t.version);
			expect(n.ports, n.id).toEqual(t.ports);
			expect(Object.keys(n.content), n.id).toEqual(expect.arrayContaining(Object.keys(t.content!)));
		}
		for (const l of graph.data.links) {
			const port = (end: { node: string; port: string }) => graph.data.nodes.find((n) => n.id === end.node)?.ports.find((p) => p.id === end.port);
			expect(port(l.source)?.kind, l.id).toBe('out');
			expect(port(l.target)?.kind, l.id).toBe('in');
			for (const key of ['shape', 'arrow', 'line', 'mark', 'route']) expect(l, l.id).toHaveProperty(key);
		}
	});

	it('the skeleton and the link block parse', () => {
		for (const block of blocks.slice(0, -1)) expect(() => JSON.parse(block)).not.toThrow();
	});

	it('its node type table names the current version and every content key of each ready type it lists', () => {
		expect(rows.length).toBeGreaterThanOrEqual(6);
		for (const row of rows) {
			const t = nodeType(row.type);
			expect(t?.ready, row.type).toBe(true);
			expect(row.version, row.type).toBe(t!.version);
			const content = JSON.parse(row.content.match(/`(\{.*\})`/)![1]);
			const keys = Object.keys(t!.content!);
			expect(Object.keys(content), row.type).toEqual(expect.arrayContaining(keys));
			// beyond the template only the optional keys a type reads (a group's frame size)
			expect(Object.keys(content).filter((k) => !keys.includes(k)), row.type).toEqual(OPTIONAL[row.type] ?? []);
		}
		// a new ready type (other than the embedded graph node) should be added to the guide
		const listed = new Set(rows.map((r) => r.type));
		expect(NODE_TYPES.filter((t) => t.ready && t.id !== 'graph' && !listed.has(t.id)).map((t) => t.id)).toEqual([]);
	});
});
