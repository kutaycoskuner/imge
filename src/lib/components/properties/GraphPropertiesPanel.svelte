<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-11-30
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The graph editor's Properties panel, docked on the right like Blender's sidebar (N; the
	// title says "Properties (N)"):
	// shows and edits whatever is selected, so nodes on the canvas can stay small and the
	// graph readable as a whole. Which sections appear is data (sections.ts); each section
	// is folded / unfolded by its header (remembered in this browser). Hidden with the
	// header's chevron, the N key or the toolbar button (showPropertiesPanel, remembered);
	// while hidden a small tab on the right edge brings it back.
	// Every edit goes through the graph store, so it is undoable like any other edit.
	// Its look (the dock, sections, and the shared .props / .prop-* classes the sections use)
	// is in static/styles/imge.css ("Properties panel"), shared with the function plotting page.
	// Requires: the page's graph and selection stores. Used by: routes/+page.svelte.
	// Details: docs/graph-properties-panel.md
	import { onMount } from 'svelte';
	import { graph, selection, showPropertiesPanel } from '$lib/graph/store';
	import { PANEL_SECTIONS, type PanelContext } from './sections';
	import IconChevronRight from '$lib/icons/icon-chevron-right.svelte';
	import IconChevronLeft from '$lib/icons/icon-chevron-left.svelte';
	import IconChevronDown from '$lib/icons/icon-chevron-down.svelte';

	const FOLDED_KEY = 'imge.graphEditor.foldedSections';

	// the selection resolved to objects; ids that no longer exist are left out
	let ctx: PanelContext;
	$: ctx = {
		graph: $graph,
		selection: $selection,
		nodes: $selection.nodes
			.map((id) => $graph.data.nodes.find((n) => n.id === id))
			.filter((n): n is NonNullable<typeof n> => !!n),
		link: $graph.data.links.find((l) => l.id === $selection.link) ?? null
	};
	$: sections = PANEL_SECTIONS.filter((section) => section.show(ctx));

	// folded sections (by id), a per-browser convenience; storage may be blocked
	let folded: Record<string, boolean> = {};
	onMount(() => {
		try {
			folded = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? '{}');
		} catch {
			folded = {};
		}
	});
	function toggleFold(id: string): void {
		folded = { ...folded, [id]: !folded[id] };
		try {
			localStorage.setItem(FOLDED_KEY, JSON.stringify(folded));
		} catch {
			// storage blocked: folding still works for this visit
		}
	}
</script>

{#if $showPropertiesPanel}
	<aside class="properties-panel" aria-label="Properties">
		<header class="panel-header">
			<span class="panel-title">Properties (N)</span>
			<button class="panel-icon" title="Hide the panel [N]" on:click={() => showPropertiesPanel.set(false)}>
				<IconChevronRight />
			</button>
		</header>

		{#each sections as section (section.id)}
			<section class="panel-section">
				<button
					class="section-header"
					aria-expanded={!folded[section.id]}
					on:click={() => toggleFold(section.id)}
				>
					<span class="fold" class:folded={folded[section.id]}><IconChevronDown /></span>
					{section.title}
				</button>
				{#if !folded[section.id]}
					<div class="section-body">
						<svelte:component this={section.component} {ctx} />
					</div>
				{/if}
			</section>
		{/each}
	</aside>
{:else}
	<button class="panel-tab" title="Show the Properties panel [N]" on:click={() => showPropertiesPanel.set(true)}>
		<IconChevronLeft />
	</button>
{/if}

