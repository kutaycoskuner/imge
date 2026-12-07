// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-11-29
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// csv.spec.ts -- checks the CSV editor's data (csv.ts): reading and writing CSV (quotes,
// line breaks, delimiters), a table from cells, text edited by hand keeping columns and
// rows by position, edit marks and the list before downloading, titles, the example tables
// (static/data/csv), file names, and reading what this browser kept (broken entries ignored).
// Run: npm run test:unit -- --run
// -----------------------------------------------------------------------------------------

import { describe, it, expect } from 'vitest';
import {
	parseCsv,
	detectDelimiter,
	escapeCell,
	toCsv,
	cellsOf,
	docFromCells,
	docFromText,
	emptyDoc,
	withSize,
	isEdited,
	changesOf,
	acceptChanges,
	columnLetter,
	fileNameOf,
	nameFromFile,
	readDoc,
	readSavedList,
	saveInList,
	hasTitles,
	firstRowAsTitles,
	titlesAsFirstRow,
	isBlankDoc
} from './csv';
import exampleIndex from '../../../static/data/csv/index.json';

describe('reading and writing CSV', () => {
	it('reads quotes, doubled quotes, delimiters and line breaks inside quotes', () => {
		expect(parseCsv('a,"b,c","say ""hi"""\r\n"two\nlines",x,\n', ',')).toEqual([
			['a', 'b,c', 'say "hi"'],
			['two\nlines', 'x', '']
		]);
		expect(parseCsv('a;b\rc;d', ';')).toEqual([
			['a', 'b'],
			['c', 'd']
		]);
	});
	it('finds the delimiter from the first line, ignoring quoted text', () => {
		expect(detectDelimiter('a;b;c\n1,2;3')).toBe(';');
		expect(detectDelimiter('a\tb\n')).toBe('\t');
		expect(detectDelimiter('"x;y;z",b\n')).toBe(',');
		expect(detectDelimiter('single')).toBe(',');
	});
	it('quotes only what needs it, for the chosen delimiter', () => {
		expect(escapeCell('plain', ',')).toBe('plain');
		expect(escapeCell('a;b', ',')).toBe('a;b');
		expect(escapeCell('a;b', ';')).toBe('"a;b"');
		expect(escapeCell('say "hi"', ',')).toBe('"say ""hi"""');
		expect(escapeCell('two\nlines', '\t')).toBe('"two\nlines"');
	});
	it('writes back what it read (round trip)', () => {
		const text = 'Name,City\r\n"Doe, Jane",Ankara\r\nAli,"multi\nline"';
		const doc = docFromCells(parseCsv(text, ','), 'people', ',');
		expect(toCsv(doc)).toBe(text);
		expect(toCsv({ ...doc, delimiter: ';' })).toBe('Name;City\r\nDoe, Jane;Ankara\r\nAli;"multi\nline"');
	});
});

describe('the table', () => {
	it('makes every row the widest row, leaves out empty lines, starts without edits', () => {
		const doc = docFromCells([['a'], ['', ' '], ['b', 'c', 'd']], 't', ',');
		expect(doc.columns).toHaveLength(3);
		expect(cellsOf(doc)).toEqual([
			['a', '', ''],
			['b', 'c', 'd']
		]);
		expect(changesOf(doc)).toEqual([]);
	});
	it('an empty table is 3 by 3, all empty, no edits', () => {
		const doc = emptyDoc();
		expect(cellsOf(doc)).toEqual([
			['', '', ''],
			['', '', ''],
			['', '', '']
		]);
		expect(changesOf(doc)).toEqual([]);
	});
	it('grows to a size, new cells counting as edits only once typed in', () => {
		const doc = withSize(docFromCells([['1', '2']], 't', ','), 2, 3);
		expect(cellsOf(doc)).toEqual([
			['1', '2', ''],
			['', '', '']
		]);
		expect(changesOf(doc)).toEqual([]);
	});
	it('knows an empty table (no cells, no titles) from one with something in it', () => {
		const empty = emptyDoc();
		expect(isBlankDoc(empty)).toBe(true);
		expect(isBlankDoc(docFromCells([['x']], 't', ','))).toBe(false);
		empty.columns[1].title = 'only a title';
		expect(isBlankDoc(empty)).toBe(false);
	});
	it('names columns by letter', () => {
		expect([0, 1, 25, 26, 27, 701, 702].map(columnLetter)).toEqual(['A', 'B', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
	});
});

describe('text edited by hand', () => {
	const start = () => {
		const doc = docFromCells(
			[
				['a', 'b'],
				['c', 'd']
			],
			't',
			','
		);
		doc.columns[0].title = 'First';
		return doc;
	};
	it('keeps columns (title, colour, id) and rows by position; marks only what changed', () => {
		const doc = start();
		const next = docFromText(doc, 'a,B\nc,d');
		expect(next.columns[0]).toEqual(doc.columns[0]);
		expect(next.rows.map((r) => r.id)).toEqual(doc.rows.map((r) => r.id));
		expect(changesOf(next)).toEqual([{ row: 1, column: 'B', before: 'b', after: 'B' }]);
		expect(isEdited(next, next.rows[0].id, next.columns[1].id)).toBe(true);
		expect(isEdited(next, next.rows[1].id, next.columns[0].id)).toBe(false);
	});
	it('adds rows and columns typed in, drops ones taken out', () => {
		const doc = start();
		const more = docFromText(doc, 'a,b,x\nc,d\ne');
		expect(more.columns).toHaveLength(3);
		expect(cellsOf(more)).toEqual([
			['a', 'b', 'x'],
			['c', 'd', ''],
			['e', '', '']
		]);
		const fewer = docFromText(doc, 'a');
		expect(fewer.columns).toEqual([doc.columns[0]]);
		expect(fewer.rows).toHaveLength(1);
	});
	it('accepting the changes makes them the new original', () => {
		const next = acceptChanges(docFromText(start(), 'z,b\nc,d'));
		expect(changesOf(next)).toEqual([]);
	});
});

describe('titles (optional, per table)', () => {
	it('are not written unless asked; untitled columns get their letter', () => {
		const doc = docFromCells([['1', '2']], 't', ',');
		expect(hasTitles(doc)).toBe(false);
		doc.columns[0].title = 'Count';
		expect(hasTitles(doc)).toBe(true);
		expect(toCsv(doc)).toBe('1,2');
		expect(toCsv(doc, true)).toBe('Count,B\r\n1,2');
	});
	it('the first row becomes the titles and back, without edit marks', () => {
		const doc = docFromCells(
			[
				['Name', ' City '],
				['Ali', 'Ankara']
			],
			't',
			','
		);
		const titled = firstRowAsTitles(doc);
		expect(titled.columns.map((c) => c.title)).toEqual(['Name', 'City']);
		expect(cellsOf(titled)).toEqual([['Ali', 'Ankara']]);
		expect(changesOf(titled)).toEqual([]);
		const back = titlesAsFirstRow(titled);
		expect(cellsOf(back)).toEqual([
			['Name', 'City'],
			['Ali', 'Ankara']
		]);
		expect(hasTitles(back)).toBe(false);
		expect(changesOf(back)).toEqual([]);
		expect(firstRowAsTitles(docFromCells([], 'e', ','))).toEqual(expect.objectContaining({ rows: [] }));
	});
	it('each saved copy keeps its own titles', () => {
		const a = docFromCells([['1']], 'a', ',');
		a.columns[0].title = 'First';
		const list = saveInList([], 'a', a);
		a.columns[0].title = 'Changed later';
		expect(readSavedList(JSON.stringify(list))[0].doc.columns[0].title).toBe('First');
	});
});

// the example tables offered in the Esc menu (static/data/csv), as text
const EXAMPLES = import.meta.glob('../../../static/data/csv/*.csv', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

describe('example tables', () => {
	it('every listed file exists and reads as a rectangular table with titles', () => {
		expect(exampleIndex.examples.length).toBeGreaterThan(0);
		for (const ex of exampleIndex.examples) {
			const text = EXAMPLES[`../../../static/data/csv/${ex.file.replace(/^csv\//, '')}`];
			expect(text, ex.file).toBeDefined();
			const delimiter = detectDelimiter(text);
			const rows = parseCsv(text, delimiter);
			const width = rows[0].length;
			expect(rows.every((r) => r.length === width), ex.file).toBe(true);
			const doc = ex.titles ? firstRowAsTitles(docFromCells(rows, 'x', delimiter)) : docFromCells(rows, 'x', delimiter);
			expect(doc.rows.length, ex.file).toBe(rows.length - (ex.titles ? 1 : 0));
			if (ex.titles) expect(doc.columns.every((c) => c.title !== ''), ex.file).toBe(true);
		}
	});
	it('reads the quoted cells of the examples', () => {
		const capitals = parseCsv(EXAMPLES['../../../static/data/csv/world-capitals.csv'], ',');
		expect(capitals[17][1]).toBe('Washington, D.C.');
		expect(detectDelimiter(EXAMPLES['../../../static/data/csv/route-points.csv'])).toBe(';');
	});
});

describe('file names', () => {
	it('adds .csv once and replaces characters files cannot have', () => {
		expect(fileNameOf({ name: 'sales 2026' })).toBe('sales 2026.csv');
		expect(fileNameOf({ name: 'a/b:c.csv' })).toBe('a-b-c.csv');
		expect(fileNameOf({ name: '  ' })).toBe('table.csv');
		expect(nameFromFile('report.CSV')).toBe('report');
		expect(nameFromFile('list.tsv')).toBe('list');
	});
});

describe('kept in this browser', () => {
	it('reads a stored document back, and ignores broken ones', () => {
		const doc = docFromCells([['1', '2']], 'n', ';');
		expect(readDoc(JSON.parse(JSON.stringify(doc)))).toEqual(doc);
		expect(readDoc(null)).toBeNull();
		expect(readDoc({ columns: [], rows: [] })).toBeNull();
		expect(readDoc({ ...doc, delimiter: '|' })?.delimiter).toBe(',');
	});
	it('saves under a name: over the same name, else first in the list', () => {
		const a = docFromCells([['a']], 'a', ',');
		const b = docFromCells([['b']], 'b', ',');
		let list = saveInList([], 'one', a, new Date('2026-11-29T10:00:00Z'));
		list = saveInList(list, 'two', b);
		expect(list.map((s) => s.name)).toEqual(['two', 'one']);
		const id = list[1].id;
		list = saveInList(list, 'one', b);
		expect(list).toHaveLength(2);
		expect(list[1].id).toBe(id);
		expect(cellsOf(list[1].doc)).toEqual([['b']]);
		expect(list[1].doc.name).toBe('one');
		expect(readSavedList(JSON.stringify(list))).toEqual(list);
		expect(readSavedList('not json')).toEqual([]);
		expect(readSavedList(JSON.stringify([{ id: 'x', name: 'bad', doc: {} }]))).toEqual([]);
	});
});
