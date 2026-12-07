// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-05
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// csv.ts -- the CSV editor's data (routes/csv_editor/+page.svelte), pure and testable:
//   - reading CSV text (quotes, doubled quotes, line breaks inside quotes, , ; or tab) and
//     writing it back with the chosen delimiter
//   - the table: columns (a title and a colour that are only shown, never written to the
//     file: a CSV has no required header) and rows (values by column id, so dragging a
//     column doesn't count as a change)
//   - the plain text side: text typed by hand becomes the table again, keeping the columns'
//     titles and colours and the rows' ids by position, so edit marks stay where they were
//   - edit marks: every cell compared with the table as it was opened (`original`)
//   - the open table and named copies kept in this browser (localStorage), read defensively
// Details: docs/csv-editor.md
// -----------------------------------------------------------------------------------------

/** A column: an id, a title (shown only; not written to the file) and a colour. */
export interface Column {
	id: string;
	title: string;
	color: string;
}

/** A row: an id and its values by column id. */
export interface Row {
	id: string;
	values: Record<string, string>;
}

/** The open table and everything the editor keeps about it. */
export interface CsvDoc {
	name: string; // file name, without .csv
	delimiter: Delimiter;
	columns: Column[];
	rows: Row[];
	original: Record<string, Record<string, string>>; // each row's values when opened (edit marks)
}

/** One edited cell, for the list shown before downloading. */
export interface CellChange {
	row: number; // 1-based
	column: string; // title, or the letter when it has none
	before: string;
	after: string;
}

export type Delimiter = ',' | ';' | '\t';

/** The delimiters offered, with their names. */
export const DELIMITERS: { value: Delimiter; label: string }[] = [
	{ value: ',', label: 'comma ,' },
	{ value: ';', label: 'semicolon ;' },
	{ value: '\t', label: 'tab' }
];

/** Column colours, given in turn to new columns. */
export const COLOR_PALETTE = ['#06b4ba', '#3cba06', '#ffa100', '#da1991', '#008080', '#6b8e23'];

/** localStorage keys: the open table, and the copies saved under a name. */
export const DOC_KEY = 'imge.csvEditor.document';
export const SAVED_KEY = 'imge.csvEditor.saved';

let counter = 0;
/** A new id (unique on this page; crypto when there is one). */
export const newId = (prefix: string): string =>
	`${prefix}-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${++counter}`}`;

/** A column's letter name from its position: A, B, ... Z, AA, AB ... */
export function columnLetter(index: number): string {
	let name = '';
	let n = index;
	do {
		name = String.fromCharCode(65 + (n % 26)) + name;
		n = Math.floor(n / 26) - 1;
	} while (n >= 0);
	return name;
}

/**
 * Reads CSV text into rows of cells: quoted cells may hold the delimiter, line breaks and
 * doubled quotes (""); \n, \r\n and \r end a row; a last line break adds no empty row.
 */
export function parseCsv(text: string, delimiter: Delimiter): string[][] {
	const result: string[][] = [];
	let row: string[] = [];
	let value = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		const next = text[i + 1];
		if (quoted) {
			if (c === '"' && next === '"') {
				value += '"';
				i++;
			} else if (c === '"') quoted = false;
			else value += c;
			continue;
		}
		if (c === '"') quoted = true;
		else if (c === delimiter) {
			row.push(value);
			value = '';
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && next === '\n') i++;
			row.push(value);
			result.push(row);
			row = [];
			value = '';
		} else value += c;
	}
	if (value.length > 0 || row.length > 0) {
		row.push(value);
		result.push(row);
	}
	return result;
}

/** The delimiter of a CSV text: the one of , ; tab found most often in its first line
 *  (outside quotes); a comma when none is. */
export function detectDelimiter(text: string): Delimiter {
	const first = (text.split(/\r?\n|\r/)[0] ?? '').replace(/"[^"]*"/g, '');
	let best: Delimiter = ',';
	let most = 0;
	for (const { value } of DELIMITERS) {
		const count = first.split(value).length - 1;
		if (count > most) {
			most = count;
			best = value;
		}
	}
	return best;
}

/** A cell as written to the file: quoted when it holds the delimiter, a quote or a line break. */
export function escapeCell(value: string, delimiter: Delimiter): string {
	return value.includes(delimiter) || /["\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** The table's cells, rows in order and columns in their shown order. */
export const cellsOf = (doc: Pick<CsvDoc, 'columns' | 'rows'>): string[][] => doc.rows.map((r) => doc.columns.map((c) => r.values[c.id] ?? ''));

/**
 * The table as CSV text (rows joined with \r\n, as most programs expect). The titles are
 * written as a first row only when asked (`withTitles`; an untitled column gets its letter):
 * a CSV needs no header.
 */
export const toCsv = (doc: Pick<CsvDoc, 'columns' | 'rows' | 'delimiter'>, withTitles = false): string =>
	(withTitles ? [doc.columns.map((c, i) => c.title || columnLetter(i)), ...cellsOf(doc)] : cellsOf(doc))
		.map((cells) => cells.map((v) => escapeCell(v, doc.delimiter)).join(doc.delimiter))
		.join('\r\n');

/** Whether any column has a title of its own. */
export const hasTitles = (doc: Pick<CsvDoc, 'columns'>): boolean => doc.columns.some((c) => c.title.trim() !== '');

/** The document with its first row taken as the columns' titles (for a file that starts with
 *  a header row); the row leaves the data. Unchanged when there are no rows. */
export function firstRowAsTitles(doc: CsvDoc): CsvDoc {
	const [first, ...rest] = doc.rows;
	if (!first) return doc;
	const original = { ...doc.original };
	delete original[first.id];
	return { ...doc, columns: doc.columns.map((c) => ({ ...c, title: (first.values[c.id] ?? '').trim() })), rows: rest, original };
}

/** The document with the titles put back as its first row (the opposite of firstRowAsTitles);
 *  that row counts as unedited, the titles become empty. */
export function titlesAsFirstRow(doc: CsvDoc): CsvDoc {
	const values = Object.fromEntries(doc.columns.map((c) => [c.id, c.title]));
	const row = { id: newId('row'), values };
	return { ...doc, columns: doc.columns.map((c) => ({ ...c, title: '' })), rows: [row, ...doc.rows], original: { ...doc.original, [row.id]: { ...values } } };
}

/** `count` columns: the given ones kept by position (title, colour, id), new ones after them. */
export function columnsFor(count: number, keep: Column[] = []): Column[] {
	return Array.from({ length: count }, (_, i) => keep[i] ?? { id: newId('column'), title: '', color: COLOR_PALETTE[i % COLOR_PALETTE.length] });
}

/**
 * A new document from rows of cells (a file, pasted text, an empty start): every row the
 * width of the widest, lines with nothing in them left out, and the cells as they are now
 * become the original (no edit marks).
 */
export function docFromCells(cells: string[][], name: string, delimiter: Delimiter): CsvDoc {
	const kept = cells.filter((r) => r.some((v) => v.trim() !== ''));
	const columns = columnsFor(Math.max(1, ...kept.map((r) => r.length)));
	const rows = kept.map((r) => ({ id: newId('row'), values: Object.fromEntries(columns.map((c, i) => [c.id, r[i] ?? ''])) }));
	return { name, delimiter, columns, rows, original: Object.fromEntries(rows.map((r) => [r.id, { ...r.values }])) };
}

/** A new empty table: 3 columns, 3 rows. */
export const emptyDoc = (name = 'table'): CsvDoc => withSize(docFromCells([], name, ','), 3, 3);

/** The document with at least `rows` rows and `cols` columns (empty cells added; their
 *  original is empty, so only what is typed in them counts as an edit). */
export function withSize(doc: CsvDoc, rows: number, cols: number): CsvDoc {
	const columns = columnsFor(Math.max(cols, doc.columns.length), doc.columns);
	const out: Row[] = doc.rows.map((r) => ({ id: r.id, values: Object.fromEntries(columns.map((c) => [c.id, r.values[c.id] ?? ''])) }));
	while (out.length < rows) out.push({ id: newId('row'), values: Object.fromEntries(columns.map((c) => [c.id, ''])) });
	const original: CsvDoc['original'] = {};
	for (const r of out) original[r.id] = { ...(doc.original[r.id] ?? Object.fromEntries(columns.map((c) => [c.id, '']))) };
	return { ...doc, columns, rows: out, original };
}

/**
 * The document after its text was edited by hand: the text becomes the cells; columns and
 * rows keep their ids, titles and colours by position (so edit marks compare the same
 * places), new ones get new ids, ones no longer in the text go. Empty lines stay rows while
 * typing (a line is being written); the original stays as it was.
 */
export function docFromText(doc: CsvDoc, text: string): CsvDoc {
	const cells = parseCsv(text, doc.delimiter);
	const columns = columnsFor(Math.max(1, ...cells.map((r) => r.length)), doc.columns);
	const rows = cells.map((r, i) => ({ id: doc.rows[i]?.id ?? newId('row'), values: Object.fromEntries(columns.map((c, j) => [c.id, r[j] ?? ''])) }));
	return { ...doc, columns, rows };
}

/** Whether a cell differs from when the table was opened (a cell of a new row: from empty). */
export const isEdited = (doc: CsvDoc, rowId: string, columnId: string): boolean =>
	(doc.rows.find((r) => r.id === rowId)?.values[columnId] ?? '') !== (doc.original[rowId]?.[columnId] ?? '');

/** Every edited cell, row by row, for the list before downloading. */
export function changesOf(doc: CsvDoc): CellChange[] {
	const out: CellChange[] = [];
	doc.rows.forEach((r, i) =>
		doc.columns.forEach((c, j) => {
			const after = r.values[c.id] ?? '';
			const before = doc.original[r.id]?.[c.id] ?? '';
			if (after !== before) out.push({ row: i + 1, column: c.title || columnLetter(j), before, after });
		})
	);
	return out;
}

/** Whether a table holds nothing: every cell empty and no titles (e.g. the empty start table). */
export const isBlankDoc = (doc: CsvDoc): boolean => !hasTitles(doc) && cellsOf(doc).every((r) => r.every((v) => v === ''));

/** The document with its present values as the new original (no edit marks). */
export const acceptChanges = (doc: CsvDoc): CsvDoc => ({ ...doc, original: Object.fromEntries(doc.rows.map((r) => [r.id, { ...r.values }])) });

/** A file name for downloading: the document's name made safe, with .csv (or the ending given:
 *  jsonl, xml); an ending the name already has is replaced. */
export const fileNameOf = (doc: Pick<CsvDoc, 'name'>, ext = 'csv'): string =>
	`${(doc.name.trim() || 'table').replace(/[\\/:*?"<>|]+/g, '-').replace(/\.(csv|jsonl|xml)$/i, '')}.${ext}`;

/** A file's name without its .csv / .tsv / .txt ending (the document's name). */
export const nameFromFile = (fileName: string): string => fileName.replace(/\.(csv|tsv|txt)$/i, '') || 'table';

// ---- kept in this browser ----------------------------------------------------------------

const isText = (v: unknown): v is string => typeof v === 'string';
const isRecordOfText = (v: unknown): v is Record<string, string> =>
	!!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v as object).every(isText);

/** Reads a stored document; null when it is missing or not one (a broken entry is ignored). */
export function readDoc(data: unknown): CsvDoc | null {
	const d = data as Partial<CsvDoc> | null;
	if (!d || typeof d !== 'object' || !Array.isArray(d.columns) || !Array.isArray(d.rows)) return null;
	const columns = d.columns.filter((c): c is Column => !!c && isText(c.id) && isText(c.title) && isText(c.color));
	const rows = d.rows.filter((r): r is Row => !!r && isText(r.id) && isRecordOfText(r.values));
	if (!columns.length) return null;
	const original: CsvDoc['original'] = {};
	if (d.original && typeof d.original === 'object') for (const [k, v] of Object.entries(d.original)) if (isRecordOfText(v)) original[k] = v;
	const delimiter = DELIMITERS.some((x) => x.value === d.delimiter) ? (d.delimiter as Delimiter) : ',';
	return { name: isText(d.name) ? d.name : 'table', delimiter, columns, rows, original };
}

/** A copy saved in this browser under a name. */
export interface SavedTable {
	id: string;
	name: string;
	savedAt: string; // ISO time
	doc: CsvDoc;
}

/** Reads the list of saved copies (stored JSON text); broken entries are left out. */
export function readSavedList(text: string | null): SavedTable[] {
	try {
		const list = JSON.parse(text ?? '[]');
		if (!Array.isArray(list)) return [];
		return list.flatMap((s) => {
			const doc = readDoc(s?.doc);
			return doc && isText(s.id) && isText(s.name) ? [{ id: s.id, name: s.name, savedAt: isText(s.savedAt) ? s.savedAt : '', doc }] : [];
		});
	} catch {
		return [];
	}
}

/** The list with `doc` saved under `name`: over the copy with that name, else added first. */
export function saveInList(list: SavedTable[], name: string, doc: CsvDoc, now = new Date()): SavedTable[] {
	// a deep copy: later edits of the open table (titles included) don't reach the saved one
	const entry = { name, savedAt: now.toISOString(), doc: { ...(JSON.parse(JSON.stringify(doc)) as CsvDoc), name } };
	const same = list.find((s) => s.name === name);
	return same ? list.map((s) => (s === same ? { ...s, ...entry } : s)) : [{ id: newId('saved'), ...entry }, ...list];
}
