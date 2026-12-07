<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-11-29
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The Saved tab of the CSV editor's Esc menu (registered by routes/csv_editor/+page.svelte),
	// in the look of the keyboard page's Saved tab: save the open table under a name, and the
	// tables saved in this browser, each with its own column titles and colours: open, save
	// over, download or delete. State and actions: ./store.ts.
	import { menuOpen } from '../../stores/imge_main';
	import { csvDoc, savedTables, csvStatus, saveOpenTable, openSavedTable, downloadSavedTable, deleteSavedTable } from './store';

	// the name to save under: the open table's name until the user types another
	let name = $state('');
	let typed = $state(false);
	$effect(() => {
		if (!typed) name = $csvDoc.name;
	});

	function save(e: SubmitEvent): void {
		e.preventDefault();
		if (saveOpenTable(name)) typed = false;
	}

	function open(id: string): void {
		if (openSavedTable(id)) menuOpen.set(false);
	}

	const DATE = new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
	const when = (iso: string) => (iso ? DATE.format(new Date(iso)) : '');
	const titlesOf = (s: (typeof $savedTables)[number]) => s.doc.columns.map((c) => c.title).filter(Boolean);

	// the row's actions: label, hover text, what it does
	const ACTIONS: { label: string; title: string; run: (id: string) => unknown }[] = [
		{ label: 'open', title: 'Open this table (asks first when the open one has changes)', run: open },
		{ label: 'save over', title: 'Save the open table over this one', run: (id) => saveOpenTable($savedTables.find((s) => s.id === id)?.name) },
		{ label: 'download', title: 'Download it as .csv, without opening it', run: downloadSavedTable },
		{ label: 'delete', title: 'Delete it from this browser', run: deleteSavedTable }
	];
</script>

<div class="saved-menu">
	<section>
		<h3>Save the open table</h3>
		<form class="row" onsubmit={save}>
			<input class="name" aria-label="Name to save under" bind:value={name} oninput={() => (typed = true)} maxlength="80" />
			<button class="action" type="submit">Save in this browser</button>
		</form>
	</section>

	<section>
		<h3>Tables in this browser ({$savedTables.length})</h3>
		{#if $savedTables.length}
			<ul class="list">
				{#each $savedTables as entry (entry.id)}
					<li class:current={entry.name === $csvDoc.name}>
						<button class="entry-name" title="Open this table" onclick={() => open(entry.id)}>{entry.name}</button>
						<span class="note">
							{entry.doc.rows.length} rows × {entry.doc.columns.length} columns · {titlesOf(entry).length ? `titles: ${titlesOf(entry).join(', ')}` : 'no titles'} · saved {when(entry.savedAt)}
						</span>
						<div class="row actions">
							{#each ACTIONS as act (act.label)}
								<button class="small" class:danger={act.label === 'delete'} title={act.title} onclick={() => act.run(entry.id)}>{act.label}</button>
							{/each}
						</div>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="note">Nothing saved yet. Save the open table above (or with the disk button at the bottom left) to keep a copy under a name.</p>
		{/if}
	</section>

	<p class="note">
		Each saved table keeps its own column titles and colours. The open table is also kept here by itself after every change, so a
		reload continues where you were. All of it stays in this browser only; clearing the site's data removes it.
		<strong>Download</strong> a table to keep it elsewhere.
	</p>

	{#if $csvStatus}<p class="status">{$csvStatus}</p>{/if}
</div>

<style>
	.saved-menu {
		display: flex;
		flex-direction: column;
		gap: 1em;
		text-align: left;
		min-width: min(36em, 100%);
		max-width: 40em;
	}

	h3 {
		margin: 0 0 0.4em;
		font-size: 0.8em;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		opacity: 0.7;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5em;
		margin: 0.3em 0;
		font-size: 0.85em;
	}

	.name {
		font: inherit;
		color: var(--col);
		background: var(--bg);
		border: 1px solid color-mix(in srgb, var(--col) 25%, transparent);
		border-radius: 3px;
		padding: 0.2em 0.5em;
		min-width: 12em;
		flex: 1;
	}

	/* buttons are reset globally (settings_overlay.css), so their look is set here */
	.action,
	.small {
		font: inherit;
		color: var(--col);
		background: none;
		border: 1px solid color-mix(in srgb, var(--col) 25%, transparent);
		border-radius: 3px;
		padding: 0.2em 0.6em;
		cursor: pointer;
	}

	.small {
		font-size: 0.85em;
		padding: 0.1em 0.5em;
	}

	.action:hover,
	.small:hover {
		border-color: var(--col-selected);
		color: var(--col-selected);
	}

	.small.danger:hover {
		border-color: #ff3e00;
		color: #ff3e00;
	}

	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.7em;
	}

	.list li {
		display: flex;
		flex-direction: column;
		gap: 0.15em;
		padding-left: 0.6em;
		border-left: 2px solid transparent;
	}

	.list li.current {
		border-left-color: var(--col-selected);
	}

	.entry-name {
		font: inherit;
		font-weight: 600;
		color: var(--col);
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		text-align: left;
	}

	.entry-name:hover {
		color: var(--col-selected);
	}

	.actions {
		margin: 0.2em 0 0;
	}

	.note,
	.status {
		margin: 0;
		font-size: 0.75em;
		opacity: 0.6;
		overflow-wrap: anywhere;
	}

	.status {
		opacity: 1;
	}
</style>
