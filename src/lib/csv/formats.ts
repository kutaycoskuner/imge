// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-05
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// formats.ts -- the CSV editor's other download formats, pure and testable: JSON Lines (one
// object per row) and XML (one element per row). Both need a name for every value, so they
// are offered only when every column has a title and no two titles are the same
// (`keysProblem` says why not otherwise). Values stay text, as in the CSV; JSON Lines can
// write columns of numbers as numbers when asked (a whole column or none of it, so a column
// never mixes types; a column with codes like 007 stays text). XML uses the titles as element names when all of them are valid names, otherwise
// <field name="..."> for every value. Used by: store.ts (downloadOpen), the page's download
// dialog. Details: docs/csv-editor.md
// -----------------------------------------------------------------------------------------

import { cellsOf, columnLetter, type CsvDoc } from './csv';

export type ExportFormat = 'csv' | 'jsonl' | 'xml';

/** The download formats, in the order the dialog shows them. */
export const EXPORT_FORMATS: { id: ExportFormat; label: string; ext: string; mime: string }[] = [
	{ id: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv' },
	{ id: 'jsonl', label: 'JSON Lines', ext: 'jsonl', mime: 'application/jsonl' },
	{ id: 'xml', label: 'XML', ext: 'xml', mime: 'application/xml' }
];

type Doc = Pick<CsvDoc, 'name' | 'columns' | 'rows'>;

/**
 * Why the table can't be written as JSON Lines or XML, or null when it can: every column
 * needs a title of its own, and no two titles may be the same (after trimming).
 */
export function keysProblem(doc: Pick<CsvDoc, 'columns'>): string | null {
	const titles = doc.columns.map((c) => c.title.trim());
	const untitled = titles.map((t, i) => (t ? '' : columnLetter(i))).filter(Boolean);
	if (untitled.length) return `column${untitled.length > 1 ? 's' : ''} ${untitled.join(', ')} ${untitled.length > 1 ? 'have' : 'has'} no title`;
	const seen = new Set<string>();
	const twice = [...new Set(titles.filter((t) => (seen.has(t) ? true : (seen.add(t), false))))];
	if (twice.length) return `the title${twice.length > 1 ? 's' : ''} ${twice.map((t) => `"${t}"`).join(', ')} ${twice.length > 1 ? 'are' : 'is'} used more than once`;
	return null;
}

/** A number as JSON writes one: no leading zeros (007 is a code, not a number), no +, no spaces. */
const PLAIN_NUMBER = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/;

/**
 * Whether a column is one of numbers: at least one value, and every non-empty value a plain
 * number (1.50 is one; 007, +1, 1,5 and words aren't).
 */
export function isNumberColumn(values: string[]): boolean {
	const filled = values.filter((v) => v !== '');
	return filled.length > 0 && filled.every((v) => PLAIN_NUMBER.test(v) && Number.isFinite(Number(v)));
}

/**
 * The table as JSON Lines: one object per row, keys = the column titles in the shown order.
 *
 * Args:
 *     doc: the table (its titles must pass keysProblem).
 *     numbers: columns of numbers (isNumberColumn) written as numbers, their empty cells as
 *         null; every other column stays text, so a column never mixes the two.
 */
export function toJsonl(doc: Doc, numbers = false): string {
	const keys = doc.columns.map((c) => c.title.trim());
	const cells = cellsOf(doc);
	const asNumber = keys.map((_, i) => numbers && isNumberColumn(cells.map((r) => r[i])));
	return cells
		.map((r) => JSON.stringify(Object.fromEntries(keys.map((k, i) => [k, asNumber[i] ? (r[i] === '' ? null : Number(r[i])) : r[i]]))))
		.join('\n');
}

/** Characters XML 1.0 doesn't allow at all (control characters other than tab and line breaks). */
const XML_FORBIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;

/** Text made safe inside an XML element or a quoted attribute. */
export const xmlEscape = (text: string): string =>
	text.replace(XML_FORBIDDEN, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** Whether a title can be an XML element name as it is (letters, digits, _ - .; not starting with xml). */
export const isXmlName = (name: string): boolean => /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(name) && !/^xml/i.test(name);

/**
 * The table as XML: <table name="..."> with a <row> per row; the values in elements named
 * after the titles when every title is a valid XML name, else <field name="title"> each.
 */
export function toXml(doc: Doc): string {
	const keys = doc.columns.map((c) => c.title.trim());
	const named = keys.every(isXmlName);
	const value = (k: string, v: string) => (named ? `<${k}>${xmlEscape(v)}</${k}>` : `<field name="${xmlEscape(k)}">${xmlEscape(v)}</field>`);
	const rows = cellsOf(doc).map((cells) => `  <row>\n${keys.map((k, i) => `    ${value(k, cells[i])}`).join('\n')}\n  </row>`);
	return ['<?xml version="1.0" encoding="UTF-8"?>', `<table name="${xmlEscape(doc.name.trim() || 'table')}">`, ...rows, '</table>', ''].join('\n');
}
