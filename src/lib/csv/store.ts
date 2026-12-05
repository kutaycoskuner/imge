// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-05
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// store.ts -- the CSV editor's state in the browser, shared by its page
// (routes/csv_editor/+page.svelte) and its Esc menu tabs (CsvSavedMenu, CsvHelpMenu):
//   - the open table (`csvDoc`), kept in localStorage after every change, so a reload or a
//     later visit continues where you were (a first visit, or one that kept only an empty
//     table, opens the first example table, static/data/csv/index.json); the view too
//   - copies saved under a name (`savedTables`): save, open, download, delete
//   - files: open (upload or drop; delimiter detected), download as CSV, JSON Lines or XML
//     (the page asks first and lists the edited cells; the last two need unique titles,
//     formats.ts)
//   - messages: `csvStatus` for the page's status line, and the same text for a moment in
//     the hint line (assistanceMsg), as the graph editor and the keyboard page do
// Replacing a table that changed since it was opened, saved or downloaded asks first.
// Data and rules: csv.ts. Details: docs/csv-editor.md
// -----------------------------------------------------------------------------------------

import { writable, get } from 'svelte/store';
import { assistanceMsg } from '../../stores/imge_main';
import {
	DOC_KEY,
	SAVED_KEY,
	DELIMITERS,
	type CsvDoc,
	type SavedTable,
	emptyDoc,
	readDoc,
	readSavedList,
	saveInList,
	parseCsv,
	detectDelimiter,
	docFromCells,
	nameFromFile,
	fileNameOf,
	toCsv,
	acceptChanges,
	firstRowAsTitles,
	isBlankDoc
} from './csv';
import { EXPORT_FORMATS, keysProblem, toJsonl, toXml, type ExportFormat } from './formats';

export type CsvView = 'table' | 'split' | 'text';
export const VIEW_KEY = 'imge.csvEditor.view';
/** The views, in the order the toolbar's view button goes through them. */
export const VIEWS: { id: CsvView; label: string }[] = [
	{ id: 'split', label: 'Split: table and text side by side' },
	{ id: 'table', label: 'Table only' },
	{ id: 'text', label: 'Text only' }
];

/** The open table. */
export const csvDoc = writable<CsvDoc>(emptyDoc());
/** Copies saved in this browser, newest first. */
export const savedTables = writable<SavedTable[]>([]);
/** The last thing that happened (opened, saved, downloaded ...), for the status line. */
export const csvStatus = writable('');
/** Table / Split / Text. */
export const csvView = writable<CsvView>('split');
/** The open table as it was when opened, saved or downloaded (to know whether replacing it loses changes). */
export const cleanSnapshot = writable('');

/** What counts for "changed since": the name, delimiter, columns and cells (not the edit marks). */
export const snapshotOf = (d: CsvDoc): string => JSON.stringify({ name: d.name, delimiter: d.delimiter, columns: d.columns, rows: d.rows });
/** Whether the open table changed since it was opened, saved or downloaded. */
export const isDirty = (): boolean => snapshotOf(get(csvDoc)) !== get(cleanSnapshot);

const store = (key: string, value: string) => {
	try {
		localStorage.setItem(key, value);
	} catch {
		// storage blocked (private window): nothing is kept, files still work
	}
};

let hintTimer: ReturnType<typeof setTimeout> | undefined;
/** Says what happened: in the status line, and for a moment in the hint line. */
export function say(message: string): void {
	csvStatus.set(message);
	assistanceMsg.set(message);
	clearTimeout(hintTimer);
	hintTimer = setTimeout(() => assistanceMsg.set(''), 2500);
}

/**
 * Restores the open table, the saved copies and the view from this browser (an empty table on
 * a first visit or when storage is blocked), then keeps them stored after every change.
 *
 * Returns:
 *     A function that stops storing.
 */
export function startCsvPage(): () => void {
	let first = true; // nothing kept (or only an empty table): the first example opens, to show how it's used
	try {
		const kept = readDoc(JSON.parse(localStorage.getItem(DOC_KEY) ?? 'null'));
		first = !kept || isBlankDoc(kept);
		csvDoc.set(kept ?? emptyDoc());
		savedTables.set(readSavedList(localStorage.getItem(SAVED_KEY)));
		const v = localStorage.getItem(VIEW_KEY);
		if (VIEWS.some((x) => x.id === v)) csvView.set(v as CsvView);
	} catch {
		// a broken entry: start with what is there
	}
	cleanSnapshot.set(snapshotOf(get(csvDoc)));
	if (first) listCsvExamples().then(([example]) => example && openCsvExample(example, false));
	const stops = [csvDoc.subscribe((d) => store(DOC_KEY, JSON.stringify(d))), csvView.subscribe((v) => store(VIEW_KEY, v))];
	return () => stops.forEach((s) => s());
}

/** An example table listed in static/data/csv/index.json. */
export interface CsvExample {
	name: string;
	file: string; // under data/
	description: string;
	titles?: boolean; // its first row is a header row: it becomes the column titles
}

/** The example tables ([] when the list can't be read). */
export async function listCsvExamples(): Promise<CsvExample[]> {
	try {
		return (await (await fetch('data/csv/index.json')).json()).examples ?? [];
	} catch {
		return [];
	}
}

/** Opens an example table (asks first when the open one has changes, unless `ask` is false). */
export async function openCsvExample(example: CsvExample, ask = true): Promise<boolean> {
	try {
		const response = await fetch(`data/${example.file}`);
		if (!response.ok) throw new Error(String(response.status));
		const text = await response.text();
		const delimiter = detectDelimiter(text);
		let next = docFromCells(parseCsv(text, delimiter), nameFromFile(example.file.split('/').pop() ?? example.name), delimiter);
		if (example.titles) next = firstRowAsTitles(next);
		if (!ask) cleanSnapshot.set(snapshotOf(get(csvDoc)));
		return replaceDoc(next, `Opened the example "${example.name}"`);
	} catch {
		say(`Couldn't load the example "${example.name}"`);
		return false;
	}
}

/** Replaces the open table, asking first when it changed since opened, saved or downloaded. */
export function replaceDoc(next: CsvDoc, message: string): boolean {
	if (isDirty() && !confirm('Replace the open table? Its changes are not saved under a name or downloaded.')) return false;
	csvDoc.set(next);
	cleanSnapshot.set(snapshotOf(next));
	say(message);
	return true;
}

/** A new empty table (3 × 3). */
export const newTable = (): boolean => replaceDoc(emptyDoc(), 'New table');

/** Opens a CSV file (.csv, .tsv, .txt): its delimiter detected, empty lines left out. */
export async function openCsvFile(file: File): Promise<boolean> {
	const text = await file.text();
	const delimiter = detectDelimiter(text);
	const next = docFromCells(parseCsv(text, delimiter), nameFromFile(file.name), delimiter);
	const label = DELIMITERS.find((d) => d.value === delimiter)?.label ?? delimiter;
	return replaceDoc(next, `Opened ${file.name}: ${next.rows.length} rows, ${next.columns.length} columns (${label})`);
}

/** Lets the user pick a file to open. */
export function pickCsvFile(): void {
	const input = document.createElement('input');
	input.type = 'file';
	input.accept = '.csv,.tsv,.txt,text/csv,text/plain';
	input.onchange = () => {
		const file = input.files?.[0];
		if (file) openCsvFile(file);
	};
	input.click();
}

/** Saves text as a file in the browser's downloads. */
function saveFile(text: string, fileName: string, mime = 'text/csv'): void {
	const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
}

/**
 * Downloads the open table (the page asks first, listing the edited cells).
 *
 * Args:
 *     withTitles: CSV: write the column titles as the first row.
 *     clearMarks: the downloaded values become the original (no edit marks).
 *     format: csv, jsonl or xml (the last two only when keysProblem finds none; else CSV).
 *     numbers: JSON Lines: plain numbers as numbers.
 */
export function downloadOpen(withTitles: boolean, clearMarks: boolean, format: ExportFormat = 'csv', numbers = false): void {
	const doc = get(csvDoc);
	const use = format !== 'csv' && keysProblem(doc) ? 'csv' : format;
	const kind = EXPORT_FORMATS.find((f) => f.id === use)!;
	const text = use === 'jsonl' ? toJsonl(doc, numbers) : use === 'xml' ? toXml(doc) : toCsv(doc, withTitles);
	saveFile(text, fileNameOf(doc, kind.ext), kind.mime);
	if (clearMarks) csvDoc.set(acceptChanges(doc));
	cleanSnapshot.set(snapshotOf(get(csvDoc)));
	say(`Downloaded ${fileNameOf(doc, kind.ext)}`);
}

/** Saves a copy of the open table in this browser under a name (given by the Saved tab, or
 *  asked, the table's name first); asks before saving over a copy of that name. */
export function saveOpenTable(given?: string): boolean {
	const doc = get(csvDoc);
	const name = (given ?? prompt('Save in this browser under the name:', doc.name) ?? '').trim();
	if (!name) return false;
	if (get(savedTables).some((s) => s.name === name) && !confirm(`"${name}" is saved already. Save over it?`)) return false;
	csvDoc.update((d) => ({ ...d, name }));
	savedTables.update((list) => saveInList(list, name, get(csvDoc)));
	store(SAVED_KEY, JSON.stringify(get(savedTables)));
	cleanSnapshot.set(snapshotOf(get(csvDoc)));
	say(`Saved "${name}" in this browser`);
	return true;
}

const savedById = (id: string) => get(savedTables).find((s) => s.id === id);

/** Opens a saved copy (its own titles, colours and edit marks). */
export function openSavedTable(id: string): boolean {
	const entry = savedById(id);
	return !!entry && replaceDoc(JSON.parse(JSON.stringify(entry.doc)), `Opened "${entry.name}" from this browser`);
}

/** Downloads a saved copy as it is (no titles row). */
export function downloadSavedTable(id: string): void {
	const entry = savedById(id);
	if (!entry) return;
	saveFile(toCsv(entry.doc), fileNameOf(entry.doc));
	say(`Downloaded ${fileNameOf(entry.doc)}`);
}

/** Deletes a saved copy (asks first). */
export function deleteSavedTable(id: string): boolean {
	const entry = savedById(id);
	if (!entry || !confirm(`Delete "${entry.name}" from this browser?`)) return false;
	savedTables.update((list) => list.filter((s) => s.id !== id));
	store(SAVED_KEY, JSON.stringify(get(savedTables)));
	say(`Deleted "${entry.name}"`);
	return true;
}
