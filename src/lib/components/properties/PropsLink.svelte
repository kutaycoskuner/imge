<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-12-02
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// Properties panel section for the selected link: name (editable), the text at each end
	// (sourceLabel / targetLabel: UML multiplicities, roles), id, the two ends (a click selects
	// that node) and a delete button.
	import PropText from './PropText.svelte';
	import { graph, selection, renameLink, removeLink, setLinkEndLabel } from '$lib/graph/store';
	import type { LinkEnd } from '$lib/graph/types';
	import { nodeLabel } from '$lib/graph/node-types';
	import type { PanelContext } from './sections';

	export let ctx: PanelContext;
	$: link = ctx.link!;

	// "node label · port label" for one end of the link
	function describe(end: LinkEnd): string {
		const node = ctx.graph.data.nodes.find((n) => n.id === end.node);
		const port = node?.ports.find((p) => p.id === end.port);
		return `${node ? nodeLabel(node) : end.node} · ${port?.label ?? end.port}`;
	}

	// the end labels' fields, as data: which end, the row title, what it's for, an example
	const END_LABELS: { end: 'source' | 'target'; title: string; hint: string; example: string }[] = [
		{ end: 'source', title: 'Source end', hint: 'Text at the source end (the From node), e.g. a multiplicity or a role', example: '0..1' },
		{ end: 'target', title: 'Target end', hint: 'Text at the target end (the To node), e.g. a multiplicity or a role', example: '0..*' }
	];

	// the two ends, as data for one template
	$: ends = [
		{ title: 'From', end: link.source, text: describe(link.source) },
		{ title: 'To', end: link.target, text: describe(link.target) }
	];

	function remove(): void {
		const id = link.id;
		graph.update((g) => removeLink(g, id));
		selection.set({ nodes: [], link: null });
	}
</script>

<dl class="props">
	<dt>Name</dt>
	<dd>
		<PropText
			label="Link name"
			placeholder="no name"
			value={link.name ?? ''}
			onCommit={(name) => graph.update((g) => renameLink(g, link.id, name))}
		/>
	</dd>

	<!-- text at each end (UML multiplicities 0..1 / 0..*, role names), drawn past the end's mark -->
	{#each END_LABELS as e (e.end)}
		<dt title={e.hint}>{e.title}</dt>
		<dd>
			<PropText
				label={e.hint}
				placeholder="e.g. {e.example}"
				value={(e.end === 'source' ? link.sourceLabel : link.targetLabel) ?? ''}
				onCommit={(text) => graph.update((g) => setLinkEndLabel(g, link.id, e.end, text))}
			/>
		</dd>
	{/each}

	<dt>Id</dt>
	<dd class="prop-mono">{link.id}</dd>

	{#each ends as { title, end, text }}
		<dt>{title}</dt>
		<dd>
			<button class="prop-row" on:click={() => selection.set({ nodes: [end.node], link: null })} title="Select this node">
				<span>{text}</span>
			</button>
		</dd>
	{/each}
</dl>
<div class="prop-actions">
	<button class="prop-button danger" on:click={remove}>Delete link</button>
</div>
