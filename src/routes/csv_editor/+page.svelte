<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-12-05
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The CSV editor page (/csv_editor): a table and its plain CSV text, side by side or one at
	// a time (Split / Table / Text). Both edit the same data: typing in the text updates the
	// table at once; the text is written again from the table when you leave it.
	//   - top bar: the table's name (the file name), the download format ("as": .csv, .jsonl,
	//     .xml; the last two need a unique title on every column, and a guide line under the
	//     bar says how until they have one; the text side then shows that format as a read-only
	//     preview), the delimiter, and the optional column titles
	//     ("row 1 → titles" takes a file's header row as titles, and back)
	//   - columns: an optional title and a colour, kept with each saved table but not written to
	//     the file unless asked when downloading; dragged to reorder
	//   - edited cells marked in autumn yellow with a ! (since opened, or since the last download)
	//   - toolbar at the bottom left, as the graph editor's and the keyboard page's (data only;
	//     styles .access-* in imge.css; the shared order of $lib/toolbar.ts): view, new, open a
	//     file, save in this browser,
	//     download as CSV, JSON Lines or XML (the last two when every column has a unique
	//     title; lists the edited cells first), settings at the bottom; hover hints and what happened in the hint
	//     line (AssistanceMsg); a file dropped on the page opens too
	//   - Esc menu: Saved (tables saved in this browser), Examples, How to use
	// State and actions: $lib/csv/store.ts; data and rules: $lib/csv/csv.ts.
	// Details: docs/csv-editor.md
	import { onMount, tick } from 'svelte';
	import AssistanceMsg from '$lib/components/AssistanceMsg.svelte';
	import { arrangeTools, COMMON_ICONS } from '$lib/toolbar';
	import IconExclamation from '$lib/icons/icon-exclamation.svelte';
	import IconSidebarRight from '$lib/icons/icon-sidebar-right.svelte';
	import IconUpload from '$lib/icons/icon-upload.svelte';
	import CsvSavedMenu from '$lib/csv/CsvSavedMenu.svelte';
	import CsvExamplesMenu from '$lib/csv/CsvExamplesMenu.svelte';
	import CsvHelpMenu from '$lib/csv/CsvHelpMenu.svelte';
	import { assistanceMsg, menuOpen, pageMenu } from '../../stores/imge_main';
	import {
		DELIMITERS,
		COLOR_PALETTE,
		type CsvDoc,
		type Delimiter,
		detectDelimiter,
		toCsv,
		docFromText,
		isEdited,
		changesOf,
		columnLetter,
		fileNameOf,
		newId,
		hasTitles,
		firstRowAsTitles,
		titlesAsFirstRow
	} from '$lib/csv/csv';
	import { EXPORT_FORMATS, keysProblem, toJsonl, toXml, type ExportFormat } from '$lib/csv/formats';
	import {
		VIEWS,
		csvDoc,
		csvView,
		csvStatus,
		cleanSnapshot,
		snapshotOf,
		startCsvPage,
		newTable,
		pickCsvFile,
		openCsvFile,
		saveOpenTable,
		downloadOpen
	} from '$lib/csv/store';

	onMount(() => {
		const stop = startCsvPage();
		pageMenu.set({
			title: 'CSV editor',
			tabs: [
				{ id: 'saved', label: 'Saved', component: CsvSavedMenu },
				{ id: 'examples', label: 'Examples', component: CsvExamplesMenu },
				{ id: 'help', label: 'How to use', component: CsvHelpMenu }
			]
		});
		return () => {
			stop();
			pageMenu.set(null);
			menuOpen.set(false);
		};
	});

	// the text while it is being typed in (the table follows it); otherwise written from the table
	let textFocused = $state(false);
	let textDraft = $state('');
	let text = $derived(textFocused ? textDraft : toCsv($csvDoc));

	let changes = $derived(changesOf($csvDoc));
	let titled = $derived(hasTitles($csvDoc));
	let dirty = $derived(snapshotOf($csvDoc) !== $cleanSnapshot);
	// the status line's parts: edited cells (in the edit colour), size, unsaved, what happened last
	let statusParts = $derived(
		[
			{ text: changes.length ? `${changes.length} edited` : '', edits: true },
			{ text: `${$csvDoc.rows.length} rows × ${$csvDoc.columns.length} columns`, edits: false },
			{ text: dirty ? 'not saved or downloaded since opened' : '', edits: false },
			{ text: $csvStatus, edits: false }
		].filter((part) => part.text)
	);
	let showDownload = $state(false);
	let clearMarks = $state(true);
	let writeTitles = $state(false);
	// the download format: JSON Lines and XML need a unique title on every column
	let format = $state<ExportFormat>('csv');
	let jsonNumbers = $state(true);
	let keysWhyNot = $derived(keysProblem($csvDoc));
	let shownFormat = $derived<ExportFormat>(keysWhyNot ? 'csv' : format);
	// the text side in the chosen format (JSON Lines / XML: a read-only preview of the download)
	let preview = $derived(shownFormat === 'jsonl' ? toJsonl($csvDoc, jsonNumbers) : shownFormat === 'xml' ? toXml($csvDoc) : '');
	let downloadName = $derived(fileNameOf($csvDoc, EXPORT_FORMATS.find((f) => f.id === shownFormat)!.ext));
	let draggedColumnId: string | null = $state(null);
	let dropping = $state(false);

	// ---- toolbar (bottom left), as the graph editor's -----------------------------------------

	const nextView = () => VIEWS[(VIEWS.findIndex((v) => v.id === $csvView) + 1) % VIEWS.length];
	const viewLabel = (id: string) => VIEWS.find((v) => v.id === id)?.label ?? id;
	function cycleView(): void {
		csvView.set(nextView().id);
		hint(`${viewLabel($csvView)} (click: ${viewLabel(nextView().id).toLowerCase()})`);
	}

	const TOOLS = arrangeTools([
		{ id: 'view', icon: IconSidebarRight, hint: () => `${viewLabel($csvView)} (click: ${viewLabel(nextView().id).toLowerCase()})`, action: cycleView },
		{ id: 'new', icon: COMMON_ICONS.new, hint: () => 'New empty table', action: newTable },
		{ id: 'open', icon: COMMON_ICONS.open, hint: () => 'Open a .csv / .tsv / .txt file, or drop one on the page', action: pickCsvFile },
		{ id: 'save', icon: COMMON_ICONS.save, hint: () => 'Save in this browser under a name (list: Esc menu, Saved)', action: () => saveOpenTable() },
		{ id: 'download', icon: COMMON_ICONS.download, hint: () => `Download as ${downloadName} (lists the edited cells first; the format: "as" at the top)`, action: () => (showDownload = true) },
		{ id: 'settings', icon: COMMON_ICONS.settings, hint: () => 'Settings: saved tables, examples and help [Esc]', action: () => menuOpen.set(true) }
	]);
	const hint = (message: string) => assistanceMsg.set(message);
	const unhint = () => assistanceMsg.set('');

	// ---- changing the table (every change a new object, so the store keeps it) ---------------

	const edit = (change: (d: CsvDoc) => CsvDoc) => csvDoc.update(change);

	const setCell = (rowId: string, columnId: string, value: string) =>
		edit((d) => ({ ...d, rows: d.rows.map((r) => (r.id === rowId ? { ...r, values: { ...r.values, [columnId]: value } } : r)) }));

	const setColumn = (index: number, key: 'title' | 'color', value: string) =>
		edit((d) => ({ ...d, columns: d.columns.map((c, i) => (i === index ? { ...c, [key]: value } : c)) }));

	function setColor(index: number, value: string) {
		const hex = value.trim().replace(/^#?/, '#');
		if (/^#[0-9a-fA-F]{6}$/.test(hex)) setColumn(index, 'color', hex);
	}

	// a new empty row at the end; the table scrolls to it and its first cell takes the typing
	async function addRow() {
		const id = newId('row');
		edit((d) => {
			const values = Object.fromEntries(d.columns.map((c) => [c.id, '']));
			return { ...d, rows: [...d.rows, { id, values }], original: { ...d.original, [id]: { ...values } } };
		});
		await tick();
		const cell = document.querySelector<HTMLInputElement>(`tr[data-row="${id}"] td input`);
		cell?.focus();
		cell?.scrollIntoView({ block: 'nearest' });
	}

	function addColumn() {
		const id = newId('column');
		edit((d) => ({
			...d,
			columns: [...d.columns, { id, title: '', color: COLOR_PALETTE[d.columns.length % COLOR_PALETTE.length] }],
			rows: d.rows.map((r) => ({ ...r, values: { ...r.values, [id]: '' } })),
			original: Object.fromEntries(Object.entries(d.original).map(([k, v]) => [k, { ...v, [id]: '' }]))
		}));
	}

	function setDelimiter(value: Delimiter) {
		edit((d) => ({ ...d, delimiter: value }));
		if (textFocused) textDraft = toCsv($csvDoc);
	}

	function startColumnDrag(event: DragEvent, id: string) {
		draggedColumnId = id;
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/plain', id);
		}
	}

	function dropColumn(targetId: string) {
		const from = $csvDoc.columns.findIndex((c) => c.id === draggedColumnId);
		const to = $csvDoc.columns.findIndex((c) => c.id === targetId);
		draggedColumnId = null;
		if (from === -1 || to === -1 || from === to) return;
		edit((d) => {
			const columns = [...d.columns];
			const [moved] = columns.splice(from, 1);
			columns.splice(to, 0, moved);
			return { ...d, columns };
		});
	}

	// ---- the text side ---------------------------------------------------------------------

	function onTextFocus() {
		textDraft = toCsv($csvDoc);
		textFocused = true;
	}

	function onTextInput(e: Event) {
		textDraft = (e.currentTarget as HTMLTextAreaElement).value;
		edit((d) => docFromText(d, textDraft));
	}

	// pasting over the whole text (or into an empty one) is a new table: take its delimiter
	function onTextPaste(e: ClipboardEvent) {
		const area = e.currentTarget as HTMLTextAreaElement;
		const pasted = e.clipboardData?.getData('text') ?? '';
		const whole = area.value === '' || (area.selectionStart === 0 && area.selectionEnd === area.value.length);
		if (whole && pasted) edit((d) => ({ ...d, delimiter: detectDelimiter(pasted) }));
	}

	// ---- dropping a file on the page, Esc ------------------------------------------------------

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
		if (file) openCsvFile(file);
	}

	// Esc closes the download list first (and doesn't open the menu then)
	function onKeydownCapture(e: KeyboardEvent) {
		if (e.key === 'Escape' && showDownload) {
			showDownload = false;
			e.preventDefault();
		}
	}

	function download() {
		downloadOpen(titled && writeTitles, clearMarks, shownFormat, jsonNumbers);
		showDownload = false;
	}
</script>

<svelte:window
	ondragover={onDragOver}
	ondragleave={(e) => {
		if (!e.relatedTarget) dropping = false;
	}}
	ondrop={onDrop}
	onkeydowncapture={onKeydownCapture}
/>

<svelte:head><title>CSV editor · imge</title></svelte:head>

<div class="csv-editor">
	<!-- TOP BAR: the table's name, delimiter and titles -->
	<div class="topbar">
		<label class="field" title="The file name for downloading and saving">
			<span class="label">name</span>
			<input class="name-input" value={$csvDoc.name} oninput={(e) => edit((d) => ({ ...d, name: e.currentTarget.value }))} spellcheck="false" />
		</label>

		<!-- the download format, in view: JSON Lines and XML need a unique title on every column -->
		<label class="field" title={keysWhyNot ? `JSON Lines and XML need a unique title on every column: ${keysWhyNot}` : 'The format the ↓ button downloads'}>
			<span class="label">as</span>
			<select value={shownFormat} onchange={(e) => (format = e.currentTarget.value as ExportFormat)}>
				{#each EXPORT_FORMATS as f (f.id)}
					<option value={f.id} disabled={f.id !== 'csv' && !!keysWhyNot}>.{f.ext} ({f.label}){f.id !== 'csv' && keysWhyNot ? ': needs titles' : ''}</option>
				{/each}
			</select>
		</label>

		<label class="field" title="What separates the cells in the text and the downloaded file">
			<span class="label">delimiter</span>
			<select value={$csvDoc.delimiter} onchange={(e) => setDelimiter(e.currentTarget.value as Delimiter)}>
				{#each DELIMITERS as d (d.value)}<option value={d.value}>{d.label}</option>{/each}
			</select>
		</label>

		<span class="field">
			<span class="label">titles</span>
			<button
				type="button"
				class="small"
				disabled={!$csvDoc.rows.length}
				onclick={() => edit(firstRowAsTitles)}
				onmouseenter={() => hint('The first row becomes the column titles (a file with a header row)')}
				onmouseleave={unhint}>row 1 → titles</button
			>
			{#if titled}
				<button
					type="button"
					class="small"
					onclick={() => edit(titlesAsFirstRow)}
					onmouseenter={() => hint('Put the titles back into the data as the first row')}
					onmouseleave={unhint}>titles → row 1</button
				>
			{/if}
		</span>

		<!-- that a file can be dropped anywhere on the page; a click opens the file picker too -->
		<button
			type="button"
			class="drop-note"
			onclick={pickCsvFile}
			onmouseenter={() => hint('Drop a .csv, .tsv or .txt file anywhere on the page, or click to pick one')}
			onmouseleave={unhint}
		>
			<IconUpload />
			<span>drop a .csv file here to open it</span>
		</button>
	</div>

	{#if keysWhyNot}
		<p class="guide">
			Also downloads as <strong>.jsonl</strong> (JSON Lines) or <strong>.xml</strong> once every column has a title and no two are the same: type them in the column
			headers, or press <em>row 1 → titles</em> when the first row holds them. Now: {keysWhyNot}.
		</p>
	{/if}
	<p class="status" aria-live="polite">
		{#each statusParts as part, i (i)}{#if i > 0}<span class="sep">{' · '}</span>{/if}<span class:edits={part.edits}>{part.text}</span>{/each}
	</p>

	<div class="panes view-{$csvView}">
		<!-- TABLE -->
		{#if $csvView !== 'text'}
			<div class="table-container">
				<table>
					<thead>
						<tr>
							<th class="row-index sticky-top-left add-row-cell">
								<button type="button" onclick={addRow} title="Add a row at the end">+ row</button>
							</th>
							{#each $csvDoc.columns as column, index (column.id)}
								<th
									class="sticky-header"
									class:dragging={draggedColumnId === column.id}
									draggable="true"
									ondragstart={(e) => startColumnDrag(e, column.id)}
									ondragover={(e) => {
										if (draggedColumnId) e.preventDefault();
									}}
									ondrop={(e) => {
										if (!draggedColumnId) return;
										e.preventDefault();
										e.stopPropagation();
										dropColumn(column.id);
									}}
								>
									<div class="column-header">
										<span class="color-indicator" style:background-color={column.color}></span>
										<span class="drag-handle" title="Drag to reorder">⋮⋮</span>
										<input
											class="title-input"
											size="1"
											placeholder={columnLetter(index)}
											value={column.title}
											oninput={(e) => setColumn(index, 'title', e.currentTarget.value)}
											title="An optional title (shown only; kept with each saved table)"
										/>
										<input class="hex-input" size="1" value={column.color} onchange={(e) => setColor(index, e.currentTarget.value)} title="The column's colour (#rrggbb)" />
									</div>
								</th>
							{/each}
							<th class="add-column sticky-header">
								<button type="button" onclick={addColumn} title="Add a column">+</button>
							</th>
						</tr>
					</thead>
					<tbody>
						{#each $csvDoc.rows as row, rowIndex (row.id)}
							<tr data-row={row.id}>
								<td class="row-index sticky-left">{rowIndex + 1}</td>
								{#each $csvDoc.columns as column (column.id)}
									{@const edited = isEdited($csvDoc, row.id, column.id)}
									<td class="cell-wrapper" style:--active-col={column.color}>
										<div class="cell-content">
											{#if edited}
												<span class="edited-badge" title="Was: {$csvDoc.original[row.id]?.[column.id] || '(empty)'}"><IconExclamation /></span>
											{/if}
											<input class:text-edited={edited} size="1" value={row.values[column.id] ?? ''} oninput={(e) => setCell(row.id, column.id, e.currentTarget.value)} />
										</div>
									</td>
								{/each}
								<td class="empty-cell"></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{/if}

		<!-- PLAIN TEXT -->
		{#if $csvView !== 'table'}
			<div class="text-pane">
				{#if shownFormat !== 'csv'}
					<!-- the text side follows the "as" choice: JSON Lines / XML as a preview of the download -->
					<p class="text-label">
						Preview of {downloadName}, read only: edit in the table, or switch <em>as</em> to .csv to edit the text
					</p>
				{/if}
				<textarea
					class="csv-text"
					class:preview={shownFormat !== 'csv'}
					value={shownFormat === 'csv' ? text : preview}
					readonly={shownFormat !== 'csv'}
					spellcheck="false"
					aria-label={shownFormat === 'csv' ? 'The table as CSV text' : `Preview of ${downloadName}`}
					placeholder="Type or paste CSV here (one row per line, cells separated by the delimiter), or drop a .csv file on the page"
					onfocus={() => shownFormat === 'csv' && onTextFocus()}
					onblur={() => (textFocused = false)}
					oninput={onTextInput}
					onpaste={onTextPaste}
				></textarea>
			</div>
		{/if}
	</div>
</div>

{#if dropping}
	<div class="drop-overlay"><span>Drop a .csv, .tsv or .txt file to open it</span></div>
{/if}

<!-- BEFORE DOWNLOADING: the edited cells -->
{#if showDownload}
	<div class="modal-backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (showDownload = false)}>
		<div class="modal-content" role="dialog" aria-label="Download">
			<h2>Download {downloadName}</h2>
			<div class="formats" role="radiogroup" aria-label="Format">
				<span class="label">format</span>
				{#each EXPORT_FORMATS as f (f.id)}
					<label class="format" class:disabled={f.id !== 'csv' && keysWhyNot} title={f.id !== 'csv' && keysWhyNot ? `Needs a unique title on every column: ${keysWhyNot}` : `.${f.ext}`}>
						<input type="radio" name="format" value={f.id} disabled={f.id !== 'csv' && !!keysWhyNot} checked={shownFormat === f.id} onchange={() => (format = f.id)} />
						{f.label}
					</label>
				{/each}
			</div>
			{#if keysWhyNot}
				<p class="format-note">JSON Lines and XML need a unique title on every column ({keysWhyNot}); type them in the column headers, or use "row 1 → titles".</p>
			{:else if shownFormat === 'jsonl'}
				<p class="format-note">One object per row, the titles as keys.</p>
			{:else if shownFormat === 'xml'}
				<p class="format-note">A &lt;row&gt; per row; the titles as element names (or &lt;field name="…"&gt; when a title can't be one).</p>
			{/if}
			{#if changes.length > 0}
				<p class="modal-summary"><strong>{changes.length}</strong> edited cell{changes.length === 1 ? '' : 's'} since the table was opened:</p>
				<div class="changes-list-container">
					<table class="changes-table">
						<thead>
							<tr><th>Row</th><th>Column</th><th>Was</th><th>Now</th></tr>
						</thead>
						<tbody>
							{#each changes as change, i (i)}
								<tr>
									<td>#{change.row}</td>
									<td><strong>{change.column}</strong></td>
									<td class="old-value">{#if change.before}{change.before}{:else}<em>(empty)</em>{/if}</td>
									<td class="new-value">{#if change.after}{change.after}{:else}<em>(empty)</em>{/if}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				<label class="check"><input type="checkbox" bind:checked={clearMarks} /> clear the edit marks after downloading</label>
			{:else}
				<p class="no-changes-text">No cells edited since the table was opened.</p>
			{/if}
			{#if titled && shownFormat === 'csv'}
				<label class="check" title="Untitled columns get their letter"><input type="checkbox" bind:checked={writeTitles} /> write the column titles as the first row</label>
			{/if}
			{#if shownFormat === 'jsonl'}
				<label class="check" title="A column whose every value is a plain number (empty cells: null); a column with codes like 007 stays text"><input type="checkbox" bind:checked={jsonNumbers} /> columns of numbers as numbers</label>
			{/if}
			<div class="modal-actions">
				<button type="button" class="small" onclick={() => (showDownload = false)}>Cancel</button>
				<button type="button" class="small confirm" onclick={download}>Download</button>
			</div>
		</div>
	</div>
{/if}

<div class="access-wrapper" role="toolbar" aria-label="csv editor">
	{#each TOOLS as tool (tool.id)}
		<div
			class="access-function"
			role="button"
			tabindex="0"
			aria-label={tool.hint()}
			onclick={tool.action}
			onkeydown={(event) => event.key === 'Enter' && tool.action()}
			onmouseenter={() => hint(tool.hint())}
			onmouseleave={unhint}
		>
			<tool.icon />
		</div>
	{/each}
</div>

<AssistanceMsg />

<style>
	/* the page under the top navigation, full width: the bottom-left toolbar floats over it
	   (its buttons have their own background), as on the graph editor */
	.csv-editor {
		box-sizing: border-box;
		width: 100%;
		height: calc(100vh - 4rem);
		margin-top: 4rem;
		padding: 0 1rem 1.5rem;
		display: flex;
		flex-direction: column;
		color: var(--col);
		font-family:
			system-ui,
			-apple-system,
			'Segoe UI',
			Roboto,
			sans-serif;
	}

	/* ---- top bar ---------------------------------------------------------------------------- */

	.topbar {
		flex-shrink: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 1.2rem;
		font-size: 0.85rem;
	}

	.field {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
	}

	.label {
		opacity: 0.6;
	}

	.name-input,
	.field select {
		font: inherit;
		color: var(--col);
		background: transparent;
		border: none;
		border-bottom: 1px solid var(--col-border);
		padding: 0.15rem 0.2rem;
		outline: none;
		min-width: 0;
	}

	.name-input {
		width: 10rem;
	}

	.field select option {
		background: var(--bg);
	}

	/* buttons are reset globally (settings_overlay.css), so their look is set here, as in the menus */
	.small {
		font: inherit;
		font-size: 0.95em;
		color: var(--col);
		background: none;
		border: 1px solid color-mix(in srgb, var(--col) 25%, transparent);
		border-radius: 3px;
		padding: 0.1em 0.5em;
		cursor: pointer;
		white-space: nowrap;
	}

	.small:hover:not(:disabled) {
		border-color: var(--col-selected);
		color: var(--col-selected);
	}

	.small:disabled {
		opacity: 0.35;
		cursor: default;
	}

	/* the drop hint: a dashed, quiet box at the top bar's right end */
	.drop-note {
		margin-left: auto;
		display: inline-flex;
		align-items: center;
		gap: 0.45em;
		max-width: 100%;
		font: inherit;
		font-size: 0.95em;
		color: var(--col);
		background: none;
		border: 1px dashed color-mix(in srgb, var(--col) 35%, transparent);
		border-radius: 4px;
		padding: 0.25em 0.7em;
		opacity: 0.75;
		cursor: pointer;
	}

	.drop-note span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.drop-note :global(svg) {
		width: 1em;
		height: 1em;
		flex-shrink: 0;
	}

	.drop-note:hover {
		opacity: 1;
		border-color: var(--col-selected);
		color: var(--col-selected);
	}

	.status {
		flex-shrink: 0;
		margin: 0.5rem 0 0.4rem;
		font-size: 0.75rem;
		opacity: 0.6;
		min-height: 1.2em;
		overflow-wrap: anywhere;
	}

	/* guidance under the top bar: how to get the other formats */
	.guide {
		flex-shrink: 0;
		margin: 0.5rem 0 0;
		padding: 0.35rem 0.6rem;
		font-size: 0.78rem;
		line-height: 1.45;
		border-left: 2px solid var(--col-selected);
		background: color-mix(in srgb, var(--col) 5%, transparent);
		border-radius: 0 4px 4px 0;
		overflow-wrap: anywhere;
	}

	.status .edits {
		color: #e67e22;
	}

	/* ---- panes: table and text side by side, or one of them ------------------------------ */

	.panes {
		flex: 1;
		min-height: 0;
		min-width: 0;
		display: flex;
		gap: 0.75rem;
	}

	/* each pane scrolls inside itself; the page never does sideways */
	.table-container,
	.text-pane {
		flex: 1 1 0;
		min-width: 0;
		min-height: 0;
	}

	.table-container {
		overflow: auto;
		position: relative;
	}

	.text-pane {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}

	/* above a JSON Lines / XML preview: what it is and how to edit */
	.text-label {
		flex-shrink: 0;
		margin: 0;
		font-size: 0.75rem;
		opacity: 0.7;
		overflow-wrap: anywhere;
	}

	.csv-text.preview {
		border-style: dashed;
		border-color: color-mix(in srgb, var(--col) 25%, transparent);
		cursor: default;
	}

	.csv-text {
		box-sizing: border-box;
		flex: 1;
		min-width: 0;
		width: 100%;
		resize: none;
		margin: 0;
		padding: 0.6rem 0.75rem;
		font-family: var(--main-font, ui-monospace, 'Cascadia Mono', Consolas, monospace);
		font-size: 0.85rem;
		line-height: 1.55;
		tab-size: 4;
		color: var(--col);
		background: color-mix(in srgb, var(--col) 5%, transparent);
		border: 1px solid transparent;
		border-radius: 6px;
		outline: none;
		white-space: pre;
		overflow: auto;
	}

	.csv-text:focus {
		border-color: var(--col-border);
	}

	/* narrow screens: the text under the table */
	@media (max-width: 800px) {
		.csv-editor {
			padding: 0 0.75rem 1.5rem;
		}

		.panes.view-split {
			flex-direction: column;
		}
	}

	/* ---- table (no lines; sticky blurred header) ------------------------------------------- */

	table {
		border-collapse: separate;
		border-spacing: 2px 3px;
	}

	th,
	td {
		border: none;
		padding: 0;
		color: var(--col);
	}

	.sticky-header,
	.sticky-top-left {
		position: sticky;
		top: 0;
		z-index: 30;
		background: rgba(0, 0, 0, 0.2);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		text-align: left;
		font-weight: normal;
		border-radius: 6px;
	}

	/* the # column stays put while the table scrolls sideways: solid, so cells don't show through */
	.sticky-top-left {
		left: 0;
		z-index: 40;
		background: var(--bg);
	}

	.sticky-left {
		position: sticky;
		left: 0;
		z-index: 5;
		background: var(--bg);
	}

	.cell-content {
		display: flex;
		align-items: center;
		padding-left: 0.5rem;
		border-radius: 6px;
	}

	.edited-badge {
		display: inline-flex;
		align-items: center;
		color: #e67e22;
		flex-shrink: 0;
		margin-right: 0.2rem;
		user-select: none;
	}

	.row-index {
		width: 2.2rem;
		min-width: 2.2rem;
		text-align: center;
		font-size: 0.8rem;
		user-select: none;
		/* faded text, not opacity: the cell's background must stay solid over scrolled cells */
		color: color-mix(in srgb, var(--col) 70%, transparent);
	}

	.column-header {
		min-width: 9rem;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.4rem 0.5rem;
	}

	.color-indicator {
		width: 4px;
		height: 1.2rem;
		border-radius: 2px;
		flex-shrink: 0;
	}

	.drag-handle {
		flex-shrink: 0;
		cursor: grab;
		user-select: none;
		font-size: 0.85rem;
		opacity: 0.7;
	}

	th.dragging {
		opacity: 0.4;
	}

	.title-input {
		flex: 1;
		min-width: 4rem;
		border: none;
		outline: none;
		background: transparent;
		color: var(--col);
		font-family: inherit;
		font-size: 0.88rem;
		font-weight: 600;
	}

	.title-input::placeholder {
		color: var(--col);
		opacity: 0.5;
		font-weight: 400;
	}

	.hex-input {
		width: 4.2rem;
		padding: 0.15rem 0.3rem;
		border: none;
		border-radius: 4px;
		background: transparent;
		color: var(--col);
		font-size: 0.7rem;
		text-align: center;
		opacity: 0.7;
		outline: none;
	}

	td input {
		width: 100%;
		min-width: 6rem;
		box-sizing: border-box;
		padding: 0.6rem 0.5rem;
		border: none;
		outline: none;
		background: transparent;
		color: var(--col);
		font-family: inherit;
		font-size: 0.9rem;
		border-radius: 6px;
		transition: color 0.15s ease;
	}

	/* editing: the text in the column's colour; edited: autumn yellow */
	td input:focus,
	td input.text-edited:focus {
		color: var(--active-col);
	}

	td input.text-edited {
		color: #d35400;
		font-weight: 600;
	}

	.add-column button,
	.add-row-cell button {
		cursor: pointer;
		border: none;
		background: transparent;
		color: var(--col);
		font: inherit;
		border-radius: 6px;
		white-space: nowrap;
	}

	.add-column button {
		width: 100%;
		height: 100%;
		padding: 0.4rem 0.6rem;
		font-size: 1.1em;
	}

	.add-row-cell button {
		padding: 0.4rem 0.6rem;
		font-size: 0.85rem;
	}

	.add-column button:hover,
	.add-row-cell button:hover {
		opacity: 0.6;
	}

	/* ---- dropping a file (as the keyboard page) ------------------------------------------- */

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

	/* ---- before downloading ---------------------------------------------------------------- */

	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		backdrop-filter: blur(6px);
		-webkit-backdrop-filter: blur(6px);
		display: flex;
		justify-content: center;
		align-items: center;
		z-index: 100;
	}

	.modal-content {
		box-sizing: border-box;
		background: var(--bg);
		border: 1px solid var(--col-border);
		color: var(--col);
		padding: 1.5rem;
		border-radius: 8px;
		width: 540px;
		max-width: calc(100vw - 2rem);
		max-height: 80vh;
		display: flex;
		flex-direction: column;
		font-size: 0.9rem;
	}

	.modal-content h2 {
		margin: 0 0 0.5rem;
		font-size: 1.1rem;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.no-changes-text {
		opacity: 0.7;
	}

	.changes-list-container {
		flex: 1;
		overflow-y: auto;
		margin-bottom: 0.8rem;
		max-height: 280px;
	}

	.changes-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.85rem;
	}

	.changes-table th,
	.changes-table td {
		padding: 0.45rem 0.7rem;
		text-align: left;
		overflow-wrap: anywhere;
	}

	.changes-table th {
		font-weight: 600;
		position: sticky;
		top: 0;
		background: var(--bg);
	}

	.old-value {
		text-decoration: line-through;
		opacity: 0.5;
	}

	.new-value {
		color: #e67e22;
		font-weight: 600;
	}

	.check {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.85rem;
		margin-bottom: 0.8rem;
	}

	.modal-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.6rem;
		margin-top: 0.4rem;
	}

	.small.confirm {
		font-weight: 600;
	}

	/* the download format: CSV, JSON Lines, XML */
	.formats {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3rem 0.9rem;
		margin: 0.2rem 0 0.5rem;
		font-size: 0.85rem;
	}

	.format {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		cursor: pointer;
	}

	.format.disabled {
		opacity: 0.4;
		cursor: default;
	}

	.format-note {
		margin: 0 0 0.7rem;
		font-size: 0.8rem;
		opacity: 0.7;
		overflow-wrap: anywhere;
	}
</style>
