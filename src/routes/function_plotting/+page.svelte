<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-12-05
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The function plotting page (/function_plotting): 2D plots on a canvas that fills the
	// window, with the graph editor's look: a Properties-style panel docked on the right
	// ("Function plotting (N)", folding sections, labelled rows, the colour picker; N or its
	// chevron hides it), the toolbar at the bottom left (hints in the hint line; its own buttons,
	// then open, image, download and settings in the order every page shares, $lib/toolbar.ts;
	// download: the data as .csv, or the functions' values), the mouse position at the bottom
	// right. Four modes (Plot section, Mode):
	//   - Functions: y = f(x), each with its colour; any name other than x is a parameter with
	//     a slider, ▶ moves it back and forth so the curve animates; hover shows the values
	//   - Linear map: a 2 × 2 matrix applied to the plane, animated from the identity; drag
	//     the tips of î and ĵ to set its columns; the determinant in words; presets
	//   The toolbar's grid button switches the grid between faint squares and dots (as the
	//   graph editor's dot grid).
	//   - Projection: drag u and v; the projection of u onto v's line, the perpendicular, the
	//     right angle, θ and the numbers (as the figures of "Immersive Linear Algebra");
	//     ▶ drops u onto v's line
	//   - Data: a table from a file dropped on the page or opened (.csv .tsv .txt .json
	//     .jsonl), or the CSV editor's open table; X = a column of numbers or the row number,
	//     every other column of numbers a series (lines / points, its colour); a scale per
	//     axis, fitted to the data; hover shows the nearest point. Math: $lib/plot/data.ts
	// Drag pans (or moves a handle), the wheel zooms around the mouse. Everything typed is
	// kept in this browser (localStorage: imge.plot.state; folded sections, hidden panel).
	// Math: $lib/plot/expr.ts (parser, no eval), view.ts, linear.ts, vectors.ts; drawing:
	// draw.ts; the panel's look: .properties-panel in static/styles/imge.css (shared with
	// the graph editor). Details: docs/function-plotting.md
	import { onMount, type Snippet } from 'svelte';
	import AssistanceMsg from '$lib/components/AssistanceMsg.svelte';
	import PropColor from '$lib/components/properties/PropColor.svelte';
	import PlotHelpMenu from '$lib/plot/PlotHelpMenu.svelte';
	import IconPlus from '$lib/icons/icon-plus.svelte';
	import IconMinus from '$lib/icons/icon-minus.svelte';
	import IconFit from '$lib/icons/icon-fit.svelte';
	import IconPlay from '$lib/icons/icon-play.svelte';
	import IconPause from '$lib/icons/icon-pause.svelte';
	import IconSidebarRight from '$lib/icons/icon-sidebar-right.svelte';
	import IconDotGrid from '$lib/icons/icon-dot-grid.svelte';
	import IconSquareGrid from '$lib/icons/icon-square-grid.svelte';
	import IconChevronRight from '$lib/icons/icon-chevron-right.svelte';
	import IconChevronLeft from '$lib/icons/icon-chevron-left.svelte';
	import IconChevronDown from '$lib/icons/icon-chevron-down.svelte';
	import { assistanceMsg, menuOpen, pageMenu } from '../../stores/imge_main';
	import { compile, isError } from '$lib/plot/expr';
	import { DEFAULT_VIEW, toPlane, toScreen, zoomAt, panBy, bounds, type View } from '$lib/plot/view';
	import { lerpMat, det, ease, describeDet, apply, PRESETS, type Mat2 } from '$lib/plot/linear';
	import { project, angle, length, dot, scalarProjection, type Vec } from '$lib/plot/vectors';
	import { analyze, derivative, oneSided, slopesDiffer, KIND_TEXT, type SpecialPoint } from '$lib/plot/calculus';
	import { drawGrid, drawCurve, drawPoint, drawGuide, drawLinear, drawProjection, drawMarks, drawSlope, drawSeries, drawBars, drawCategoryLabels, CURVE_COLORS, GRID_STYLES, SERIES_STYLES, type Theme, type GridStyle, type SeriesStyle } from '$lib/plot/draw';
	import { ACCEPTED, ACCEPTED_TEXT, MAX_ROWS, ROW_NUMBER, listPlotExamples, type PlotExample, readDataFile, tableFromCells, numericColumns, seriesOf, categoriesOf, isDiscrete, barLayout, dataBounds, fitView, nearestPoint, type DataTable } from '$lib/plot/data';
	import { DOC_KEY, readDoc, cellsOf, hasTitles, escapeCell } from '$lib/csv/csv';
	import { arrangeTools, COMMON_ICONS } from '$lib/toolbar';
	import IconUpload from '$lib/icons/icon-upload.svelte';

	type Mode = 'function' | 'linear' | 'projection' | 'data';
	// marks: continuity / differentiability marks on the plot; deriv: f' drawn dashed
	type Fn = { id: number; expr: string; color: string; on: boolean; marks: boolean; deriv: boolean };
	type Param = { value: number; min: number; max: number; playing: boolean };

	const STATE_KEY = 'imge.plot.state';
	const FOLDED_KEY = 'imge.plot.foldedSections';
	const PANEL_KEY = 'imge.plot.hidePanel';
	const MODES: { id: Mode; label: string }[] = [
		{ id: 'function', label: 'Functions' },
		{ id: 'linear', label: 'Linear map' },
		{ id: 'projection', label: 'Projection' },
		{ id: 'data', label: 'Data (CSV, JSON)' }
	];
	const DATA_KEY = 'imge.plot.data'; // the data table and its settings, apart (it can be big)
	const DATA_ZOOM: [number, number] = [1e-12, 1e12]; // data spans any size: zoom far either way
	const PARAM_PERIOD = 4; // seconds for a parameter to go min -> max -> min
	const STEP_SECONDS = 1.6; // identity -> map, u -> its projection
	const HANDLE_PX = 14; // how close a press must be to a tip to drag it

	let mode = $state<Mode>('function');
	let fns = $state<Fn[]>([
		{ id: 1, expr: 'a*sin(b*x)', color: CURVE_COLORS[0], on: true, marks: true, deriv: false },
		{ id: 2, expr: 'abs(x^2/4 - 1)', color: CURVE_COLORS[1], on: true, marks: true, deriv: false }
	]);
	// the slope as a line: at the mouse while it is over the plot, else at x0; playing sweeps x0
	let slope = $state({ on: false, x0: 1, playing: false }); // shown only when ticked
	const SWEEP_SECONDS = 8; // x0 across the view and back
	let params = $state<Record<string, Param>>({});
	let matrix = $state<Mat2>({ a: 1, b: 1, c: -0.5, d: 1 });
	let u = $state<Vec>([1.5, 2.5]);
	let w = $state<Vec>([3, 1]); // "v" on the page (v is taken by the view in the code)
	let t = $state(1); // linear map: 0 identity .. 1 the map
	let drop = $state(0); // projection: 0 u .. 1 u on v's line
	let stepPlaying = $state(false); // the linear map's or the projection's animation
	let views = $state<Record<Mode, View>>({ function: { ...DEFAULT_VIEW }, linear: { ...DEFAULT_VIEW, ppu: 70 }, projection: { ...DEFAULT_VIEW, ppu: 70 }, data: { ...DEFAULT_VIEW, ppuY: 60 } });
	let hoverX = $state<number | null>(null);
	let mouse = $state<[number, number] | null>(null);
	// the plot is a frame in the middle of the page: resizable by its edges and corners, always
	// centred (a drag on one edge moves the opposite one too), between FRAME_MIN and the space
	// there is (`area`: between the toolbar, the top links, the panel and the bottom line)
	const FRAME_MIN = { w: 320, h: 220 };
	// the start size (and double-click on an edge): wide, as chosen on a 1920 × 1040 window; on
	// a smaller window or with the panel open it shrinks to the space there is
	const FRAME_DEFAULT = { w: 1806, h: 754 };
	const FRAME_BORDER = 1; // px, each side
	let area = $state({ w: 0, h: 0 });
	let frameSize = $state({ ...FRAME_DEFAULT });
	const clampTo = (v: number, lo: number, hi: number) => Math.round(Math.max(Math.min(lo, hi), Math.min(v, hi)));
	let shownFrame = $derived({ w: clampTo(frameSize.w, FRAME_MIN.w, area.w), h: clampTo(frameSize.h, FRAME_MIN.h, area.h) });
	let size = $derived(area.w && area.h ? { w: shownFrame.w - 2 * FRAME_BORDER, h: shownFrame.h - 2 * FRAME_BORDER } : { w: 0, h: 0 });
	let themeTick = $state(0);
	let panelShown = $state(true);
	let grid = $state<GridStyle>('squares'); // faint squares or the graph editor's dots (toolbar)
	let folded = $state<Record<string, boolean>>({});
	let canvas: HTMLCanvasElement;
	let ready = false;

	// ---- functions and their parameters -----------------------------------------------------

	let compiled = $derived(fns.map((f) => compile(f.expr)));
	let paramNames = $derived([...new Set(compiled.flatMap((c) => (isError(c) ? [] : c.params)))].sort());

	// a new name gets a slider (1 in -5 .. 5); names no longer used keep their settings
	$effect(() => {
		for (const name of paramNames) if (!params[name]) params[name] = { value: 1, min: -5, max: 5, playing: false };
	});

	const paramValues = () => Object.fromEntries(paramNames.map((n) => [n, params[n]?.value ?? NaN]));
	// each function as f(x) with the parameters' values now (null: not plottable)
	let curves = $derived.by(() => {
		const values = Object.fromEntries(paramNames.map((n) => [n, params[n]?.value ?? NaN]));
		return compiled.map((c) => (isError(c) ? null : (x: number) => c.fn(x, values)));
	});
	// where each function isn't continuous or differentiable, on the visible part of the plot
	let visible = $derived(size.w && size.h ? bounds(views.function, size) : { x0: -5, x1: 5, y0: -5, y1: 5 });
	let analyses = $derived(
		mode !== 'function' ? fns.map(() => [] as SpecialPoint[]) : fns.map((f, i) => (f.on && curves[i] && (f.marks || f.deriv) ? analyze(curves[i]!, visible.x0, visible.x1) : []))
	);
	// where the slope is shown: the mouse over the plot, else x0
	let slopeX = $derived(hoverX ?? slope.x0);
	// each function's value and one-sided slopes there
	let slopes = $derived(
		fns.map((f, i) => {
			const g = curves[i];
			if (!f.on || !g) return null;
			const y = g(slopeX);
			// continuous at x? (no slope across a jump or a hole: f must meet its neighbours)
			const e = 1e-6 * (1 + Math.abs(slopeX));
			const near = (z: number) => Math.abs(z - y) <= 1e-3 * (1 + Math.abs(y));
			const continuous = Number.isFinite(y) && near(g(slopeX - e)) && near(g(slopeX + e));
			return { y, continuous, ...oneSided(g, slopeX) };
		})
	);
	let nextId = 3;
	function addFunction() {
		const used = new Set(fns.map((f) => f.color));
		fns.push({ id: nextId++, expr: '', color: CURVE_COLORS.find((c) => !used.has(c)) ?? CURVE_COLORS[fns.length % CURVE_COLORS.length], on: true, marks: true, deriv: false });
	}
	const removeFunction = (id: number) => (fns = fns.filter((f) => f.id !== id));

	// ---- linear map and projection ------------------------------------------------------------

	let shown = $derived(lerpMat(matrix, ease(t)));
	let shownDet = $derived(det(shown));
	let proj = $derived(project(u, w));
	let theta = $derived(angle(u, w));
	const fmt = (v: number) => (!Number.isFinite(v) ? '—' : Math.abs(v) < 5e-7 ? '0' : Number(v.toFixed(3)).toString());
	const fmtVec = (p: Vec) => `(${fmt(p[0])}, ${fmt(p[1])})`;

	/** Play the step animation of the mode (linear map: identity → map; projection: u → its projection). */
	function playStep() {
		if (mode === 'linear' && t >= 1) t = 0;
		if (mode === 'projection' && drop >= 1) drop = 0;
		stepPlaying = true;
	}
	function resetStep() {
		stepPlaying = false;
		if (mode === 'linear') t = 0;
		else drop = 0;
	}

	// ---- data: a table from a file (dropped or picked) or the CSV editor ---------------------

	type SeriesConf = { on: boolean; color: string };
	let table = $state<DataTable | null>(null);
	let dataX = $state(ROW_NUMBER); // the X column, or the row number
	let dataStyle = $state<SeriesStyle>('both');
	let seriesConf = $state<SeriesConf[]>([]); // per column: shown, colour
	let dataError = $state('');
	let dropping = $state(false);
	let needFit = $state(false); // fit the view once the canvas has a size
	let mousePx = $state<[number, number] | null>(null);

	let numeric = $derived(table ? numericColumns(table) : []);
	let yColumns = $derived(numeric.flatMap((n, i) => (n && i !== dataX ? [i] : [])));
	let textColumns = $derived(table ? table.titles.filter((_, i) => !numeric[i] && i !== dataX) : []);
	let shownSeries = $derived(table ? yColumns.filter((i) => seriesConf[i]?.on).map((i) => ({ column: i, color: seriesConf[i].color, ...seriesOf(table!, dataX, i) })) : []);
	// X as labels (months, cities): their names along the axis, at 1, 2, 3 …
	let categories = $derived(table ? categoriesOf(table, dataX) : null);
	// bars: a slot per x, the series side by side in it (data.ts barLayout)
	let bars = $derived(barLayout(shownSeries.flatMap((s) => s.points.map((p) => p[0])), shownSeries.length));
	// hover finds a bar by its top's middle, a point or line by the point itself
	let hoverSeries = $derived(
		dataStyle === 'bars' ? shownSeries.map((s, k) => ({ ...s, points: s.points.map(([x, y]) => [x + bars.offsets[k], y] as [number, number]) })) : shownSeries
	);
	let dataHover = $derived(
		mode === 'data' && mousePx && size.w ? nearestPoint(hoverSeries, (x, y) => toScreen(views.data, size, x, y), mousePx[0], mousePx[1], dataStyle === 'bars' ? 24 : 14) : null
	);

	/** The style that fits X: bars for discrete X (labels, or few whole numbers), lines and
	 *  points for continuous X in order (a time series), points for X in any order. */
	function styleFor(t: DataTable, x: number): SeriesStyle {
		const cats = categoriesOf(t, x);
		const xs = x === ROW_NUMBER ? t.rows.map((_, i) => i + 1) : cats ? [] : seriesOf(t, x, x).points.map((p) => p[0]);
		if (isDiscrete(xs, !!cats)) return 'bars';
		return xs.every((v, i) => i === 0 || v >= xs[i - 1]) ? 'both' : 'points';
	}

	/** X at first: a first column of labels (Jan, Feb … / city names) when it is filled;
	 *  else the first column of numbers when there are two or more; else the row number. */
	function firstX(t: DataTable, nums: boolean[]): number {
		if (!nums[0] && t.rows.length && t.rows.every((r) => (r[0] ?? '').trim() !== '')) return 0;
		return nums.filter(Boolean).length >= 2 ? nums.indexOf(true) : ROW_NUMBER;
	}

	function setX(x: number) {
		dataX = x;
		if (table) dataStyle = styleFor(table, x);
		needFit = true;
	}

	/** Shows a table: X as firstX picks it, the style as styleFor (bars for discrete X), every
	 *  other numeric column a series in its own colour; the view fits it. */
	function showTable(t: DataTable, message: string) {
		const nums = numericColumns(t);
		const count = nums.filter(Boolean).length;
		if (!count) {
			dataError = `No column of numbers in ${t.name}: ${t.titles.join(', ')}`;
			return hint(dataError);
		}
		table = t;
		dataError = '';
		dataX = firstX(t, nums);
		dataStyle = styleFor(t, dataX);
		let k = 0;
		seriesConf = t.titles.map((_, i) => ({ on: nums[i], color: nums[i] ? CURVE_COLORS[k++ % CURVE_COLORS.length] : CURVE_COLORS[0] }));
		mode = 'data';
		needFit = true;
		hint(`${message}${t.rows.length >= MAX_ROWS ? ` (the first ${MAX_ROWS} rows)` : ''}`);
	}

	async function openDataFile(file: File) {
		const read = readDataFile(await file.text(), file.name);
		if ('error' in read) {
			dataError = `Can't read ${file.name}: ${read.error}`;
			mode = 'data';
			return hint(dataError);
		}
		showTable(read, `Plotting ${file.name}: ${read.rows.length} rows, ${read.titles.length} columns`);
	}

	function pickDataFile() {
		const input = document.createElement('input');
		input.type = 'file';
		input.accept = ACCEPTED;
		input.onchange = () => input.files?.[0] && openDataFile(input.files[0]);
		input.click();
	}

	/** The table open in the CSV editor (kept in this browser), its titles when it has some. */
	function fromCsvEditor() {
		let doc = null;
		try {
			doc = readDoc(JSON.parse(localStorage.getItem(DOC_KEY) ?? 'null'));
		} catch {
			// nothing readable kept
		}
		if (!doc) return hint('No table in the CSV editor yet: open one there first');
		const titles = hasTitles(doc) ? doc.columns.map((c) => c.title) : undefined;
		showTable(tableFromCells(`${doc.name} (CSV editor)`, cellsOf(doc), doc.delimiter === ';', titles), `Plotting "${doc.name}" from the CSV editor`);
	}

	// sample data (static/data/plot/index.json): one file per accepted format, a click plots it
	let examples = $state<PlotExample[]>([]);
	const fileOf = (ex: PlotExample) => ex.file.split('/').pop() ?? ex.file; // its file name, for downloading
	async function openExample(ex: PlotExample) {
		try {
			const response = await fetch(`data/${ex.file}`);
			if (!response.ok) throw new Error(String(response.status));
			const read = readDataFile(await response.text(), ex.file.split('/').pop() ?? ex.name);
			if ('error' in read) throw new Error(read.error);
			showTable(read, `Plotting the sample "${ex.name}"`);
		} catch (e) {
			dataError = `Couldn't load the sample "${ex.name}" (${(e as Error).message})`;
			hint(dataError);
		}
	}

	function fitData() {
		const b = dataBounds(shownSeries.map((s) => s.points));
		if (!b || !size.w || !size.h) return;
		// bars stand on 0 and reach half a slot past the first and last x
		if (dataStyle === 'bars') {
			b.y0 = Math.min(b.y0, 0);
			b.y1 = Math.max(b.y1, 0);
			b.x0 -= bars.slot / 2;
			b.x1 += bars.slot / 2;
		}
		views.data = fitView(b, size, 0.06);
	}
	$effect(() => {
		if (needFit && size.w && size.h && shownSeries.length) {
			needFit = false;
			fitData();
		}
	});

	// a file dropped anywhere on the page is plotted (Data mode)
	const hasFiles = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
	function onDragOver(e: DragEvent) {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dropping = true;
	}
	function onDrop(e: DragEvent) {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dropping = false;
		const file = e.dataTransfer?.files[0];
		if (file) openDataFile(file);
	}

	// ---- animation: one loop while anything plays --------------------------------------------

	const phases: Record<string, number> = {};
	let sweepPhase = 0;
	let frame = 0;
	let last = 0;
	function tick(now: number) {
		const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
		last = now;
		let busy = false;
		for (const n of paramNames) {
			const p = params[n];
			if (!p?.playing) continue;
			busy = true;
			// start from where the slider is, then ping-pong between min and max
			if (phases[n] === undefined) phases[n] = Math.acos(Math.min(1, Math.max(-1, 1 - (2 * (p.value - p.min)) / (p.max - p.min || 1))));
			phases[n] += (dt * 2 * Math.PI) / PARAM_PERIOD;
			p.value = Number((p.min + ((p.max - p.min) * (1 - Math.cos(phases[n]))) / 2).toFixed(4));
		}
		if (slope.playing && mode === 'function') {
			busy = true;
			sweepPhase += (dt * 2 * Math.PI) / SWEEP_SECONDS;
			const span = visible.x1 - visible.x0;
			slope.x0 = Number((visible.x0 + span * 0.05 + span * 0.9 * (1 - Math.cos(sweepPhase)) * 0.5).toFixed(3));
		}
		if (stepPlaying) {
			busy = true;
			if (mode === 'linear') {
				t = Math.min(1, t + dt / STEP_SECONDS);
				if (t >= 1) stepPlaying = false;
			} else if (mode === 'projection') {
				drop = Math.min(1, drop + dt / STEP_SECONDS);
				if (drop >= 1) stepPlaying = false;
			} else stepPlaying = false;
		}
		frame = busy ? requestAnimationFrame(tick) : 0;
		if (!busy) last = 0;
	}
	$effect(() => {
		const playing = stepPlaying || slope.playing || paramNames.some((n) => params[n]?.playing);
		for (const n of paramNames) if (!params[n]?.playing) delete phases[n];
		if (playing && !frame) frame = requestAnimationFrame(tick);
	});

	let playing = $derived(mode === 'function' ? paramNames.some((n) => params[n]?.playing) : stepPlaying);
	function togglePlay() {
		if (mode === 'data') return hint('Nothing to animate in Data mode');
		if (mode !== 'function') {
			if (stepPlaying) stepPlaying = false;
			else playStep();
			return hint(stepPlaying ? (mode === 'linear' ? 'Playing: identity → the map' : 'Playing: u drops onto v’s line') : 'Paused');
		}
		if (!paramNames.length) return hint('No parameters to animate: use a letter like a in a*sin(x)');
		const to = !playing;
		for (const n of paramNames) params[n].playing = to;
		hint(to ? `Animating ${paramNames.join(', ')}` : 'Paused');
	}

	// ---- drawing --------------------------------------------------------------------------------

	function theme(): Theme {
		const css = getComputedStyle(document.documentElement);
		return { fg: css.getPropertyValue('--col').trim() || '#ddd', bg: css.getPropertyValue('--bg').trim() || '#121212', grid };
	}

	function draw() {
		if (!canvas || !size.w || !size.h) return;
		const dpr = window.devicePixelRatio || 1;
		if (canvas.width !== Math.round(size.w * dpr) || canvas.height !== Math.round(size.h * dpr)) {
			canvas.width = Math.round(size.w * dpr);
			canvas.height = Math.round(size.h * dpr);
		}
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const th = theme();
		ctx.fillStyle = th.bg;
		ctx.fillRect(0, 0, size.w, size.h);
		const v = views[mode];
		if (mode === 'linear') return drawLinear(ctx, v, size, shown, th);
		if (mode === 'projection') return drawProjection(ctx, v, size, u, w, ease(drop), th);
		if (mode === 'data') {
			// bars over whole numbers (dice faces, years): no labels in between, such as 1.5
			const whole = dataStyle === 'bars' && shownSeries.every((s) => s.points.every(([x]) => Number.isInteger(x)));
			drawGrid(ctx, v, size, th, false, categories ? false : whole ? 'whole' : true);
			shownSeries.forEach((s, k) =>
				dataStyle === 'bars' ? drawBars(ctx, v, size, s.points, s.color, bars.offsets[k], bars.width) : drawSeries(ctx, v, size, s.points, s.color, dataStyle)
			);
			if (categories) drawCategoryLabels(ctx, v, size, categories, th);
			if (dataHover && table) {
				const s = shownSeries[dataHover.series];
				const [x, y] = dataHover.point;
				const at = categories ? categories[Math.round(x - (dataStyle === 'bars' ? bars.offsets[dataHover.series] : 0)) - 1] : fmt(x);
				drawPoint(ctx, v, size, x, y, s.color, `${table.titles[s.column]}: ${categories ? `${at}, ${fmt(y)}` : `(${at}, ${fmt(y)})`} · row ${dataHover.row}`, th);
			}
			return;
		}
		drawGrid(ctx, v, size, th);
		fns.forEach((f, i) => {
			const g = curves[i];
			if (!f.on || !g) return;
			const points = analyses[i];
			// no vertical line across a jump or an asymptote; f' breaks at corners too
			const breaks = points.filter((p) => p.kind !== 'corner' && p.kind !== 'vertical').map((p) => p.x);
			drawCurve(ctx, v, size, g, f.color, { breaks });
			if (f.deriv) drawCurve(ctx, v, size, (x) => derivative(g, x), f.color, { dashed: true, width: 1.8, breaks: points.map((p) => p.x) });
			if (f.marks) drawMarks(ctx, v, size, points, f.color, th);
		});
		if (slope.on && (hoverX !== null || mode === 'function'))
			fns.forEach((f, i) => {
				const sl = slopes[i];
				if (sl && sl.continuous) drawSlope(ctx, v, size, slopeX, sl.y, sl.left, sl.right, f.color, th);
			});
		if (hoverX !== null && !slope.on) {
			drawGuide(ctx, v, size, hoverX, th);
			fns.forEach((f, i) => {
				const g = curves[i];
				if (!f.on || !g) return;
				const y = g(hoverX!);
				if (Number.isFinite(y)) drawPoint(ctx, v, size, hoverX!, y, f.color, `(${fmt(hoverX!)}, ${fmt(y)})`, th);
			});
		}
	}

	// redraw on every change that shows
	$effect(() => {
		void [mode, grid, size.w, size.h, themeTick, hoverX, views[mode].cx, views[mode].cy, views[mode].ppu];
		void fns.map((f) => [f.expr, f.color, f.on, f.marks, f.deriv]);
		void [analyses, slopes, slope.on, slopeX];
		void paramNames.map((n) => params[n]?.value);
		void [shown.a, shown.b, shown.c, shown.d, u[0], u[1], w[0], w[1], drop];
		void [shownSeries, dataStyle, dataHover, views.data.ppuY];
		draw();
	});

	// ---- canvas: pan, zoom, drag a handle ----------------------------------------------------

	type Grab = { kind: 'pan'; x: number; y: number } | { kind: 'u' | 'w' | 'i' | 'j' };
	let grab: Grab | null = null;

	// the handle under a canvas pixel, if any (projection: u, v; linear map: î, ĵ at their image)
	function handleAt(px: number, py: number): 'u' | 'w' | 'i' | 'j' | null {
		const v = views[mode];
		const near = (p: Vec) => {
			const [sx, sy] = toScreen(v, size, p[0], p[1]);
			return Math.hypot(sx - px, sy - py) <= HANDLE_PX;
		};
		if (mode === 'projection') return near(u) ? 'u' : near(w) ? 'w' : null;
		if (mode === 'linear') return near(apply(shown, 1, 0)) ? 'i' : near(apply(shown, 0, 1)) ? 'j' : null;
		return null;
	}

	function onPointerDown(e: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		const h = handleAt(e.clientX - rect.left, e.clientY - rect.top);
		if (h && mode === 'linear' && t < 1) {
			t = 1; // the handles set the map itself
			stepPlaying = false;
		}
		grab = h ? { kind: h } : { kind: 'pan', x: e.clientX, y: e.clientY };
		canvas.setPointerCapture(e.pointerId);
	}

	function onPointerMove(e: PointerEvent) {
		const rect = canvas.getBoundingClientRect();
		const px = e.clientX - rect.left;
		const py = e.clientY - rect.top;
		const [x, y] = toPlane(views[mode], size, px, py);
		mouse = [x, y];
		if (grab?.kind === 'pan') {
			views[mode] = panBy(views[mode], e.clientX - grab.x, e.clientY - grab.y);
			grab = { kind: 'pan', x: e.clientX, y: e.clientY };
		} else if (grab) {
			// snap to tenths of a unit, so values stay readable
			const p: Vec = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
			if (grab.kind === 'u') u = p;
			else if (grab.kind === 'w') w = p;
			else if (grab.kind === 'i') matrix = { ...matrix, a: p[0], c: p[1] };
			else matrix = { ...matrix, b: p[0], d: p[1] };
		}
		canvas.style.cursor = grab?.kind === 'pan' ? 'grabbing' : grab || handleAt(px, py) ? 'pointer' : 'grab';
		hoverX = mode === 'function' && e.pointerType === 'mouse' ? x : null;
		mousePx = mode === 'data' && !grab ? [px, py] : null;
	}

	const onPointerUp = () => (grab = null);

	// ---- the frame: resize by an edge or a corner, symmetric, so it stays centred ----------------

	// sx / sy: which side moves (-1 left / top, 1 right / bottom, 0 not on that axis)
	const HANDLES = [
		{ id: 'n', sx: 0, sy: -1, cursor: 'ns-resize' },
		{ id: 's', sx: 0, sy: 1, cursor: 'ns-resize' },
		{ id: 'e', sx: 1, sy: 0, cursor: 'ew-resize' },
		{ id: 'w', sx: -1, sy: 0, cursor: 'ew-resize' },
		{ id: 'ne', sx: 1, sy: -1, cursor: 'nesw-resize' },
		{ id: 'sw', sx: -1, sy: 1, cursor: 'nesw-resize' },
		{ id: 'nw', sx: -1, sy: -1, cursor: 'nwse-resize' },
		{ id: 'se', sx: 1, sy: 1, cursor: 'nwse-resize' }
	];
	let resizeFrom: { sx: number; sy: number; x: number; y: number; w: number; h: number } | null = null;
	let resizing = $state(false);
	function startResize(e: PointerEvent, sx: number, sy: number) {
		e.preventDefault();
		resizeFrom = { sx, sy, x: e.clientX, y: e.clientY, w: shownFrame.w, h: shownFrame.h };
		resizing = true;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}
	function moveResize(e: PointerEvent) {
		if (!resizeFrom) return;
		const r = resizeFrom;
		// twice the pointer's move: the opposite edge moves the other way, the frame stays centred
		frameSize = {
			w: clampTo(r.w + 2 * r.sx * (e.clientX - r.x), FRAME_MIN.w, area.w),
			h: clampTo(r.h + 2 * r.sy * (e.clientY - r.y), FRAME_MIN.h, area.h)
		};
	}
	function endResize() {
		resizeFrom = null;
		resizing = false;
	}

	function onWheel(e: WheelEvent) {
		e.preventDefault();
		const rect = canvas.getBoundingClientRect();
		views[mode] = zoomAt(views[mode], size, e.clientX - rect.left, e.clientY - rect.top, Math.exp(-e.deltaY * 0.0015), zoomLimits());
	}
	const zoomLimits = () => (mode === 'data' ? DATA_ZOOM : undefined);
	const zoomCentre = (factor: number) => (views[mode] = zoomAt(views[mode], size, size.w / 2, size.h / 2, factor, zoomLimits()));
	const resetView = () => (mode === 'data' ? fitData() : (views[mode] = mode === 'function' ? { ...DEFAULT_VIEW } : { ...DEFAULT_VIEW, ppu: 70 }));

	// ---- download: the data as .csv (Data), or the functions' values (Functions) --------------

	/** The data's file name: its own name without an ending or a "(CSV editor)" note, .csv. */
	const dataFileName = () => `${(table?.name ?? 'data').replace(/ \(CSV editor\)$/, '').replace(/\.[a-z0-9]+$/i, '') || 'data'}.csv`;
	const FUNCTION_SAMPLES = 201; // values across the visible x range

	function saveText(text: string, fileName: string) {
		const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
		const link = document.createElement('a');
		link.href = url;
		link.download = fileName;
		link.click();
		URL.revokeObjectURL(url);
		hint(`Downloaded ${fileName}`);
	}

	function downloadData() {
		const line = (cells: string[]) => cells.map((c) => escapeCell(c, ',')).join(',');
		if (mode === 'data' && table) return saveText([table.titles, ...table.rows].map(line).join('\r\n') + '\r\n', dataFileName());
		if (mode === 'function') {
			const shownFns = fns.map((f, i) => ({ f, g: curves[i] })).filter((x) => x.f.on && x.g);
			if (!shownFns.length) return hint('No function to download: type one in the panel');
			const rows = [['x', ...shownFns.map((x) => x.f.expr.trim())]];
			for (let k = 0; k < FUNCTION_SAMPLES; k++) {
				const x = visible.x0 + ((visible.x1 - visible.x0) * k) / (FUNCTION_SAMPLES - 1);
				rows.push([String(Number(x.toPrecision(10))), ...shownFns.map(({ g }) => (Number.isFinite(g!(x)) ? String(Number(g!(x).toPrecision(10))) : ''))]);
			}
			return saveText(rows.map(line).join('\r\n') + '\r\n', 'imge-functions.csv');
		}
		hint(mode === 'data' ? 'No data yet: open or drop a file' : 'Nothing to download in this mode (the picture: the image button)');
	}

	function downloadPng() {
		const link = document.createElement('a');
		link.download = `imge-plot-${mode}.png`;
		link.href = canvas.toDataURL('image/png');
		link.click();
		hint(`Downloaded ${link.download}`);
	}

	// ---- panel: shown / hidden (N), folded sections --------------------------------------------

	function setPanel(on: boolean) {
		panelShown = on;
		try {
			localStorage.setItem(PANEL_KEY, on ? '0' : '1');
		} catch {
			// storage blocked: only for this visit
		}
	}
	function toggleFold(id: string) {
		folded[id] = !folded[id];
		try {
			localStorage.setItem(FOLDED_KEY, JSON.stringify(folded));
		} catch {
			// storage blocked: folding still works for this visit
		}
	}
	// N shows / hides the panel (not while typing), as in the graph editor
	function onKeydown(e: KeyboardEvent) {
		if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return;
		if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) setPanel(!panelShown);
	}

	// ---- toolbar (bottom left), as the graph editor's -----------------------------------------

	const nextGrid = () => GRID_STYLES[(GRID_STYLES.indexOf(grid) + 1) % GRID_STYLES.length];
	function switchGrid() {
		grid = nextGrid();
		hint(`Grid: ${grid} (click: ${nextGrid()})`);
	}
	const hint = (text: string) => assistanceMsg.set(text);
	const unhint = () => assistanceMsg.set('');
	const playHint = () =>
		mode === 'data'
			? 'Nothing to animate in Data mode'
			: mode === 'linear' ? (stepPlaying ? 'Pause the map' : 'Play: identity → the map') : mode === 'projection' ? (stepPlaying ? 'Pause' : 'Play: u drops onto v’s line') : playing ? 'Pause the parameters' : 'Animate every parameter';
	// the page's own buttons, then the ones every page has, in the shared order ($lib/toolbar.ts)
	const canDownload = () => (mode === 'data' && !!table) || mode === 'function';
	const TOOLS = arrangeTools([
		{ id: 'in', icon: () => IconPlus, hint: () => 'Zoom in (or the wheel, around the mouse)', action: () => zoomCentre(1.25) },
		{ id: 'out', icon: () => IconMinus, hint: () => 'Zoom out', action: () => zoomCentre(0.8) },
		{ id: 'fit', icon: () => IconFit, hint: () => (mode === 'data' ? 'Fit the data' : 'Back to the start view'), action: resetView },
		{ id: 'play', icon: () => (playing ? IconPause : IconPlay), hint: playHint, action: togglePlay },
		{ id: 'grid', icon: () => (grid === 'dots' ? IconDotGrid : IconSquareGrid), hint: () => `Grid: ${grid} (click: ${nextGrid()})`, action: switchGrid },
		{ id: 'panel', icon: () => IconSidebarRight, hint: () => (panelShown ? 'Hide the panel [N]' : 'Show the panel [N]'), action: () => setPanel(!panelShown) },
		{ id: 'open', icon: () => COMMON_ICONS.open, hint: () => 'Plot data: open a .csv, .tsv, .txt, .json or .jsonl file (or drop one on the page)', action: pickDataFile },
		{ id: 'image', icon: () => COMMON_ICONS.image, hint: () => 'Download the plot as a PNG', action: downloadPng },
		{
			id: 'download',
			icon: () => COMMON_ICONS.download,
			hint: () =>
				mode === 'data'
					? table
						? `Download the data as ${dataFileName()}`
						: 'No data yet: open or drop a file'
					: mode === 'function'
						? 'Download the functions’ values as .csv (x and each f(x), across the visible part)'
						: 'Nothing to download in this mode (the picture: the image button)',
			action: downloadData
		},
		{ id: 'settings', icon: () => COMMON_ICONS.settings, hint: () => 'Settings: how to use [Esc]', action: () => menuOpen.set(true) }
	]);

	// ---- kept in this browser ------------------------------------------------------------------

	const isVec = (p: unknown): p is Vec => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'number');

	onMount(() => {
		try {
			const s = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null');
			if (s && typeof s === 'object') {
				if (MODES.some((m) => m.id === s.mode)) mode = s.mode;
				if (Array.isArray(s.fns) && s.fns.every((f: Fn) => typeof f?.expr === 'string' && typeof f.color === 'string')) {
					fns = s.fns.map((f: Fn, i: number) => ({ id: i + 1, expr: f.expr, color: f.color, on: f.on !== false, marks: f.marks !== false, deriv: f.deriv === true }));
					nextId = fns.length + 1;
				}
				if (s.params && typeof s.params === 'object')
					for (const [n, p] of Object.entries(s.params as Record<string, Param>))
						if ([p?.value, p?.min, p?.max].every((x) => typeof x === 'number')) params[n] = { value: p.value, min: p.min, max: p.max, playing: false };
				if (s.matrix && ['a', 'b', 'c', 'd'].every((k) => typeof s.matrix[k] === 'number')) matrix = s.matrix;
				if (isVec(s.u)) u = s.u;
				if (isVec(s.v)) w = s.v;
				if (GRID_STYLES.includes(s.grid)) grid = s.grid;
				if (s.frame && typeof s.frame.w === 'number' && typeof s.frame.h === 'number') frameSize = { w: s.frame.w, h: s.frame.h };
				// `shown`, not the earlier `on` (which was on by default): only a tick of one's own counts
				if (s.slope && typeof s.slope.x0 === 'number') slope = { on: s.slope.shown === true, x0: s.slope.x0, playing: false };
			}
			const d = JSON.parse(localStorage.getItem(DATA_KEY) ?? 'null');
			if (d?.table && Array.isArray(d.table.titles) && Array.isArray(d.table.rows)) {
				table = { name: String(d.table.name ?? 'data'), titles: d.table.titles.map(String), rows: d.table.rows.filter(Array.isArray).map((r: unknown[]) => r.map(String)), decimalComma: d.table.decimalComma === true };
				if (typeof d.x === 'number' && d.x >= ROW_NUMBER && d.x < table.titles.length) dataX = d.x;
				if (SERIES_STYLES.some((s) => s.id === d.style)) dataStyle = d.style;
				seriesConf = table.titles.map((_, i) => ({ on: d.series?.[i]?.on !== false, color: typeof d.series?.[i]?.color === 'string' ? d.series[i].color : CURVE_COLORS[i % CURVE_COLORS.length] }));
				needFit = true;
			}
			folded = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? '{}') ?? {};
			panelShown = localStorage.getItem(PANEL_KEY) !== '1' && window.innerWidth > 640;
		} catch {
			// storage blocked or a broken entry: the start example
		}
		ready = true;
		listPlotExamples().then((list) => (examples = list));
		pageMenu.set({ title: 'Function plotting', tabs: [{ id: 'help', label: 'How to use', component: PlotHelpMenu }] });
		// the wheel must not scroll the page: a non-passive listener
		canvas.addEventListener('wheel', onWheel, { passive: false });
		// a theme switch changes the colours on the canvas
		const watch = new MutationObserver(() => themeTick++);
		watch.observe(document.documentElement, { attributes: true, attributeFilter: ['color-scheme', 'class', 'style'] });
		return () => {
			canvas.removeEventListener('wheel', onWheel);
			watch.disconnect();
			cancelAnimationFrame(frame);
			pageMenu.set(null);
			menuOpen.set(false);
		};
	});

	$effect(() => {
		const json = JSON.stringify({
			mode,
			fns: fns.map((f) => ({ expr: f.expr, color: f.color, on: f.on, marks: f.marks, deriv: f.deriv })),
			slope: { shown: slope.on, x0: slope.x0 },
			frame: frameSize,
			params: Object.fromEntries(Object.entries(params).map(([n, p]) => [n, { value: p.value, min: p.min, max: p.max }])),
			matrix,
			u,
			v: w,
			grid
		});
		if (!ready) return;
		try {
			localStorage.setItem(STATE_KEY, json);
		} catch {
			// storage blocked: nothing is kept
		}
	});

	// the data apart from the rest: a big table that doesn't fit leaves the other settings kept
	$effect(() => {
		const json = JSON.stringify({ table, x: dataX, style: dataStyle, series: seriesConf });
		if (!ready) return;
		try {
			localStorage.setItem(DATA_KEY, json);
		} catch {
			// too big for this browser's storage, or blocked: the data is plotted but not kept
			try {
				localStorage.removeItem(DATA_KEY);
			} catch {
				// storage blocked
			}
		}
	});

	const num = (value: string, fallback: number) => (Number.isFinite(Number(value)) && value.trim() !== '' ? Number(value) : fallback);
	const onEnter = (e: KeyboardEvent) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur();
	const noop = () => {};
</script>

<svelte:window
	onkeydown={onKeydown}
	ondragover={onDragOver}
	ondragleave={(e) => {
		if (!e.relatedTarget) dropping = false;
	}}
	ondrop={onDrop}
/>
<svelte:head><title>Function plotting · imge</title></svelte:head>

<div class="plot-area" class:with-panel={panelShown} bind:clientWidth={area.w} bind:clientHeight={area.h}>
	<div class="frame" class:resizing style:width="{shownFrame.w}px" style:height="{shownFrame.h}px">
	<canvas
		bind:this={canvas}
		style:width="{size.w}px"
		style:height="{size.h}px"
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerUp}
		onpointerleave={() => ((hoverX = null), (mouse = null))}
		aria-label="The plot"
	></canvas>
		{#each HANDLES as h (h.id)}
			<div
				class="handle {h.id}"
				style:cursor={h.cursor}
				role="separator"
				aria-label="Resize the plot"
				title="Drag to resize (it stays centred); double-click: the start size"
				onpointerdown={(e) => startResize(e, h.sx, h.sy)}
				onpointermove={moveResize}
				onpointerup={endResize}
				onpointercancel={endResize}
				ondblclick={() => (frameSize = { ...FRAME_DEFAULT })}
			></div>
		{/each}
		{#if resizing}<div class="size-badge">{shownFrame.w} × {shownFrame.h}</div>{/if}
		{#if mouse && !resizing}<div class="coords">x: {fmt(mouse[0])}, y: {fmt(mouse[1])}</div>{/if}
		{#if mode === 'data' && !table}
			<!-- an empty Data plot says what to do -->
			<div class="data-empty">
				<IconUpload />
				<p class="data-empty-title">Drop a data file here to plot it</p>
				<ul>
					{#each ACCEPTED_TEXT as line (line)}<li>{line}</li>{/each}
				</ul>
				<p>Columns of numbers become series; X is the first one (or the row number).</p>
				<div class="data-empty-actions">
					<button class="prop-button" onclick={pickDataFile}>Open a file…</button>
					<button class="prop-button" onclick={fromCsvEditor}>From the CSV editor</button>
				</div>
				{#if examples.length}
					<p class="data-empty-samples">or try a sample:</p>
					<div class="data-empty-actions">
						{#each examples as ex (ex.file)}<button class="prop-button" title={ex.description} onclick={() => openExample(ex)}>{ex.name}</button>{/each}
					</div>
					<p class="data-empty-downloads">
						download:
						{#each examples as ex (ex.file)}<a href="data/{ex.file}" download={fileOf(ex)} title="Download {fileOf(ex)}">{fileOf(ex)}</a>{' '}{/each}
					</p>
				{/if}
				{#if dataError}<p class="prop-error">{dataError}</p>{/if}
			</div>
		{/if}
	</div>
</div>

{#snippet section(id: string, title: string, body: Snippet)}
	<section class="panel-section">
		<button class="section-header" aria-expanded={!folded[id]} onclick={() => toggleFold(id)}>
			<span class="fold" class:folded={folded[id]}><IconChevronDown /></span>
			{title}
		</button>
		{#if !folded[id]}<div class="section-body">{@render body()}</div>{/if}
	</section>
{/snippet}

{#snippet slider(name: string, value: number, min: number, max: number, step: number, set: (v: number) => void)}
	<div class="slider-row">
		<input type="range" {min} {max} {step} {value} oninput={(e) => set(Number(e.currentTarget.value))} aria-label={name} />
		<span class="slider-value">{fmt(value)}</span>
	</div>
{/snippet}

{#if panelShown}
	<aside class="properties-panel" aria-label="Function plotting">
		<header class="panel-header">
			<span class="panel-title">Function plotting (N)</span>
			<button class="panel-icon" title="Hide the panel [N]" onclick={() => setPanel(false)}><IconChevronRight /></button>
		</header>

		{#snippet plotBody()}
			<dl class="props">
				<dt>Mode</dt>
				<dd>
					<select class="prop-input" value={mode} onchange={(e) => ((mode = e.currentTarget.value as Mode), (hoverX = null), (stepPlaying = false))}>
						{#each MODES as m (m.id)}<option value={m.id}>{m.label}</option>{/each}
					</select>
				</dd>
				<dt>Zoom</dt>
				{#if mode === 'data'}
					<dd>x {fmt(views.data.ppu)}, y {fmt(views.data.ppuY ?? views.data.ppu)} px per unit</dd>
				{:else}
					<dd>{fmt(views[mode].ppu)} px per unit</dd>
				{/if}
				{#if mode !== 'data'}
					<dt></dt>
					<dd class="prop-note data-tip">Got a table? Drop a .csv or .json file on the page, or pick Data, to plot it.</dd>
				{/if}
				{#if mode === 'function'}
					<dt>Slope</dt>
					<dd><label class="prop-check" title="The tangent at the mouse (or at x₀) for every function"><input type="checkbox" bind:checked={slope.on} /> show</label></dd>
				{/if}
			</dl>
		{/snippet}
		{@render section('plot', 'Plot', plotBody)}

		{#if mode === 'function'}
			{#each fns as f, i (f.id)}
				{@const c = compiled[i]}
				{@const bad = isError(c) && f.expr.trim() !== ''}
				{#snippet fnBody()}
					<dl class="props">
						<dt>y =</dt>
						<dd><input class="prop-input prop-mono" class:invalid={bad} bind:value={f.expr} spellcheck="false" placeholder="e.g. sin(x)" aria-label="Function {i + 1}" /></dd>
						{#if bad && isError(c)}
							<dt></dt>
							<dd class="prop-error">{c.message} (at character {c.at + 1})</dd>
						{/if}
						<dt class="prop-top">Colour</dt>
						<dd><PropColor value={f.color} required label="Colour of function {i + 1}" onCommit={(col) => col && (f.color = col)} onPickStart={noop} onPickEnd={noop} /></dd>
						<dt>Shown</dt>
						<dd><label class="prop-check"><input type="checkbox" bind:checked={f.on} /> on the plot</label></dd>
						<dt>Breaks</dt>
						<dd><label class="prop-check" title="Continuity and differentiability: jumps, holes, asymptotes, ends of the domain, corners"><input type="checkbox" bind:checked={f.marks} /> mark them</label></dd>
						<dt>f′</dt>
						<dd><label class="prop-check" title="The derivative, dashed in the same colour"><input type="checkbox" bind:checked={f.deriv} /> dashed</label></dd>
					</dl>
					{#if f.on && !bad && f.marks}
						{@const points = analyses[i]}
						<p class="prop-subtitle">On the visible part</p>
						{#if points.length}
							<ul class="prop-list points">
								{#each points as pt, k (k)}
									<li>
										<span class="prop-mono">x = {fmt(pt.x)}</span>
										<span class="kind kind-{pt.kind}">{KIND_TEXT[pt.kind]}</span>
										{#if pt.kind === 'jump'}<span class="prop-faint">from {fmt(pt.left)} to {fmt(pt.right)}</span>{/if}
										{#if pt.kind === 'hole'}<span class="prop-faint">limit {fmt(pt.left)}</span>{/if}
										{#if pt.kind === 'corner'}<span class="prop-faint">slopes {fmt(pt.slopeLeft)} | {fmt(pt.slopeRight)}</span>{/if}
									</li>
								{/each}
							</ul>
						{:else}
							<p class="prop-note">Continuous and differentiable here.</p>
						{/if}
					{/if}
					<div class="prop-actions"><button class="prop-button danger" onclick={() => removeFunction(f.id)}>Remove</button></div>
				{/snippet}
				{@render section(`fn-${f.id}`, `Function ${i + 1}`, fnBody)}
			{/each}
			<div class="panel-add"><button class="prop-button" onclick={addFunction}>+ Add function</button></div>

			{#snippet paramBody()}
				{#if paramNames.length}
					<dl class="props">
						{#each paramNames as n (n)}
							{@const p = params[n]}
							{#if p}
								<dt class="prop-mono">{n}</dt>
								<dd class="param">
									{@render slider(`Value of ${n}`, p.value, p.min, p.max, (p.max - p.min) / 200 || 0.01, (v) => (p.value = v))}
									<button class="prop-button play" title={p.playing ? 'Pause' : 'Animate: back and forth between min and max'} aria-label={p.playing ? `Pause ${n}` : `Animate ${n}`} onclick={() => (p.playing = !p.playing)}>
										{#if p.playing}<IconPause />{:else}<IconPlay />{/if}
									</button>
								</dd>
								<dt class="prop-faint">range</dt>
								<dd class="range">
									<input class="prop-input" value={p.min} onkeydown={onEnter} onchange={(e) => (p.min = Math.min(num(e.currentTarget.value, p.min), p.max - 1e-6))} aria-label="Smallest {n}" />
									<span class="prop-faint">to</span>
									<input class="prop-input" value={p.max} onkeydown={onEnter} onchange={(e) => (p.max = Math.max(num(e.currentTarget.value, p.max), p.min + 1e-6))} aria-label="Largest {n}" />
								</dd>
							{/if}
						{/each}
					</dl>
				{:else}
					<p class="prop-note">Use a letter other than x (a*sin(b*x)) to get a slider you can animate.</p>
				{/if}
			{/snippet}
			{@render section('params', 'Parameters', paramBody)}

			{#snippet slopeBody()}
				<dl class="props">
					<dt>x₀</dt>
					<dd class="param">
						{@render slider('Where the slope is shown', slope.x0, Math.floor(visible.x0), Math.ceil(visible.x1), 0.01, (v) => ((slope.x0 = v), (slope.playing = false)))}
						<button class="prop-button play" title={slope.playing ? 'Pause' : 'Sweep x₀ across the plot'} aria-label={slope.playing ? 'Pause the sweep' : 'Sweep x₀'} onclick={() => (slope.playing = !slope.playing)}>
							{#if slope.playing}<IconPause />{:else}<IconPlay />{/if}
						</button>
					</dd>
					<dt></dt>
					<dd><input class="prop-input" value={slope.x0} onkeydown={onEnter} onchange={(e) => (slope.x0 = num(e.currentTarget.value, slope.x0))} aria-label="x₀" /></dd>
				</dl>
				<p class="prop-note">{hoverX !== null ? `At the mouse: x = ${fmt(hoverX)}` : `At x₀ = ${fmt(slope.x0)}; hover the plot to move it`}</p>
				<ul class="prop-list points">
					{#each fns as f, i (f.id)}
						{@const sl = slopes[i]}
						{#if sl}
							<li>
								<span class="swatch-dot" style:background={f.color}></span>
								{#if !Number.isFinite(sl.y)}
									<span class="prop-faint">not defined here</span>
								{:else if !sl.continuous}
									<span>f = {fmt(sl.y)}</span>
									<span class="kind kind-jump">not continuous here: no slope</span>
								{:else if slopesDiffer(sl.left, sl.right)}
									<span>f = {fmt(sl.y)}</span>
									<span class="kind kind-corner">f′ doesn't exist: left {fmt(sl.left)}, right {fmt(sl.right)}</span>
								{:else}
									<span>f = {fmt(sl.y)}</span>
									<span>f′ = {fmt((sl.left + sl.right) / 2)}</span>
								{/if}
							</li>
						{/if}
					{/each}
				</ul>
			{/snippet}
			{#if slope.on}{@render section('slope', 'Slope', slopeBody)}{/if}
		{:else if mode === 'data'}
			{#snippet dataBody()}
				{#if table}
					<dl class="props">
						<dt>File</dt>
						<dd class="prop-mono file-name" title={table.name}>{table.name}</dd>
						<dt>Size</dt>
						<dd>{table.rows.length} rows × {table.titles.length} columns</dd>
					</dl>
				{/if}
				{#if dataError}<p class="prop-error">{dataError}</p>{/if}
				<div class="prop-actions">
					<button class="prop-button" onclick={pickDataFile}>Open a file…</button>
					<button class="prop-button" title="The table open in the CSV editor (kept in this browser)" onclick={fromCsvEditor}>From the CSV editor</button>
				</div>
				{#if table}
					<p class="prop-note" title={ACCEPTED_TEXT.join('\n')}>Drop another file on the page: .csv .tsv .txt .json .jsonl</p>
				{:else}
					<p class="prop-subtitle">Drop a file on the page, or open one:</p>
					<ul class="prop-list accepted">
						{#each ACCEPTED_TEXT as line (line)}<li>{line}</li>{/each}
					</ul>
					<p class="prop-note">Columns of numbers are plotted (1.5 or 1e3; 1,5 when ; separates the cells). Dates and words aren't plotted yet.</p>
				{/if}
			{/snippet}
			{@render section('data', 'Data', dataBody)}

			{#if examples.length}
				{#snippet samplesBody()}
					<ul class="prop-list">
						{#each examples as ex (ex.file)}
							<li class="sample">
								<button class="prop-row" title={ex.description} onclick={() => openExample(ex)}><span>{ex.name}</span></button>
								<a class="sample-download" href="data/{ex.file}" download={fileOf(ex)} title="Download {fileOf(ex)}" aria-label="Download {fileOf(ex)}" onclick={() => hint(`Downloaded ${fileOf(ex)}`)}>{fileOf(ex).split('.').pop()} ↓</a>
							</li>
						{/each}
					</ul>
					<p class="prop-note">Click a name to plot it, its ending (csv ↓) to download the file: a starting point for your own data.</p>
				{/snippet}
				{@render section('samples', 'Samples', samplesBody)}
			{/if}

			{#if table}
				{#snippet axesBody()}
					<dl class="props">
						<dt>X</dt>
						<dd>
							<select class="prop-input" value={dataX} onchange={(e) => setX(Number(e.currentTarget.value))}>
								<option value={ROW_NUMBER}>Row number</option>
								<optgroup label="Numbers">
									{#each table!.titles as title, i (i)}{#if numeric[i]}<option value={i}>{title}</option>{/if}{/each}
								</optgroup>
								{#if numeric.some((n) => !n)}
									<optgroup label="Labels (as categories)">
										{#each table!.titles as title, i (i)}{#if !numeric[i]}<option value={i}>{title}</option>{/if}{/each}
									</optgroup>
								{/if}
							</select>
						</dd>
						<dt>Style</dt>
						<dd>
							<select class="prop-input" value={dataStyle} onchange={(e) => ((dataStyle = e.currentTarget.value as SeriesStyle), (needFit = true))}>
								{#each ['Discrete', 'Continuous'] as kind (kind)}
									<optgroup label={kind}>
										{#each SERIES_STYLES.filter((s) => s.kind === kind) as s (s.id)}<option value={s.id}>{s.label}</option>{/each}
									</optgroup>
								{/each}
							</select>
						</dd>
					</dl>
					<p class="prop-note">
						{#if dataStyle === 'bars' || dataStyle === 'points'}Discrete: separate values (months, items, counts), each on its own; bars stand in the space up to halfway to the next.{:else}Continuous:
							a measurement along X, joined in order (time, distance).{/if}
					</p>
				{/snippet}
				{@render section('axes', 'Axes', axesBody)}

				{#snippet seriesBody()}
					{#if yColumns.length}
						<dl class="props">
							{#each yColumns as i (i)}
								{@const conf = seriesConf[i]}
								{#if conf}
									<dt class="series-name" title={table!.titles[i]}>{table!.titles[i]}</dt>
									<dd class="series-row">
										<label class="prop-check" title="Show this column on the plot"><input type="checkbox" bind:checked={conf.on} /></label>
										<PropColor value={conf.color} required label="Colour of {table!.titles[i]}" onCommit={(col) => col && (conf.color = col)} onPickStart={noop} onPickEnd={noop} />
									</dd>
								{/if}
							{/each}
						</dl>
					{:else}
						<p class="prop-note">Only one column of numbers: it is X. Set X to "Row number" to plot it.</p>
					{/if}
					{#if textColumns.length}<p class="prop-note">Not numbers (left out): {textColumns.join(', ')}</p>{/if}
				{/snippet}
				{@render section('series', 'Series', seriesBody)}
			{/if}
		{:else if mode === 'linear'}
			{#snippet matrixBody()}
				<dl class="props">
					<dt><span class="vec-i">î</span> →</dt>
					<dd class="pair">
						<input class="prop-input" value={matrix.a} onkeydown={onEnter} onchange={(e) => (matrix = { ...matrix, a: num(e.currentTarget.value, matrix.a) })} aria-label="a: x of î's image" />
						<input class="prop-input" value={matrix.c} onkeydown={onEnter} onchange={(e) => (matrix = { ...matrix, c: num(e.currentTarget.value, matrix.c) })} aria-label="c: y of î's image" />
					</dd>
					<dt><span class="vec-j">ĵ</span> →</dt>
					<dd class="pair">
						<input class="prop-input" value={matrix.b} onkeydown={onEnter} onchange={(e) => (matrix = { ...matrix, b: num(e.currentTarget.value, matrix.b) })} aria-label="b: x of ĵ's image" />
						<input class="prop-input" value={matrix.d} onkeydown={onEnter} onchange={(e) => (matrix = { ...matrix, d: num(e.currentTarget.value, matrix.d) })} aria-label="d: y of ĵ's image" />
					</dd>
					<dt>Matrix</dt>
					<dd class="prop-mono">[{fmt(matrix.a)} {fmt(matrix.b)}; {fmt(matrix.c)} {fmt(matrix.d)}]</dd>
				</dl>
				<p class="prop-note">The columns are where î and ĵ land; drag their tips on the plot.</p>
			{/snippet}
			{@render section('matrix', 'Matrix', matrixBody)}

			{#snippet animBody()}
				<dl class="props">
					<dt>t</dt>
					<dd>{@render slider('Animation progress', t, 0, 1, 0.005, (v) => ((t = v), (stepPlaying = false)))}</dd>
				</dl>
				<div class="prop-actions">
					<button class="prop-button" onclick={resetStep}>Reset</button>
					<button class="prop-button" onclick={togglePlay}>{stepPlaying ? 'Pause' : 'Play'}</button>
				</div>
			{/snippet}
			{@render section('animation', 'Animation', animBody)}

			{#snippet detBody()}
				<dl class="props">
					<dt>det</dt>
					<dd><strong class:flip={shownDet < -1e-9} class:flat={Math.abs(shownDet) < 1e-9}>{fmt(shownDet)}</strong></dd>
				</dl>
				<p class="prop-note">{describeDet(shownDet)}</p>
			{/snippet}
			{@render section('det', 'Determinant', detBody)}

			{#snippet presetBody()}
				<ul class="prop-list">
					{#each PRESETS as p (p.name)}
						<li>
							<button class="prop-row" title={p.note} onclick={() => ((matrix = { ...p.m }), playStep())}>
								<span>{p.name}</span><span class="prop-faint">det {fmt(det(p.m))}</span>
							</button>
						</li>
					{/each}
				</ul>
			{/snippet}
			{@render section('presets', 'Presets', presetBody)}
		{:else}
			{#snippet vecBody()}
				<dl class="props">
					<dt><span class="vec-u">u</span></dt>
					<dd class="pair">
						<input class="prop-input" value={u[0]} onkeydown={onEnter} onchange={(e) => (u = [num(e.currentTarget.value, u[0]), u[1]])} aria-label="x of u" />
						<input class="prop-input" value={u[1]} onkeydown={onEnter} onchange={(e) => (u = [u[0], num(e.currentTarget.value, u[1])])} aria-label="y of u" />
					</dd>
					<dt><span class="vec-v">v</span></dt>
					<dd class="pair">
						<input class="prop-input" value={w[0]} onkeydown={onEnter} onchange={(e) => (w = [num(e.currentTarget.value, w[0]), w[1]])} aria-label="x of v" />
						<input class="prop-input" value={w[1]} onkeydown={onEnter} onchange={(e) => (w = [w[0], num(e.currentTarget.value, w[1])])} aria-label="y of v" />
					</dd>
				</dl>
				<p class="prop-note">Drag the tips of u and v on the plot.</p>
			{/snippet}
			{@render section('vectors', 'Vectors', vecBody)}

			{#snippet projBody()}
				<dl class="props numbers">
					<dt>|u|</dt>
					<dd>{fmt(length(u))}</dd>
					<dt>|v|</dt>
					<dd>{fmt(length(w))}</dd>
					<dt>u · v</dt>
					<dd>{fmt(dot(u, w))}</dd>
					<dt>θ</dt>
					<dd>{fmt((theta * 180) / Math.PI)}° <span class="prop-faint">(cos θ = {fmt(Math.cos(theta))})</span></dd>
					<dt><span class="vec-p">proj</span></dt>
					<dd>{fmtVec(proj.p)} <span class="prop-faint">= {fmt(proj.k)} v</span></dd>
					<dt>length</dt>
					<dd>{fmt(scalarProjection(u, w))} <span class="prop-faint">(u · v / |v|)</span></dd>
				</dl>
				<p class="prop-note">proj<sub>v</sub> u = (u · v / v · v) v: the point of v's line closest to u; u − proj is perpendicular to v.</p>
			{/snippet}
			{@render section('projection', 'Projection of u onto v', projBody)}

			{#snippet dropBody()}
				<dl class="props">
					<dt>step</dt>
					<dd>{@render slider('Animation progress', drop, 0, 1, 0.005, (v) => ((drop = v), (stepPlaying = false)))}</dd>
				</dl>
				<div class="prop-actions">
					<button class="prop-button" onclick={resetStep}>Reset</button>
					<button class="prop-button" onclick={togglePlay}>{stepPlaying ? 'Pause' : 'Play'}</button>
				</div>
			{/snippet}
			{@render section('drop', 'Animation', dropBody)}
		{/if}
	</aside>
{:else}
	<button class="panel-tab" title="Show the panel [N]" onclick={() => setPanel(true)}><IconChevronLeft /></button>
{/if}

<div class="access-wrapper" role="toolbar" aria-label="function plotting">
	{#each TOOLS as tool (tool.id)}
		{@const Icon = tool.icon()}
		<div
			class="access-function"
			class:active={(tool.id === 'play' && playing) || (tool.id === 'panel' && panelShown)}
			role="button"
			tabindex="0"
			aria-label={tool.hint()}
			aria-disabled={tool.id === 'download' && !canDownload()}
			onclick={tool.action}
			onkeydown={(event) => event.key === 'Enter' && tool.action()}
			onmouseenter={() => hint(tool.hint())}
			onmouseleave={unhint}
		>
			<Icon />
		</div>
	{/each}
</div>

{#if dropping}
	<div class="drop-overlay"><span>Drop a .csv, .tsv, .txt, .json or .jsonl file to plot it</span></div>
{/if}

<AssistanceMsg />

<style>
	/* dropping a file (as the CSV editor) */
	.drop-overlay {
		position: fixed;
		inset: 0;
		z-index: 400;
		display: flex;
		align-items: center;
		justify-content: center;
		background: color-mix(in srgb, var(--bg) 70%, transparent);
		border: 2px dashed var(--col-selected);
		pointer-events: none;
	}

	.drop-overlay span {
		padding: 0.5em 1em;
		background: var(--bg);
		border-radius: 4px;
	}

	/* an empty Data plot: what to drop, in the middle of the frame */
	.data-empty {
		position: absolute;
		left: 50%;
		top: 50%;
		transform: translate(-50%, -50%);
		box-sizing: border-box;
		width: min(30rem, calc(100% - 2rem));
		max-height: calc(100% - 2rem);
		overflow: auto;
		padding: 1.2rem 1.4rem;
		border: 1.5px dashed color-mix(in srgb, var(--col) 35%, transparent);
		border-radius: 8px;
		background: var(--bg);
		color: var(--col);
		font-family: system-ui, sans-serif;
		font-size: 0.85rem;
		line-height: 1.5;
		text-align: center;
	}

	.data-empty :global(svg) {
		width: 1.8rem;
		height: 1.8rem;
		opacity: 0.7;
	}

	.data-empty-title {
		margin: 0.3rem 0 0.6rem;
		font-size: 1.05rem;
		font-weight: 600;
	}

	.data-empty ul {
		margin: 0 0 0.6rem;
		padding: 0;
		list-style: none;
		text-align: left;
		opacity: 0.85;
		overflow-wrap: anywhere;
	}

	.data-empty li {
		padding: 0.15rem 0;
	}

	.data-empty p {
		margin: 0 0 0.6rem;
	}

	/* buttons are reset globally (settings_overlay.css): the panel's button look, here too */
	.data-empty button {
		font: inherit;
		font-size: 0.92em;
		color: var(--col);
		background: none;
		border: 1px solid color-mix(in srgb, var(--col) 25%, transparent);
		border-radius: 4px;
		padding: 0.25em 0.7em;
		cursor: pointer;
	}

	.data-empty button:hover {
		border-color: var(--col-selected);
		color: var(--col-selected);
	}

	.data-empty .data-empty-downloads {
		margin: 0.7rem 0 0;
		font-size: 0.8em;
		opacity: 0.8;
		overflow-wrap: anywhere;
	}

	.data-empty-downloads a {
		color: var(--col);
		margin: 0 0.2em;
	}

	.data-empty-downloads a:hover {
		color: var(--col-selected);
	}

	/* a sample in the panel: its name plots it, ↓ downloads the file */
	.properties-panel .sample {
		display: flex;
		align-items: center;
		gap: 0.2em;
	}

	.properties-panel .sample-download {
		flex-shrink: 0;
		padding: 0.1em 0.35em;
		border: 1px solid color-mix(in srgb, var(--col) 20%, transparent);
		border-radius: 3px;
		color: var(--col);
		font-size: 0.9em;
		text-decoration: none;
		white-space: nowrap;
		opacity: 0.75;
	}

	.properties-panel .sample-download:hover {
		opacity: 1;
		color: var(--col-selected);
		background: color-mix(in srgb, var(--col-selected) 15%, transparent);
	}

	.data-empty .data-empty-samples {
		margin: 0.8rem 0 0.4rem;
		opacity: 0.75;
	}

	.data-empty-actions {
		display: flex;
		justify-content: center;
		gap: 0.5rem;
		flex-wrap: wrap;
	}

	.properties-panel .data-tip {
		overflow-wrap: anywhere;
	}

	/* Data mode: long names wrap or cut instead of widening the panel */
	.properties-panel .file-name,
	.properties-panel .series-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		min-width: 0;
	}

	.properties-panel .series-row {
		display: flex;
		align-items: center;
		gap: 0.4em;
		min-width: 0;
	}

	.properties-panel .accepted li {
		padding: 0.1em 0;
		overflow-wrap: anywhere;
	}

	/* the space for the plot: below the top links, right of the toolbar, left of the panel, above
	   the bottom line; the frame sits in its middle */
	.plot-area {
		position: fixed;
		top: 3rem;
		bottom: 2.6rem;
		left: 3.6rem;
		right: 1.2rem;
		display: flex;
		align-items: center;
		justify-content: center;
		pointer-events: none; /* only the frame takes the mouse */
	}

	/* the panel (17em at 0.78em, 1em from the edge) stays clear of the frame */
	.plot-area.with-panel {
		right: calc(13.3rem + 2.2rem);
	}

	@media (max-width: 640px) {
		.plot-area,
		.plot-area.with-panel {
			left: 3.2rem;
			right: 0.6rem; /* the panel is a drawer over everything here */
		}
	}

	/* the plot's frame: the panel's border and shadow */
	.frame {
		position: relative;
		flex: none;
		box-sizing: border-box;
		pointer-events: auto;
		border: 1px solid color-mix(in srgb, var(--col) 18%, transparent);
		border-radius: 6px;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
		background: var(--bg);
	}

	.frame canvas {
		border-radius: 5px;
	}

	.frame.resizing {
		border-color: var(--col-selected);
	}

	/* resize handles: bands along the edges, squares at the corners, half outside the frame */
	.handle {
		position: absolute;
		z-index: 2;
		touch-action: none;
	}

	.handle.n,
	.handle.s {
		left: 12px;
		right: 12px;
		height: 10px;
	}

	.handle.n {
		top: -5px;
	}

	.handle.s {
		bottom: -5px;
	}

	.handle.e,
	.handle.w {
		top: 12px;
		bottom: 12px;
		width: 10px;
	}

	.handle.e {
		right: -5px;
	}

	.handle.w {
		left: -5px;
	}

	.handle.ne,
	.handle.nw,
	.handle.se,
	.handle.sw {
		width: 16px;
		height: 16px;
	}

	.handle.ne {
		top: -6px;
		right: -6px;
	}

	.handle.nw {
		top: -6px;
		left: -6px;
	}

	.handle.se {
		bottom: -6px;
		right: -6px;
	}

	.handle.sw {
		bottom: -6px;
		left: -6px;
	}

	/* a hovered edge shows itself, the way a resizable panel does */
	.handle:hover::after {
		content: '';
		position: absolute;
		inset: 4px;
		border-radius: 2px;
		background: var(--col-selected);
		opacity: 0.6;
	}

	.size-badge {
		position: absolute;
		left: 50%;
		bottom: 10px;
		transform: translateX(-50%);
		padding: 3px 9px;
		border-radius: 4px;
		background: var(--bg);
		color: var(--col);
		font-family: Arial, sans-serif;
		font-size: 13px;
		pointer-events: none;
	}

	canvas {
		display: block;
		touch-action: none;
		cursor: grab;
	}

	/* the mouse position, in the frame's bottom right corner (as the graph editor's) */
	.coords {
		position: absolute;
		bottom: 8px;
		right: 10px;
		z-index: 1;
		padding: 5px 10px;
		border-radius: 4px;
		background: var(--bg);
		color: var(--col);
		font-family: Arial, sans-serif;
		font-size: 14px;
		user-select: none;
		pointer-events: none;
	}

	/* the page's own bits inside the shared panel look (.properties-panel, imge.css) */
	.properties-panel .slider-row {
		display: flex;
		align-items: center;
		gap: 0.4em;
		min-width: 0;
		flex: 1;
	}

	.properties-panel .slider-row input {
		flex: 1;
		min-width: 0;
		margin: 0;
	}

	.slider-value {
		width: 3.4em;
		flex-shrink: 0;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.properties-panel .param {
		display: flex;
		align-items: center;
		gap: 0.3em;
	}

	.properties-panel .play {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 1.9em;
		height: 1.7em;
		padding: 0.2em;
	}

	.properties-panel .play :global(svg) {
		width: 100%;
		height: 100%;
	}

	.properties-panel .range,
	.properties-panel .pair {
		display: flex;
		align-items: center;
		gap: 0.35em;
	}

	.properties-panel .range input,
	.properties-panel .pair input {
		flex: 1;
		min-width: 0;
		text-align: center;
	}

	.properties-panel .prop-input.invalid {
		border-color: #d9534f;
	}

	.prop-error {
		color: #d9534f;
		font-size: 0.92em;
	}

	.panel-add {
		display: flex;
		justify-content: flex-end;
		padding: 0.1em 0.2em;
	}

	/* the points found (continuity / differentiability) and the slope readout */
	.properties-panel .points li {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.1em 0.5em;
		padding: 0.15em 0;
		overflow-wrap: anywhere;
	}

	.kind {
		font-size: 0.92em;
	}

	.kind-jump,
	.kind-asymptote,
	.kind-hole {
		color: #e5484d;
	}

	.kind-corner,
	.kind-vertical {
		color: #f76b15;
	}

	.kind-domain {
		opacity: 0.75;
	}

	.swatch-dot {
		width: 0.7em;
		height: 0.7em;
		border-radius: 50%;
		flex-shrink: 0;
		align-self: center;
	}

	.numbers dd {
		font-variant-numeric: tabular-nums;
	}

	/* vector names in their colours, as math letters (as on the plot) */
	.vec-i,
	.vec-j,
	.vec-u,
	.vec-v,
	.vec-p {
		font-family: 'Cambria Math', 'Times New Roman', serif;
		font-style: italic;
		font-weight: 700;
		font-size: 1.15em;
	}

	.vec-i {
		color: #30a46c;
	}

	.vec-j {
		color: #e5484d;
	}

	.vec-u {
		color: #e5484d;
	}

	.vec-v {
		color: #0090ff;
	}

	.vec-p {
		color: #00b8d9;
	}

	.flip {
		color: #e5484d;
	}

	.flat {
		color: #f76b15;
	}
</style>
