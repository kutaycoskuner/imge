<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-11-29
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The Examples tab of the CSV editor's Esc menu (registered by routes/csv_editor/+page.svelte):
	// the example tables listed in static/data/csv/index.json (e.g. Ankara places with their
	// coordinates); a click opens one (asks first when the open table has changes).
	import { onMount } from 'svelte';
	import { menuOpen } from '../../stores/imge_main';
	import { listCsvExamples, openCsvExample, csvStatus, type CsvExample } from './store';

	let examples = $state<CsvExample[]>([]);
	let loaded = $state(false);
	onMount(async () => {
		examples = await listCsvExamples();
		loaded = true;
	});

	async function open(example: CsvExample): Promise<void> {
		if (await openCsvExample(example)) menuOpen.set(false);
	}
</script>

<div class="examples-menu">
	<h3>Example tables</h3>
	{#if examples.length}
		<ul>
			{#each examples as example (example.file)}
				<li>
					<button class="example" title="Open {example.name}" onclick={() => open(example)}>{example.name}</button>
					<span class="note">{example.description}</span>
				</li>
			{/each}
		</ul>
	{:else if loaded}
		<p class="note">The example list couldn't be loaded.</p>
	{/if}
	<p class="note">An example opens as a new table: save it under a name or download it to keep your changes.</p>
	{#if $csvStatus}<p class="status">{$csvStatus}</p>{/if}
</div>

<style>
	.examples-menu {
		display: flex;
		flex-direction: column;
		gap: 0.8em;
		text-align: left;
		min-width: min(32em, 100%);
		max-width: 40em;
	}

	h3 {
		margin: 0;
		font-size: 0.8em;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		opacity: 0.7;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.7em;
	}

	li {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.2em;
	}

	/* buttons are reset globally (settings_overlay.css), so their look is set here */
	.example {
		font: inherit;
		font-size: 0.9em;
		color: var(--col);
		background: none;
		border: 1px solid color-mix(in srgb, var(--col) 25%, transparent);
		border-radius: 3px;
		padding: 0.2em 0.7em;
		cursor: pointer;
	}

	.example:hover {
		border-color: var(--col-selected);
		color: var(--col-selected);
	}

	.note,
	.status {
		margin: 0;
		font-size: 0.75em;
		opacity: 0.6;
	}

	.status {
		opacity: 1;
	}
</style>
