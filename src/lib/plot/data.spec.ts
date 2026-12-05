// Tests for data.ts (Data mode: reading files, numeric columns, series, fitting) and the
// view's own y scale (view.ts ppuY).
import { describe, it, expect } from 'vitest';
import { readDataFile, numericColumns, seriesOf, categoriesOf, isDiscrete, barLayout, dataBounds, fitView, nearestPoint, toNumber, firstRowIsHeader, tableFromCells, ROW_NUMBER, type DataTable } from './data';
import { toScreen, toPlane, zoomAt, panBy, type View } from './view';

const ok = (r: DataTable | { error: string }): DataTable => {
	if ('error' in r) throw new Error(r.error);
	return r;
};

describe('readDataFile', () => {
	it('reads a CSV with a header row', () => {
		const t = ok(readDataFile('year,sales,city\n2020,10,Oslo\n2021,12.5,Rome\n', 'sales.csv'));
		expect(t.titles).toEqual(['year', 'sales', 'city']);
		expect(t.rows).toEqual([
			['2020', '10', 'Oslo'],
			['2021', '12.5', 'Rome']
		]);
		expect(numericColumns(t)).toEqual([true, true, false]);
	});
	it('gives letters when there is no header', () => {
		const t = ok(readDataFile('1,2\n3,4', 'plain.csv'));
		expect(t.titles).toEqual(['A', 'B']);
		expect(t.rows.length).toBe(2);
	});
	it('reads tabs, and semicolons with decimal commas', () => {
		expect(ok(readDataFile('x\ty\n1\t2', 'a.tsv')).titles).toEqual(['x', 'y']);
		const t = ok(readDataFile('t;v\n1;1,5\n2;-2,25', 'b.txt'));
		expect(t.decimalComma).toBe(true);
		expect(seriesOf(t, 0, 1).points).toEqual([
			[1, 1.5],
			[2, -2.25]
		]);
	});
	it('reads JSON arrays of objects (keys in the order met) and of rows', () => {
		const t = ok(readDataFile('[{"x":1,"y":2},{"x":2,"y":4,"note":"hi"}]', 'a.json'));
		expect(t.titles).toEqual(['x', 'y', 'note']);
		expect(t.rows).toEqual([
			['1', '2', ''],
			['2', '4', 'hi']
		]);
		expect(ok(readDataFile('[["x","y"],[1,2]]', 'b.json')).titles).toEqual(['x', 'y']);
		expect(ok(readDataFile('{"data":[{"a":1}]}', 'c.json')).titles).toEqual(['a']);
	});
	it('reads JSON Lines, and finds JSON by its first character', () => {
		expect(ok(readDataFile('{"a":1,"b":2}\n\n{"a":3,"b":4}\n', 'd.jsonl')).rows).toEqual([
			['1', '2'],
			['3', '4']
		]);
		expect(ok(readDataFile('[{"a":1}]', 'pasted.txt')).titles).toEqual(['a']);
	});
	it('says what is wrong', () => {
		expect(readDataFile('{"a":1}\nnot json', 'e.jsonl')).toEqual({ error: "line 2 isn't JSON" });
		expect('error' in readDataFile('{"a":1}', 'f.json')).toBe(true);
	});
});

describe('numbers and headers', () => {
	it('reads numbers strictly', () => {
		expect(toNumber(' 3.5 ')).toBe(3.5);
		expect(toNumber('1e3')).toBe(1000);
		expect(toNumber('')).toBeNaN();
		expect(toNumber('1,5')).toBeNaN();
		expect(toNumber('1,5', true)).toBe(1.5);
		expect(toNumber('Infinity')).toBeNaN();
	});
	it('takes the first row as a header only over numbers', () => {
		expect(firstRowIsHeader([['a', 'b'], ['1', '2']])).toBe(true);
		expect(firstRowIsHeader([['1', '2'], ['3', '4']])).toBe(false);
		expect(firstRowIsHeader([['Ann', 'Oslo'], ['Bo', 'Rome']])).toBe(false);
	});
	it('a column with an empty cell is still numeric; one word is enough to make it text', () => {
		const t = tableFromCells('t', [['x', 'y', 'z'], ['1', '', '1'], ['2', '5', 'n/a']], false);
		expect(numericColumns(t)).toEqual([true, true, false]);
	});
});

describe('series', () => {
	const t = tableFromCells('t', [['x', 'y'], ['1', '10'], ['', '20'], ['3', '30']], false);
	it('keeps rows where both are numbers, with their row numbers', () => {
		expect(seriesOf(t, 0, 1)).toEqual({ points: [[1, 10], [3, 30]], rows: [1, 3] });
	});
	it('uses the row number as x', () => {
		expect(seriesOf(t, ROW_NUMBER, 1).points).toEqual([[1, 10], [2, 20], [3, 30]]);
	});
	it('finds the nearest point within reach', () => {
		const s = [seriesOf(t, 0, 1)];
		const px = (x: number, y: number): [number, number] => [x * 10, y];
		expect(nearestPoint(s, px, 31, 29)).toEqual({ series: 0, point: [3, 30], row: 3 });
		expect(nearestPoint(s, px, 200, 200)).toBeNull();
	});
});

describe('discrete data: labels as X, bars', () => {
	const t = ok(readDataFile('month,sales,costs\nJan,85,90\nFeb,106,93\n,1,1\nMar,132,96\nFeb,5,5\n', 'm.csv'));
	it('a column of labels gives categories at 1, 2, 3 … in the order first met', () => {
		expect(categoriesOf(t, 0)).toEqual(['Jan', 'Feb', 'Mar']);
		expect(seriesOf(t, 0, 1)).toEqual({ points: [[1, 85], [2, 106], [3, 132], [2, 5]], rows: [1, 2, 4, 5] });
	});
	it('a column of numbers and the row number have no categories', () => {
		expect(categoriesOf(t, 1)).toBeNull();
		expect(categoriesOf(t, ROW_NUMBER)).toBeNull();
	});
	it('knows discrete from continuous X', () => {
		expect(isDiscrete([], true)).toBe(true);
		expect(isDiscrete([1, 2, 3, 4, 5, 6])).toBe(true);
		expect(isDiscrete(Array.from({ length: 31 }, (_, i) => 2000 + i))).toBe(false);
		expect(isDiscrete([0, 0.1, 0.2])).toBe(false);
		expect(isDiscrete([])).toBe(false);
	});
	it('lays bars out in a slot up to halfway to the neighbours, series side by side', () => {
		const one = barLayout([1, 2, 3], 1);
		expect(one.slot).toBe(1);
		expect(one.width).toBeCloseTo(0.8);
		expect(one.offsets).toEqual([0]);
		const two = barLayout([2000, 2010, 2020, 2010], 2);
		expect(two.slot).toBe(10);
		expect(two.width).toBeCloseTo(4);
		expect(two.offsets).toEqual([-2, 2]);
		expect(barLayout([5], 3).slot).toBe(1);
	});
});

describe('fitting and the y scale', () => {
	const size = { w: 1000, h: 500 };
	it('fits a rectangle with a scale per axis', () => {
		const b = dataBounds([[[2000, 10], [2020, 5000]]])!;
		const v = fitView(b, size, 0.1);
		const [l, top] = toScreen(v, size, 2000, 5000);
		const [r, bottom] = toScreen(v, size, 2020, 10);
		expect(l).toBeCloseTo(100);
		expect(r).toBeCloseTo(900);
		expect(top).toBeCloseTo(50);
		expect(bottom).toBeCloseTo(450);
	});
	it('gives a flat side some span', () => {
		const v = fitView({ x0: 1, x1: 1, y0: 5, y1: 5 }, size);
		expect(Number.isFinite(v.ppu) && Number.isFinite(v.ppuY!)).toBe(true);
	});
	it('has no bounds without points', () => {
		expect(dataBounds([[]])).toBeNull();
	});
	it('maps, zooms and pans with ppuY (and without it as before)', () => {
		const v: View = { cx: 0, cy: 0, ppu: 10, ppuY: 0.01 };
		const [px, py] = toScreen(v, size, 3, 2000);
		expect(toPlane(v, size, px, py)).toEqual([3, 2000]);
		const z = zoomAt(v, size, 700, 100, 2, [1e-9, 1e9]);
		expect(z.ppuY! / z.ppu).toBeCloseTo(0.001);
		expect(toPlane(z, size, 700, 100)[0]).toBeCloseTo(toPlane(v, size, 700, 100)[0]);
		expect(toPlane(z, size, 700, 100)[1]).toBeCloseTo(toPlane(v, size, 700, 100)[1]);
		expect(panBy(v, 0, 10).cy).toBeCloseTo(1000);
		expect(zoomAt({ cx: 0, cy: 0, ppu: 10 }, size, 0, 0, 2).ppuY).toBeUndefined();
	});
});
