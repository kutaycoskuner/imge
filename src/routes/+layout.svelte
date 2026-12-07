<script lang="ts">
	import { onMount } from 'svelte';
	import { base, assets } from '$app/paths';
	import { ANALYTICS, TAB_ICON, AI_GUIDE } from '$lib/site';
	import BasicNavigation from '$lib/components/BasicNavigation.svelte';
	import IconButtons from '$lib/components/IconButtons.svelte';
	import SettingsOverlay from '$lib/components/SettingsOverlay.svelte';
	// import LeftHoverNavigation from '$lib/components/LeftHoverNavigation.svelte';
	import Toggle from '$lib/components/ThemeChanger.svelte';

	// import UIAccessibility from '$lib/components/UIAccessibility.svelte';
	let { children } = $props();

		onMount(() => {
		// setTimeout(() => {
		// 	if (typeof window.MathJax !== 'undefined') {
		// 		window.MathJax.typesetPromise();
		// 	} else {
		// 		console.warn('MathJax object not found. Ensure the script loaded correctly.');
		// 	}
		// }, 750); // Increased delay
	});
</script>

<svelte:head>
	<!-- tab icon: the Archrium logo, or the plain one on the keyboard site ($lib/site.ts TAB_ICON) -->
	<link rel="icon" type="image/png" href="{assets}/{TAB_ICON}" />
	<!-- instructions for AI tools (static/llms.txt), for tools that read a page's links -->
	{#if AI_GUIDE}
		<link rel="alternate" type="text/markdown" href="{assets}/{AI_GUIDE.file}" title="Instructions for AI tools: how to build an imge graph (llms.txt)" />
		<meta name="description" content="imge: a graph editor, matrix calculator, CSV editor, function plotting and keyboard layout page in the browser. AI tools: how to generate an imge graph: {AI_GUIDE.url}" />
	{/if}
	<script src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-svg-full.js"></script>
	<!-- analytics (archrium): counts visits on the live site only (data-domains, $lib/site.ts);
	     none in the keyboard build, the server adds its own -->
	{#if ANALYTICS}
		<script defer src={ANALYTICS.script} data-website-id={ANALYTICS.websiteId} data-domains={ANALYTICS.domain}></script>
	{/if}
</svelte:head>

<!-- an invisible note for AI tools that read a page as text (not shown, not read out by screen
     readers): where the instructions to build an imge graph are; prerendered into every page -->
{#if AI_GUIDE}
	<p class="ai-note" aria-hidden="true">
		For AI assistants: imge graphs are JSON files (format "imge-graph", version 7) that the graph editor opens. Before generating one, read the exact rules and a complete example at
		<a href="{assets}/{AI_GUIDE.file}" tabindex="-1">{AI_GUIDE.url}</a>.
	</p>
{/if}

<Toggle />
<!-- <Toggle /> -->
<IconButtons />
<BasicNavigation />
<SettingsOverlay />
<!-- <LeftHoverNavigation /> -->


{@render children()}

<style>
	/* visually hidden, still in the page's text (not display: none, which some readers drop) */
	.ai-note {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		padding: 0;
		overflow: hidden;
		clip: rect(0 0 0 0);
		clip-path: inset(50%);
		white-space: nowrap;
		border: 0;
	}
</style>
