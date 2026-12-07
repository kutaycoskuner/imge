// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-05
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// data.ts -- the function plotting page's Data mode, pure and testable: a table of values read
// from a dropped or picked file, which of its columns hold numbers, and the series to plot.
// Accepted (ACCEPTED_TEXT says it to the user):
//   - .csv / .tsv / .txt: comma, semicolon or tab separated (found from the first line, as the
//     CSV editor does); the first row becomes the titles when it holds text over numbers;
//     with ; between cells, a decimal comma (1,5) counts as a number
//   - .json: an array of objects ([{"x": 1, "y": 2}, ...]) or of rows ([[1, 2], ...])
//   - .jsonl: one object (or row) per line
// A column is numeric when it has at least one value and every non-empty value is a number;
// X is the row number, one numeric column, or a column of labels (months, names: categories
// placed at 1, 2, 3 ...); every other numeric column can be a series. Discrete X (labels, or at
// most DISCRETE_MAX distinct whole numbers) is drawn as bars, each in the space up to halfway
// to its neighbours (barLayout), series side by side; other X as lines and / or points.
// The view fits the data with a scale per axis (View.ppuY). Used by:
// routes/function_plotting/+page.svelte (Data mode), drawn by draw.ts (drawSeries, drawBars).
// Details: docs/function-plotting.md
// -----------------------------------------------------------------------------------------

import { parseCsv, detectDelimiter, columnLetter } from '$lib/csv/csv';
import type { View, Size } from './view';

/** A table read from a file: titles (letters where there are none) and the cells as text. */
export interface DataTable {
	name: string; // the file name
	titles: string[];
	rows: string[][];
	decimalComma: boolean; // ; between cells: 1,5 is a number
}

/** What the file picker takes. */
export const ACCEPTED = '.csv,.tsv,.txt,.json,.jsonl,text/csv,text/plain,application/json';
/** The accepted kinds in words, for the page and the help. */
export const ACCEPTED_TEXT = [
	'.csv, .tsv, .txt: values separated by commas, semicolons or tabs; the first row may be the titles',
	'.json: an array of objects [{"x": 1, "y": 2}, …] or of rows [[1, 2], …]',
	'.jsonl: one object per line'
];
/** A sample data file listed in static/data/plot/index.json (one per accepted format). */
export interface PlotExample {
	name: string;
	file: string; // under data/
	description: string;
}

/** The sample data files ([] when the list can't be read). */
export async function listPlotExamples(): Promise<PlotExample[]> {
	try {
		return (await (await fetch('data/plot/index.json')).json()).examples ?? [];
	} catch {
		return [];
	}
}

/** The most rows read (more are left out, and the page says so). */
export const MAX_ROWS = 200_000;

/** A cell as a number (NaN when it isn't one); with `decimalComma`, 1,5 is 1.5. */
export function toNumber(text: string, decimalComma = false): number {
	const t = text.trim();
	if (t === '') return NaN;
	const n = Number(decimalComma ? t.replace(/^(-?\d+),(\d+)$/, '$1.$2') : t);
	return Number.isFinite(n) ? n : NaN;
}

const isNum = (t: string, dc: boolean) => !Number.isNaN(toNumber(t, dc));

/** Titles for `count` columns: the given ones, trimmed, the column's letter where empty. */
const titlesFor = (count: number, given: string[] = []) => Array.from({ length: count }, (_, i) => given[i]?.trim() || columnLetter(i));

/**
 * Whether the first row is a header: it has text (not a number) in a column whose other
 * values hold numbers.
 */
export function firstRowIsHeader(rows: string[][], decimalComma = false): boolean {
	const [first, ...rest] = rows;
	if (!first || !rest.length) return false;
	return first.some((cell, i) => cell.trim() !== '' && !isNum(cell, decimalComma) && rest.some((r) => isNum(r[i] ?? '', decimalComma)));
}

/** A table from rows of cells: every row as wide as the widest, empty lines left out, a header found. */
export function tableFromCells(name: string, cells: string[][], decimalComma: boolean, titles?: string[]): DataTable {
	let rows = cells.filter((r) => r.some((v) => v.trim() !== ''));
	let head = titles;
	if (!head && firstRowIsHeader(rows, decimalComma)) [head, ...rows] = rows;
	const width = Math.max(head?.length ?? 0, ...rows.map((r) => r.length), 0);
	return { name, titles: titlesFor(width, head), rows: rows.slice(0, MAX_ROWS).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')), decimalComma };
}

const cellText = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

/** A table from parsed JSON values: objects (keys in the order first met) or arrays (rows). */
function fromJsonItems(name: string, items: unknown[]): DataTable {
	if (items.every((it) => Array.isArray(it))) return tableFromCells(name, (items as unknown[][]).map((r) => r.map(cellText)), false);
	const keys: string[] = [];
	for (const it of items) if (it && typeof it === 'object') for (const k of Object.keys(it)) if (!keys.includes(k)) keys.push(k);
	if (!keys.length) throw new Error('no objects or rows in it');
	const rows = items.map((it) => keys.map((k) => cellText(it && typeof it === 'object' ? (it as Record<string, unknown>)[k] : undefined)));
	return tableFromCells(name, rows, false, keys);
}

/**
 * Reads a file's text into a table, by its ending (and its first character for .txt / no
 * ending: [ is JSON, { is JSON Lines).
 *
 * Returns:
 *     The table, or { error } saying what isn't readable.
 */
export function readDataFile(text: string, fileName: string): DataTable | { error: string } {
	const ext = (fileName.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
	const start = text.trimStart()[0];
	const kind = ext === 'json' || ext === 'jsonl' ? ext : start === '[' ? 'json' : start === '{' ? 'jsonl' : 'csv';
	try {
		if (kind === 'json') {
			const data = JSON.parse(text);
			const items = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : null;
			if (!items) return { error: 'a .json file needs an array: [{"x": 1, "y": 2}, …] or [[1, 2], …]' };
			return fromJsonItems(fileName, items);
		}
		if (kind === 'jsonl') {
			const items = text
				.split(/\r?\n/)
				.filter((l) => l.trim() !== '')
				.map((l, i) => {
					try {
						return JSON.parse(l);
					} catch {
						throw new Error(`line ${i + 1} isn't JSON`);
					}
				});
			return fromJsonItems(fileName, items);
		}
		const delimiter = ext === 'tsv' ? '\t' : detectDelimiter(text);
		return tableFromCells(fileName, parseCsv(text, delimiter), delimiter === ';');
	} catch (e) {
		return { error: (e as Error).message };
	}
}

/** For each column: whether it holds numbers (at least one, and every non-empty value is one). */
export function numericColumns(t: DataTable): boolean[] {
	return t.titles.map((_, i) => {
		let any = false;
		for (const r of t.rows) {
			const v = r[i] ?? '';
			if (v.trim() === '') continue;
			if (!isNum(v, t.decimalComma)) return false;
			any = true;
		}
		return any;
	});
}

/** X from the row number (1, 2, 3 …) instead of a column. */
export const ROW_NUMBER = -1;

/** A series: its points (x, y) for every row where both are numbers, in row order, and
 *  each point's row (1-based). */
export interface Series {
	points: [number, number][];
	rows: number[];
}

/**
 * The categories of a column of labels used as X (months, cities …): its distinct non-empty
 * values in the order first met; category k (0-based) sits at x = k + 1. Null for a column
 * of numbers or the row number, whose values are x themselves.
 */
export function categoriesOf(t: DataTable, xColumn: number): string[] | null {
	if (xColumn === ROW_NUMBER || numericColumns(t)[xColumn]) return null;
	return [...new Set(t.rows.map((r) => (r[xColumn] ?? '').trim()).filter((v) => v !== ''))];
}

/** The series of column `yColumn` against `xColumn` (a column of numbers, of labels: its
 *  categories at 1, 2, 3 …, or ROW_NUMBER). */
export function seriesOf(t: DataTable, xColumn: number, yColumn: number): Series {
	const points: [number, number][] = [];
	const rows: number[] = [];
	const categories = categoriesOf(t, xColumn);
	const at = categories && new Map(categories.map((c, k) => [c, k + 1]));
	t.rows.forEach((r, i) => {
		const x = xColumn === ROW_NUMBER ? i + 1 : at ? (at.get((r[xColumn] ?? '').trim()) ?? NaN) : toNumber(r[xColumn] ?? '', t.decimalComma);
		const y = toNumber(r[yColumn] ?? '', t.decimalComma);
		if (Number.isFinite(x) && Number.isFinite(y)) {
			points.push([x, y]);
			rows.push(i + 1);
		}
	});
	return { points, rows };
}

/** At most this many distinct whole-number x values count as discrete (hours of a day, months,
 *  weekdays, dice faces); more (31 years of a model) read as a continuous line. */
export const DISCRETE_MAX = 24;

/**
 * Whether X is discrete (separate values, not a measurement along a line): labels, or few
 * distinct whole numbers. Discrete data is drawn as bars at first, continuous as lines.
 */
export function isDiscrete(xs: number[], labels = false): boolean {
	if (labels) return true;
	const distinct = new Set(xs);
	return distinct.size > 0 && distinct.size <= DISCRETE_MAX && xs.every((x) => Number.isInteger(x));
}

/**
 * Where the bars go: each x gets a slot as wide as the smallest gap between two x values
 * (the space up to halfway to each neighbour), the bars fill 80 % of it, several series side
 * by side.
 *
 * Returns:
 *     The slot (in x units), each bar's width, and each series' offset from x to its bar's centre.
 */
export function barLayout(xs: number[], seriesCount: number): { slot: number; width: number; offsets: number[] } {
	const sorted = [...new Set(xs)].sort((a, b) => a - b);
	let slot = Infinity;
	for (let i = 1; i < sorted.length; i++) slot = Math.min(slot, sorted[i] - sorted[i - 1]);
	if (!Number.isFinite(slot)) slot = 1;
	const n = Math.max(1, seriesCount);
	const width = (slot * 0.8) / n;
	return { slot, width, offsets: Array.from({ length: n }, (_, k) => (k - (n - 1) / 2) * width) };
}

/**
 * The point nearest to a canvas pixel among the given series, within `reach` pixels.
 *
 * Returns:
 *     The series' index, the point and its row (1-based), or null when none is that close.
 */
export function nearestPoint(
	series: Series[],
	toScreenPx: (x: number, y: number) => [number, number],
	px: number,
	py: number,
	reach = 14
): { series: number; point: [number, number]; row: number } | null {
	let best: { series: number; point: [number, number]; row: number } | null = null;
	let bestD = reach * reach;
	series.forEach((s, k) =>
		s.points.forEach((p, i) => {
			const [sx, sy] = toScreenPx(p[0], p[1]);
			const d = (sx - px) ** 2 + (sy - py) ** 2;
			if (d <= bestD) {
				bestD = d;
				best = { series: k, point: p, row: s.rows[i] };
			}
		})
	);
	return best;
}

/** The smallest rectangle around all points (null when there are none). */
export function dataBounds(series: [number, number][][]): { x0: number; x1: number; y0: number; y1: number } | null {
	let x0 = Infinity;
	let x1 = -Infinity;
	let y0 = Infinity;
	let y1 = -Infinity;
	for (const pts of series)
		for (const [x, y] of pts) {
			if (x < x0) x0 = x;
			if (x > x1) x1 = x;
			if (y < y0) y0 = y;
			if (y > y1) y1 = y;
		}
	return x0 <= x1 ? { x0, x1, y0, y1 } : null;
}

/**
 * The view that shows a rectangle with a margin (`pad` of the canvas on every side), a scale
 * per axis; a flat side (one x or one y value) gets a span of 1 around it (or 10 % of it).
 */
export function fitView(b: { x0: number; x1: number; y0: number; y1: number }, s: Size, pad = 0.08): View {
	const span = (lo: number, hi: number) => (hi - lo > 0 ? hi - lo : Math.max(1, Math.abs(lo) * 0.2));
	const ppu = (s.w * (1 - 2 * pad)) / span(b.x0, b.x1);
	const ppuY = (s.h * (1 - 2 * pad)) / span(b.y0, b.y1);
	return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, ppu, ppuY };
}
