// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-02
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// link-labels.spec.ts -- checks the UML additions of 2026-12-02: link end labels (placement
// past the mark for every end direction, kept through re-linking and swapped with the ends,
// cleared when empty) and the uml-class stereotype (stored as the word, read from an old-style
// name only when asked, drawn in the text view); and that files without them are unchanged.
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';
import { alongFrom, endLabelPlace, endLabelText, END_LABEL_GAP } from './link-labels';
import { setLinkEndLabel, addLink, emptyGraph } from './store';
import { cleanStereotype, umlStereotype, stereotypeInName } from './node-types';
import { graphToAscii, asciiText } from './ascii';
import { migrateGraph } from './migrations';
import type { Graph, GraphNode, Link } from './types';

const ports = [
	{ id: 'i1', kind: 'in' as const, type: 'basic', label: 'Input' },
	{ id: 'o1', kind: 'out' as const, type: 'basic', label: 'Output' }
];
const cls = (id: string, x: number, content: Record<string, unknown>): GraphNode => ({ id, type: 'uml-class', typeVersion: 2, position: { x, y: 0 }, ports, content: { name: id, color: null, abstract: false, attributes: [], methods: [], ...content } });
const link = (extra: Partial<Link> = {}): Link => ({ id: 'l1', type: 'basic', shape: 'line', arrow: 'backward', line: 'solid', mark: 'diamond', route: 'above', source: { node: 'a', port: 'o1' }, target: { node: 'b', port: 'i1' }, ...extra });
const G = (nodes: GraphNode[], links: Link[]): Graph => ({ metadata: { format: 'imge-graph', version: 7, direction: 'left-to-right' }, data: { nodes, links } });

describe('end label placement', () => {
	const straight = [{ x: 0, y: 0 }, { x: 200, y: 0 }];
	it('walks along the path from either end', () => {
		expect(alongFrom(straight, 'source', 30)).toEqual({ p: { x: 30, y: 0 }, dir: { x: 1, y: 0 } });
		expect(alongFrom(straight, 'target', 30)).toEqual({ p: { x: 170, y: 0 }, dir: { x: -1, y: 0 } });
		// past corners (manhattan): 0,0 -> 20,0 -> 20,100
		const bent = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 100 }];
		expect(alongFrom(bent, 'source', 30)).toEqual({ p: { x: 20, y: 10 }, dir: { x: 0, y: 1 } });
	});
	it('starts past the mark: never on a diamond, triangle or arrowhead', () => {
		const diamondReach = 34;
		const s = endLabelPlace(straight, 'source', diamondReach);
		expect(s.x).toBe(diamondReach + END_LABEL_GAP);
		expect(s.anchor).toBe('start'); // reads away from the source node
		const t = endLabelPlace(straight, 'target', 0);
		expect(t.x).toBe(200 - (4 + END_LABEL_GAP)); // no mark: just past the port
		expect(t.anchor).toBe('end'); // reads away from the target node, towards the middle
	});
	it('horizontal ends: above the line; vertical ends: right of the line', () => {
		const h = endLabelPlace(straight, 'source', 20);
		expect(h.y).toBeLessThan(0);
		expect(h.baseline).toBe('auto');
		const down = [{ x: 50, y: 0 }, { x: 50, y: 200 }]; // a top-to-bottom link
		const v = endLabelPlace(down, 'source', 25);
		expect(v.x).toBeGreaterThan(50);
		expect(v.anchor).toBe('start');
		expect(v.baseline).toBe('middle');
		expect(v.y).toBeGreaterThan(25); // below the triangle's reach
		const vt = endLabelPlace(down, 'target', 25);
		expect(vt.y).toBeLessThan(200 - 25);
	});
	it('labels are trimmed text, anything else nothing', () => {
		expect(endLabelText('  0..*  ')).toBe('0..*');
		expect(endLabelText(undefined)).toBe('');
		expect(endLabelText(3)).toBe('');
	});
});

describe('end labels in the graph', () => {
	const nodes = [cls('a', 0, {}), cls('b', 400, {})];
	it('set, change, clear: an empty label removes the field; no change is the same graph', () => {
		let g = G(nodes, [link()]);
		g = setLinkEndLabel(g, 'l1', 'source', ' 0..1 ');
		g = setLinkEndLabel(g, 'l1', 'target', '0..*');
		expect(g.data.links[0]).toMatchObject({ sourceLabel: '0..1', targetLabel: '0..*' });
		expect(setLinkEndLabel(g, 'l1', 'source', '0..1')).toBe(g);
		g = setLinkEndLabel(g, 'l1', 'source', '');
		expect('sourceLabel' in g.data.links[0]).toBe(false);
	});
	it('kept when a link is made again (re-route), swapped with its ends when drawn from the input', () => {
		const g = G(nodes, []);
		const kept = addLink(g, { source: { node: 'a', port: 'o1' }, target: { node: 'b', port: 'i1' }, sourceLabel: '0..1', targetLabel: '0..*' });
		expect(kept.link).toMatchObject({ sourceLabel: '0..1', targetLabel: '0..*' });
		const reversed = addLink(g, { source: { node: 'b', port: 'i1' }, target: { node: 'a', port: 'o1' }, sourceLabel: '0..*', targetLabel: '0..1' });
		expect(reversed.link).toMatchObject({ source: { node: 'a' }, sourceLabel: '0..1', targetLabel: '0..*' });
		const none = addLink(g, { source: { node: 'a', port: 'o1' }, target: { node: 'b', port: 'i1' } });
		expect(Object.keys(none.link!)).not.toContain('sourceLabel');
	});
	it('a file with them loads as version 7 without an upgrade (optional fields)', () => {
		const raw = G(nodes, [link({ sourceLabel: '0..1', targetLabel: '0..*' })]);
		const { graph, applied } = migrateGraph(JSON.parse(JSON.stringify(raw)));
		expect(applied).toEqual([]);
		expect(graph.data.links[0].targetLabel).toBe('0..*');
	});
});

describe('stereotype', () => {
	it('stores the word: guillemets typed around it are dropped', () => {
		expect(cleanStereotype('«interface»')).toBe('interface');
		expect(cleanStereotype('<<enumeration>>')).toBe('enumeration');
		expect(cleanStereotype('  utility ')).toBe('utility');
		expect(umlStereotype(cls('a', 0, { stereotype: '«interface»' }))).toBe('interface');
		expect(umlStereotype(cls('a', 0, {}))).toBe('');
	});
	it('finds one written into the name the old way (only offered, never moved by itself)', () => {
		expect(stereotypeInName('«interface» Drawable')).toEqual({ stereotype: 'interface', name: 'Drawable' });
		expect(stereotypeInName('<<interface>> GeometrischesObjekt')).toEqual({ stereotype: 'interface', name: 'GeometrischesObjekt' });
		expect(stereotypeInName('Drawable')).toBeNull();
		expect(stereotypeInName('«interface»')).toBeNull(); // no name after it
	});
	it('the text view draws it on its own row above the name; without it, as before', () => {
		const withSt = asciiText(graphToAscii(G([cls('Shape', 0, { stereotype: 'interface', methods: ['+ area(): double'] })], [])));
		const lines = withSt.split('\n');
		const st = lines.findIndex((l) => l.includes('«interface»'));
		expect(st).toBeGreaterThanOrEqual(0);
		expect(lines[st + 1]).toContain('Shape');
		const without = asciiText(graphToAscii(G([cls('Shape', 0, { methods: ['+ area(): double'] })], [])));
		expect(without).not.toContain('«');
	});
	it('the text view puts end labels next to their ends', () => {
		const g = G([cls('a', 0, {}), cls('b', 600, {})], [link({ sourceLabel: '0..1', targetLabel: '0..*' })]);
		const text = asciiText(graphToAscii(g));
		expect(text).toContain('0..1');
		expect(text).toContain('0..*');
		expect(text.indexOf('0..1')).toBeLessThan(text.indexOf('0..*')); // the source end is on the left
	});
});

describe('files without the new fields are unchanged', () => {
	it('no labels, no stereotype: no field added anywhere', () => {
		const g = addLink(emptyGraph(), { source: { node: 'x', port: 'o1' }, target: { node: 'y', port: 'i1' } });
		expect(g.outcome).toBe('unknown-port'); // (no nodes: nothing added either)
		const plain = G([cls('a', 0, {}), cls('b', 400, {})], [link()]);
		expect(JSON.stringify(plain)).not.toMatch(/sourceLabel|targetLabel|stereotype/);
	});
});
