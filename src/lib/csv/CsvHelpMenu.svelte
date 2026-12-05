<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-12-05
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The How to use tab of the CSV editor's Esc menu (registered by
	// routes/csv_editor/+page.svelte): short instructions by topic, in the look of the
	// keyboard page's and graph editor's help tabs; key caps drawn by Kbd. The full
	// description is docs/csv-editor.md (keep both in step).
	import Kbd from '$lib/components/Kbd.svelte';

	// each row: what you do (key caps or words) and what happens
	type Row = { keys?: string[]; input?: string; text: string };
	const HELP: { section: string; rows: Row[] }[] = [
		{
			section: 'Table and text',
			rows: [
				{ input: 'View button', text: 'Split (table and text side by side), table only or text only (the window icon, bottom left)' },
				{ input: 'Type in a cell', text: 'The text side follows at once' },
				{ input: 'Type in the text', text: 'One row per line, cells separated by the delimiter; the table follows as you type' },
				{ input: 'Paste over the text', text: 'Pasting a whole table takes its delimiter (comma, semicolon or tab)' },
				{ input: '+ row, +', text: 'In the table’s first line: + row (top left) adds a row at the end, + (right) a column' },
				{ input: 'Drag ⋮⋮', text: 'Move a column' }
			]
		},
		{
			section: 'Columns',
			rows: [
				{ input: 'Title', text: 'Optional, shown above the column (its letter when empty); kept with each saved table, not written to the file unless asked' },
				{ input: 'row 1 → titles', text: 'A file with a header row: its first row becomes the titles (titles → row 1 puts them back)' },
				{ input: 'Colour', text: 'The #rrggbb after the title: the column’s mark, and the text colour while editing' }
			]
		},
		{
			section: 'Edits',
			rows: [
				{ input: '! and yellow text', text: 'A cell changed since the table was opened; hover the ! to see what it was' },
				{ input: 'Download', text: 'Lists every edited cell first; the marks can be cleared with it' }
			]
		},
		{
			section: 'Files and this browser',
			rows: [
				{ input: 'Kept in the browser', text: 'The open table stays here between visits, but only in this browser' },
				{ input: 'Save', text: 'Keeps a copy under a name (the disk button, or the Saved tab)' },
				{ input: 'Saved tab', text: 'Every saved table: open, save over, download or delete' },
				{ input: 'Open a file', text: 'Pick a .csv, .tsv or .txt (the ↑ button) or drop one on the page; the delimiter is found by itself' },
				{ input: 'Download', text: 'The ↓ button: the table as name.csv, with the delimiter chosen at the top' },
				{ input: 'JSON Lines, XML', text: 'Also in the download dialog when every column has a title and no two are the same: one object (or <row>) per row, the titles as names' },
				{ input: 'Plot it', text: 'Function plotting → Data → From the CSV editor plots this table’s columns of numbers' },
				{ input: 'New', text: 'An empty 3 × 3 table (the + button); asks first when the open one has changes' }
			]
		},
		{
			section: 'Toolbar and menu',
			rows: [
				{ keys: ['Esc'], text: 'Open or close this menu' },
				{ input: 'Gear (bottom left)', text: 'Open this menu; hover a toolbar button to see what it does' }
			]
		}
	];
</script>

<div class="help-menu">
	{#each HELP as group (group.section)}
		<section>
			<h3>{group.section}</h3>
			<dl>
				{#each group.rows as row, i (i)}
					<dt class:words={!row.keys}>
						{#if row.keys}
							{#each row.keys as combo, k (k)}{#if k > 0}<span class="or">/</span>{/if}<Kbd keys={combo} />{/each}
						{:else}
							{row.input}
						{/if}
					</dt>
					<dd>{row.text}</dd>
				{/each}
			</dl>
		</section>
	{/each}
</div>

<style>
	.help-menu {
		display: flex;
		flex-direction: column;
		gap: 1em;
		min-width: min(32em, 80vw);
		max-width: 40em;
		text-align: left;
	}

	h3 {
		margin: 0 0 0.4em;
		font-size: 0.75em;
		text-transform: uppercase;
		opacity: 0.7;
	}

	dl {
		display: grid;
		grid-template-columns: minmax(10em, max-content) 1fr;
		gap: 0.35em 1.2em;
		margin: 0;
		font-size: 0.85em;
	}

	dt {
		white-space: nowrap;
	}

	dt.words {
		opacity: 0.85;
	}

	dd {
		margin: 0;
	}

	.or {
		margin: 0 0.3em;
		opacity: 0.5;
	}

	@media (max-width: 600px) {
		dl {
			grid-template-columns: 1fr;
		}
		dt {
			white-space: normal;
			font-weight: 600;
		}
	}
</style>
