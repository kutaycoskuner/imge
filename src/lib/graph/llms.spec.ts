// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-05
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// llms.spec.ts -- keeps the instructions for AI tools (static/llms.txt) true to the graph
// format: its example graph loads as the current version with unique ids, links between
// existing out / in ports and every content key its node type defines; its node type table
// names each type's current version and content keys; the example keeps the guide's own
// spacing rule (boxes 40 apart, group children 64 inside); every example the guide names is
// in the editor's Examples; its plotting section's CSV example reads in Data mode with every
// column as numbers, and the pages it links exist. A change to the format, a node type, the
// examples or the data reader that the guide doesn't follow fails here.
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';
import guideRaw from '../../../static/llms.txt?raw';
import { migrateGraph, CURRENT_GRAPH_VERSION } from './migrations';
import { nodeType, NODE_TYPES } from './node-types';
import { readDataFile, numericColumns } from '../plot/data';

// the pages there are (their route folders), to check the links the guide gives
const pages = Object.keys(import.meta.glob('../../routes/*/+page.svelte')).map((p) => p.split('/').at(-2));
import examples from '../../../static/data/examples/index.json';

// the guide's text with plain line ends (a Windows checkout gives CRLF)
const guide = guideRaw.replace(/\r\n/g, '\n');

// content keys a type reads but its template leaves out: a group's frame size (groupSize), a
// UML class's stereotype (umlStereotype; both optional, no version bump)
const OPTIONAL: Record<string, string[]> = { group: ['width', 'height'], 'uml-class': ['stereotype'] };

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

	it('its example keeps its own spacing rule: boxes 40 apart, group children 64 inside', () => {
		const { graph } = migrateGraph(JSON.parse(blocks[blocks.length - 1]));
		// the sizes the guide gives (section 6)
		const box = (n: (typeof graph.data.nodes)[number]) => {
			if (n.type === 'text') {
				const lines = String(n.content.text).split('\n');
				const s = Number(n.content.scale ?? 1);
				return { x: n.position.x, y: n.position.y, w: Math.max(...lines.map((l) => l.length)) * 8 * s, h: lines.length * 21 * s };
			}
			return { x: n.position.x, y: n.position.y, w: 194, h: 60 };
		};
		const boxes = graph.data.nodes.filter((n) => n.type !== 'group').map(box);
		for (let i = 0; i < boxes.length; i++)
			for (let j = i + 1; j < boxes.length; j++) {
				const a = boxes[i];
				const b = boxes[j];
				const apart = a.x + a.w + 40 <= b.x || b.x + b.w + 40 <= a.x || a.y - a.h - 40 >= b.y || b.y - b.h - 40 >= a.y;
				expect(apart, `${i} and ${j}`).toBe(true);
			}
		for (const g of graph.data.nodes.filter((n) => n.type === 'group')) {
			for (const id of g.content.children as string[]) {
				const c = box(graph.data.nodes.find((n) => n.id === id)!);
				expect(c.x - g.position.x, id).toBeGreaterThanOrEqual(64);
				expect(g.position.y - c.y, id).toBeGreaterThanOrEqual(64);
			}
		}
	});

	it('every example it names is in the editor’s Examples', () => {
		const table = guide.split('## 7.')[1].split('## 8.')[0];
		const named = [...table.matchAll(/^\|[^|]+\|[^|]+\| (.+) \|$/gm)].flatMap((m) => m[1].split(/,\s(?=[A-Z])/).map((s) => s.trim())) /* not inside "{a, b, c}" */.filter((s) => s && !/^-+$/.test(s) && s !== 'example (Esc menu → Examples)');
		const names = (examples as { examples: { name: string }[] }).examples.map((e) => e.name);
		expect(named.length).toBeGreaterThan(10);
		for (const n of named) expect(names.some((x) => x.startsWith(n)), n).toBe(true);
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

describe('instructions for AI tools: plots instead of graphs (section 11)', () => {
	it('its CSV example is read by Data mode with every column as numbers and X first', () => {
		const csv = guide.match(/```csv\n([\s\S]*?)```/)![1];
		const table = readDataFile(csv, 'example.csv');
		if ('error' in table) throw new Error(table.error);
		expect(table.titles).toEqual(['year', 'population_millions', 'births_per_1000']);
		expect(numericColumns(table)).toEqual([true, true, true]);
	});

	it('names pages that exist', () => {
		for (const route of ['function_plotting', 'csv_editor']) {
			expect(guide).toContain(`https://kutaycoskuner.github.io/imge/${route}`);
			expect(pages, route).toContain(route);
		}
	});
});
