<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-12-05
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The How to use tab of the function plotting page's Esc menu (registered by
	// routes/function_plotting/+page.svelte):
	// short instructions by topic, in the look of the other pages' help tabs; key caps drawn by
	// Kbd. The full description is docs/function-plotting.md (keep both in step).
	import Kbd from '$lib/components/Kbd.svelte';

	type Row = { keys?: string[]; input?: string; text: string };
	const HELP: { section: string; rows: Row[] }[] = [
		{
			section: 'Functions',
			rows: [
				{ input: 'Type f(x)', text: 'e.g. sin(x), x^2/4 - 1, a*sin(b*x) + c; "y =" in front is fine' },
				{ input: 'Writing', text: '+ - * / ^, 2x and 3(x+1) multiply; sin cos tan exp ln log sqrt abs …; pi, e' },
				{ input: 'Colour dot', text: 'Show or hide that function' },
				{ input: 'Hover the plot', text: 'The value of every function at that x' }
			]
		},
		{
			section: 'Continuity, differentiability, slope',
			rows: [
				{ input: 'Breaks: mark them', text: 'Jumps (open / filled dots), holes (open dot), asymptotes (dashed), ends of the domain, corners (diamond); listed under the function' },
				{ input: 'f′: dashed', text: 'The derivative, in the function’s colour' },
				{ input: 'Plot: Slope ☐ show', text: 'The tangent at the mouse (or at x₀) with its slope; at a corner both one-sided slopes; none where f jumps; its settings in the Slope section' },
				{ input: '▶ beside x₀', text: 'Sweeps x₀ across the plot: watch the slope change' }
			]
		},
		{
			section: 'Parameters and animation',
			rows: [
				{ input: 'Any other letter', text: 'Becomes a parameter (a, b, k …) with a slider; its range is editable' },
				{ input: '▶ beside a slider', text: 'Moves that parameter back and forth: watch how the curve changes' },
				{ input: '▶ in the toolbar', text: 'Plays or pauses every parameter (functions) or the map (linear map)' }
			]
		},
		{
			section: 'Linear map',
			rows: [
				{ input: 'Matrix [a b; c d]', text: 'Its columns are where î = (1, 0) and ĵ = (0, 1) land; drag their tips to set them' },
				{ input: '▶ / the t slider', text: 'From the identity (t = 0) to the map (t = 1): the grid, the unit square, î, ĵ and the F move' },
				{ input: 'Determinant', text: 'How areas scale (the yellow square); negative: flipped (red); 0: squashed flat' },
				{ input: 'Presets', text: 'Rotation, shear, scale, reflection, projections, a singular map' }
			]
		},
		{
			section: 'Projection',
			rows: [
				{ input: 'Drag u and v', text: 'By their round tips; or type them in the Vectors section' },
				{ input: 'Cyan arrow', text: 'The projection of u onto v’s line (dashed): the point of the line closest to u' },
				{ input: 'Dashed line, square', text: 'u − proj, perpendicular to v (the right angle); θ: the angle between u and v' },
				{ input: 'Play', text: 'u’s tip drops onto v’s line; the numbers: |u|, |v|, u · v, θ, the projection' }
			]
		},
		{
			section: 'Data (CSV, JSON)',
			rows: [
				{ input: 'Drop a file', text: 'Anywhere on the page (or Open a file…, or the toolbar’s upload button): it is plotted in Data mode' },
				{ input: '.csv .tsv .txt', text: 'Values separated by , ; or tab; a first row of text above numbers becomes the titles; 1,5 counts when ; separates the cells' },
				{ input: '.json .jsonl', text: 'An array of objects [{"x": 1, "y": 2}, …] or of rows; JSON Lines: one object per line' },
				{ input: 'From the CSV editor', text: 'Plots the table open in the CSV editor, with its titles' },
				{ input: 'Axes, Series', text: 'X: a column of numbers, a column of labels (months, names: categories) or the row number; every other column of numbers a series with its colour' },
				{ input: 'Style', text: 'Discrete (months, items, counts): bars, each up to halfway to its neighbours, series side by side, or points. Continuous (time, distance): lines and points, or lines. At first bars for labels or a few whole numbers' },
				{ input: 'Hover / corners button', text: 'The nearest point with its row / fit the data again (each axis has its own scale)' }
			]
		},
		{
			section: 'View and panel',
			rows: [
				{ keys: ['N'], text: 'Show or hide the panel (or its chevron, or the toolbar button)' },
				{ input: 'Drag', text: 'Move the plane (or a round handle: u, v, î, ĵ)' },
				{ input: 'Frame edge / corner', text: 'Resize the plot; it stays centred (min / max size); double-click: the start size' },
				{ input: 'Wheel / + −', text: 'Zoom around the mouse (toolbar: around the middle)' },
				{ input: 'Corners button', text: 'Back to the start view' },
				{ keys: ['Esc'], text: 'Open or close this menu' }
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
