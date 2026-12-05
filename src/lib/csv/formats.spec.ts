// Tests for formats.ts: when JSON Lines / XML are possible, and what they write.
import { describe, it, expect } from 'vitest';
import { keysProblem, isNumberColumn, toJsonl, toXml, isXmlName, xmlEscape } from './formats';
import { fileNameOf, type Column, type Row } from './csv';

const col = (id: string, title: string): Column => ({ id, title, color: '#000000' });
const row = (id: string, values: Record<string, string>): Row => ({ id, values });
const doc = (titles: string[], cells: string[][], name = 'people') => {
	const columns = titles.map((t, i) => col(`c${i}`, t));
	return { name, columns, rows: cells.map((r, j) => row(`r${j}`, Object.fromEntries(columns.map((c, i) => [c.id, r[i] ?? ''])))) };
};

describe('keysProblem', () => {
	it('is null when every column has a unique title', () => {
		expect(keysProblem(doc(['name', 'age'], []))).toBeNull();
	});
	it('names the columns without a title', () => {
		expect(keysProblem(doc(['name', '', ' '], []))).toBe('columns B, C have no title');
		expect(keysProblem(doc(['', 'age'], []))).toBe('column A has no title');
	});
	it('names titles used twice (after trimming)', () => {
		expect(keysProblem(doc(['name', 'name ', 'age'], []))).toBe('the title "name" is used more than once');
	});
});

describe('isNumberColumn', () => {
	it('takes columns of plain numbers, empty cells allowed', () => {
		expect(isNumberColumn(['42', '-3.5', '1.50', '', '1e3', '0'])).toBe(true);
	});
	it('leaves codes, signs, decimal commas and words as text', () => {
		for (const bad of ['007', '+1', ' 1', 'NaN', '1,5', '.5', 'x']) expect(isNumberColumn(['1', bad])).toBe(false);
		expect(isNumberColumn(['', ''])).toBe(false);
	});
});

describe('toJsonl', () => {
	const d = doc(['name', 'age', 'id', 'lat'], [['Ada', '36', '007', '39.9250'], ['Alan "T"', '', '8', '32.8']]);
	it('writes one object per row, values as text', () => {
		expect(toJsonl(d)).toBe('{"name":"Ada","age":"36","id":"007","lat":"39.9250"}\n{"name":"Alan \\"T\\"","age":"","id":"8","lat":"32.8"}');
	});
	it('writes whole columns of numbers as numbers when asked (empty: null), never a mix', () => {
		const lines = toJsonl(d, true).split('\n').map((l) => JSON.parse(l));
		expect(lines[0]).toEqual({ name: 'Ada', age: 36, id: '007', lat: 39.925 });
		expect(lines[1]).toEqual({ name: 'Alan "T"', age: null, id: '8', lat: 32.8 });
	});
	it('follows the shown column order', () => {
		const swapped = { ...d, columns: [d.columns[1], d.columns[0], d.columns[2]] };
		expect(Object.keys(JSON.parse(toJsonl(swapped).split('\n')[0]))).toEqual(['age', 'name', 'id']);
	});
});

describe('toXml', () => {
	it('uses the titles as element names when they are valid', () => {
		const xml = toXml(doc(['name', 'age'], [['Ada & co', '<36>']]));
		expect(xml).toBe(
			'<?xml version="1.0" encoding="UTF-8"?>\n<table name="people">\n  <row>\n    <name>Ada &amp; co</name>\n    <age>&lt;36&gt;</age>\n  </row>\n</table>\n'
		);
	});
	it('writes <field name> for every value when a title is no XML name', () => {
		const xml = toXml(doc(['first name', 'age'], [['Ada', '36']]));
		expect(xml).toContain('<field name="first name">Ada</field>');
		expect(xml).toContain('<field name="age">36</field>');
	});
	it('leaves out characters XML forbids', () => {
		expect(xmlEscape('a\u0001b"')).toBe('ab&quot;');
	});
	it('knows XML names', () => {
		expect(isXmlName('age')).toBe(true);
		expect(isXmlName('_a.b-c1')).toBe(true);
		for (const n of ['1st', 'first name', 'xmlThing', 'a:b', '']) expect(isXmlName(n)).toBe(false);
	});
});

describe('fileNameOf with an ending', () => {
	it('replaces the ending', () => {
		expect(fileNameOf({ name: 'people.csv' }, 'jsonl')).toBe('people.jsonl');
		expect(fileNameOf({ name: 'people' }, 'xml')).toBe('people.xml');
		expect(fileNameOf({ name: 'people.xml' })).toBe('people.csv');
	});
});
