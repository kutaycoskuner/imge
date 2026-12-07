<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : unknown (before 2026-10-14), Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-12-05
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// Graph editor toolbar (bottom left): zoom in/out toward the screen center, fit graph,
	// transpose (switch the direction left-to-right / top-to-bottom and turn the layout; the icon's
	// strong arrow is the current direction), dot grid on / off, snap to grid on / off, port
	// look (filled -> hollow -> hidden -> filled), canvas / text view (experimental), Properties
	// panel on / off,
	// undo / redo (also Ctrl+Z / Ctrl+Y; the only way on a touch screen),
	// add node at the screen center; then the buttons every page has, in the shared order and
	// with the shared icons ($lib/toolbar.ts): open graph (opens the Esc menu), export as image
	// (a flyout with PNG / JPG / SVG, $lib/graph/export-image.ts), download, and at the bottom
	// settings (a gear: the Esc menu on its Config tab, so the options are one click away).
	// Hover hints show each button's key in [brackets], drawn as key caps by AssistanceMsg.
	// Camera changes go through $lib/camera.ts; export is dispatched to the page. The buttons
	// are a data list (`buttons`); their icons live in $lib/icons.
	import { browser } from '$app/environment';
	import { onMount, onDestroy } from 'svelte';
	import { createEventDispatcher } from 'svelte';

	import { screenSizeIndex, assistanceMsg, colorMode, menuOpen, menuTab } from '../../stores/imge_main';
	import { ZOOM_STEP, camera, zoomAt } from '$lib/camera';
	import { exportGraphImage, PNG_SCALE, type ImageFormat } from '$lib/graph/export-image';
	import {
		createNodeAt,
		graph,
		setDirection,
		measureNodeSizes,
		showDotGrid,
		snapToGrid,
		showPropertiesPanel,
		portLook,
		PORT_LOOKS,
		viewMode,
		avoidOverlaps,
		highlightLinked
	} from '$lib/graph/store';

	// dot grid on / off (a display setting, remembered in this browser)
	const toggleDotGrid = () => {
		showDotGrid.update((shown) => !shown);
		handleMouseOver($showDotGrid ? 'Dot grid shown' : 'Dot grid hidden');
	};
	// avoid overlaps on / off: links routed around the nodes and each other (display only)
	const toggleAvoid = () => {
		avoidOverlaps.update((on) => !on);
		handleMouseOver($avoidOverlaps ? 'Links avoid overlaps: routed around nodes and each other' : 'Links in their own shapes');
	};
	// highlight on / off: a selected node's links and linked nodes stand out
	const toggleHighlight = () => {
		highlightLinked.update((on) => !on);
		handleMouseOver($highlightLinked ? 'Highlight what a selected node is linked to: on' : 'Highlight what a selected node is linked to: off');
	};
	// snap to grid on / off (a display setting like the dot grid; Alt+drag moves freely either way)
	const toggleSnap = () => {
		snapToGrid.update((on) => !on);
		handleMouseOver($snapToGrid ? 'Snapping on' : 'Snapping off');
	};
	// port look: filled -> hollow -> hidden -> filled (display only, like the Esc menu's Ports choice)
	$: nextPortLook = PORT_LOOKS[(PORT_LOOKS.indexOf($portLook) + 1) % PORT_LOOKS.length];
	const cyclePortLook = () => {
		portLook.set(nextPortLook);
		handleMouseOver(`Ports ${$portLook}${$portLook === 'hidden' ? ' (shown on hover)' : ''}`);
	};
	// canvas / text view: the graph drawn as box-drawing characters (GraphTextView)
	const toggleView = () => {
		viewMode.update((mode) => (mode === 'canvas' ? 'text' : 'canvas'));
		handleMouseOver($viewMode === 'text' ? 'Text view (experimental)' : 'Canvas view');
	};
	// undo / redo, saying when there is nothing to do
	const undoStep = () => handleMouseOver(undo() ? 'Undone [Ctrl+Z]' : 'Nothing to undo');
	const redoStep = () => handleMouseOver(redo() ? 'Redone [Ctrl+Y]' : 'Nothing to redo');
	// Properties panel on / off (also N and the panel's own chevron; remembered in this browser)
	const toggleProperties = () => {
		showPropertiesPanel.update((shown) => !shown);
		handleMouseOver($showPropertiesPanel ? 'Properties panel shown [N]' : 'Properties panel hidden [N]');
	};
	import type { Direction } from '$lib/graph/types';
	import IconPlus from '$lib/icons/icon-plus.svelte';
	import IconMinus from '$lib/icons/icon-minus.svelte';
	import IconAddNode from '$lib/icons/icon-add-node.svelte';
	import IconFit from '$lib/icons/icon-fit.svelte';
	import IconTranspose from '$lib/icons/icon-transpose.svelte';
	import IconDotGrid from '$lib/icons/icon-dot-grid.svelte';
	import IconSnap from '$lib/icons/icon-snap.svelte';
	import IconRoute from '$lib/icons/icon-route.svelte';
	import IconHighlight from '$lib/icons/icon-highlight.svelte';
	import IconNodePorts from '$lib/icons/icon-node-ports.svelte';
	import IconTerminal from '$lib/icons/icon-terminal.svelte';
	import IconUndo from '$lib/icons/icon-undo.svelte';
	import IconRedo from '$lib/icons/icon-redo.svelte';
	import { undo, redo } from '$lib/graph/history';
	import { arrangeTools, COMMON_ICONS } from '$lib/toolbar';
	import IconSidebarRight from '$lib/icons/icon-sidebar-right.svelte';

	// transpose: switch between left-to-right and top-to-bottom; the layout turns around node centres
	$: direction = $graph.metadata.direction;
	let nextDirection: Direction;
	$: nextDirection = direction === 'top-to-bottom' ? 'left-to-right' : 'top-to-bottom';
	const transpose = () => {
		const target = nextDirection;
		const sizes = measureNodeSizes();
		graph.update((g) => setDirection(g, target, sizes));
		handleMouseOver(`Direction: ${target}`);
	};

	const dispatch = createEventDispatcher();
	// Access store variables
	$: _screenSizeIndex = $screenSizeIndex;
	$: _assistanceMsg = $assistanceMsg;
	$: _colorMode = $colorMode;

	// Lifecycle hooks
	onMount(() => {
		if (!browser) return;
		window.addEventListener('keydown', handleKeydown);
	});

	onDestroy(() => {
		if (!browser) return;
		window.removeEventListener('keydown', handleKeydown);
	});

	// Event handlers
	const handleKeydown = (event: KeyboardEvent) => {};

	// Mouseover event handlers
	const handleMouseOver = (message: string) => {
		if (Date.now() < resultUntil) return; // a result is on screen: hovering doesn't replace it
		assistanceMsg.update(() => message);
	};

	const handleMouseLeave = () => {
		if (Date.now() < resultUntil) return; // keep a result readable after the mouse moves on
		assistanceMsg.update(() => '');
	};

	// a result (export done or failed) stays RESULT_MS on screen, whatever the mouse does
	const RESULT_MS = 4000;
	let resultUntil = 0;
	let resultTimer: ReturnType<typeof setTimeout> | undefined;
	function announce(message: string): void {
		resultUntil = Date.now() + RESULT_MS;
		assistanceMsg.set(message);
		clearTimeout(resultTimer);
		resultTimer = setTimeout(() => {
			resultUntil = 0;
			assistanceMsg.set('');
		}, RESULT_MS);
	}

	// Zoom functions
	const zoomIn = () => zoomAt(ZOOM_STEP);

	const zoomOut = () => zoomAt(1 / ZOOM_STEP);

	const exportGraph = () => {
		dispatch('requestExport');
	};

	// opening graphs (folder or upload) lives in the Esc menu's Config tab, see GraphEditorMenu.svelte
	const openGraphMenu = () => {
		menuTab.set('config');
		menuOpen.set(true);
	};

	// Export as image: the button opens a flyout with the formats (as data); a choice downloads
	// the whole graph as that image and closes the flyout; a click elsewhere closes it too
	const IMAGE_FORMATS: { format: ImageFormat; label: string; hint: string }[] = [
		{ format: 'png', label: 'PNG', hint: 'Picture, 2x size, transparent background' },
		{ format: 'jpg', label: 'JPG', hint: 'Picture, 2x size, with the theme background' },
		{ format: 'svg', label: 'SVG', hint: 'Vector (shapes and text), transparent background' }
	];
	let imageMenuOpen = false;
	const toggleImageMenu = () => (imageMenuOpen = !imageMenuOpen);

	async function exportImage(format: ImageFormat): Promise<void> {
		imageMenuOpen = false;
		try {
			const result = await exportGraphImage(format);
			if (!result) return announce('Nothing to export: the graph is empty');
			const smaller = format !== 'svg' && result.scale < PNG_SCALE;
			announce(`Exported ${result.name}${smaller ? ` at ${result.scale.toFixed(2)}× (the graph is too big for ${PNG_SCALE}×; SVG keeps every detail)` : ''}`);
		} catch (error) {
			announce(`Could not export the image: ${(error as Error).message}`);
		}
	}

	function closeImageMenu(event: MouseEvent): void {
		if (imageMenuOpen && !(event.target as Element).closest('.image-export')) imageMenuOpen = false;
	}

	// Emit events (fitToScreen and addNode)

	// fitting needs the rendered node sizes, so the page does it
	const fitToScreen = () => dispatch('requestFit');

	// the camera's x/y is the world point at the screen center
	const addNode = () => createNodeAt({ x: $camera.x, y: $camera.y });

	// Toolbar entries, top to bottom: data only (icon, hover hint, action); the template
	// renders them all the same way. Stateful icons get their state through iconProps.
	type ToolbarButton = {
		id: string;
		hint: string;
		action: () => void;
		icon?: typeof IconPlus;
		iconProps?: Record<string, unknown>;
		text?: string; // shown instead of an icon
		flyout?: boolean; // opens the image formats next to it
	};
	let buttons: ToolbarButton[];
	$: buttons = arrangeTools([
		{ id: 'zoom-in', icon: IconPlus, hint: 'Zoom In [+]', action: zoomIn },
		{ id: 'zoom-out', icon: IconMinus, hint: 'Zoom Out [-]', action: zoomOut },
		{ id: 'add-node', icon: IconAddNode, hint: 'Add Node [Shift+A] at mouse', action: addNode },
		{ id: 'fit', icon: IconFit, hint: 'Fit Graph [Home]', action: fitToScreen },
		{ id: 'undo', icon: IconUndo, hint: 'Undo [Ctrl+Z]', action: undoStep },
		{ id: 'redo', icon: IconRedo, hint: 'Redo [Ctrl+Y]', action: redoStep },
		{ id: 'transpose', icon: IconTranspose, iconProps: { direction }, hint: `Transpose to ${nextDirection}`, action: transpose },
		{
			id: 'dot-grid',
			icon: IconDotGrid,
			iconProps: { on: $showDotGrid },
			hint: $showDotGrid ? 'Hide Dot Grid' : 'Show Dot Grid',
			action: toggleDotGrid
		},
		{
			id: 'snap',
			icon: IconSnap,
			iconProps: { on: $snapToGrid },
			hint: $snapToGrid ? 'Turn Snapping Off' : 'Turn Snapping On',
			action: toggleSnap
		},
		{
			id: 'avoid',
			icon: IconRoute,
			iconProps: { on: $avoidOverlaps },
			hint: $avoidOverlaps ? 'Links: their own shapes again' : 'Links: avoid overlaps (route around nodes and each other)',
			action: toggleAvoid
		},
		{
			id: 'highlight',
			icon: IconHighlight,
			iconProps: { on: $highlightLinked },
			hint: $highlightLinked ? 'Turn off highlighting what a selected node is linked to' : 'Highlight what a selected node is linked to',
			action: toggleHighlight
		},
		{
			id: 'ports',
			icon: IconNodePorts,
			iconProps: { look: $portLook },
			hint: `Ports ${$portLook}: switch to ${nextPortLook}`,
			action: cyclePortLook
		},
		{
			id: 'view',
			icon: IconTerminal,
			iconProps: { on: $viewMode === 'text' },
			hint: $viewMode === 'text' ? 'View as Canvas' : 'View as Text (experimental)',
			action: toggleView
		},
		{
			id: 'properties',
			icon: IconSidebarRight,
			iconProps: { on: $showPropertiesPanel },
			hint: $showPropertiesPanel ? 'Hide Properties [N]' : 'Show Properties [N]',
			action: toggleProperties
		},
		{ id: 'open', icon: COMMON_ICONS.open, hint: 'Open Graph [Esc]', action: openGraphMenu },
		{ id: 'image', icon: COMMON_ICONS.image, hint: 'Export as Image (PNG / JPG / SVG)', action: toggleImageMenu, flyout: true },
		{ id: 'download', icon: COMMON_ICONS.download, hint: 'Download Graph [Ctrl+Shift+S]', action: exportGraph },
		{ id: 'settings', icon: COMMON_ICONS.settings, hint: 'Settings: folder, saving, graph direction, links and ports [Esc]', action: openGraphMenu }
	]);
</script>

<!-- Template: one button per toolbar entry -->
<div class="access-wrapper">
	{#each buttons as button (button.id)}
		<div
			class="access-function"
			class:image-export={button.flyout}
			role="button"
			tabindex="0"
			aria-label={button.hint}
			on:click={button.action}
			on:keydown={(event) => event.key === 'Enter' && button.action()}
			on:mouseenter={() => handleMouseOver(button.hint)}
			on:mouseleave={handleMouseLeave}
		>
			{#if button.icon}
				<svelte:component this={button.icon} {...button.iconProps} />
			{:else}
				<div>{button.text}</div>
			{/if}
			{#if button.flyout && imageMenuOpen}
				<!-- the formats, to the right of the button; clicks here don't reach the button -->
				<div class="image-flyout" role="menu" tabindex="-1" on:click|stopPropagation on:keydown|stopPropagation>
					{#each IMAGE_FORMATS as option (option.format)}
						<button
							role="menuitem"
							title={option.hint}
							on:click={() => exportImage(option.format)}
							on:mouseenter={() => handleMouseOver(`Export as ${option.label}: ${option.hint}`)}
						>
							{option.label}
						</button>
					{/each}
				</div>
			{/if}
		</div>
	{/each}
</div>

<svelte:window on:click={closeImageMenu} />

<!-- Styles -->
<style>
	/* the toolbar's column and buttons (.access-wrapper, .access-function) are styled in
	   static/styles/imge.css, shared with other pages' toolbars (matrix calculator) */

	/* the image formats, beside the toolbar's image button */
	.image-export {
		position: relative;
	}

	.image-flyout {
		position: absolute;
		left: calc(100% + 6px);
		top: 50%;
		transform: translateY(-50%);
		display: flex;
		gap: 3px;
		padding: 3px;
		background: var(--bg);
		border: 1px solid color-mix(in srgb, var(--col) 20%, transparent);
		border-radius: 4px;
		box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
	}

	/* buttons are reset globally (settings_overlay.css), so the look is set here */
	.image-flyout button {
		font: inherit;
		font-size: 0.75em;
		color: var(--col);
		background: none;
		border: 1px solid color-mix(in srgb, var(--col) 25%, transparent);
		border-radius: 3px;
		padding: 0.15em 0.5em;
		cursor: pointer;
	}

	.image-flyout button:hover {
		border-color: var(--col-selected);
		color: var(--col-selected);
	}

	@media (max-width: 480px) {
	}

	@media (min-width: 481px) and (max-width: 1024px) {
	}

	@media (min-width: 1025px) {
	}
</style>
