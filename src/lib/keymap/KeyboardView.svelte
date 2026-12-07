<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-12-07
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The keyboard of the layout page: every key of the physical keyboard (keyboards.ts) at its
	// place, as wide as the page allows (KEY_MAX px per key unit at most). A key bound in the
	// shown layer is coloured by its binding's category and shows what it does; small letters in
	// its corner say which other modifier layers use it (C = Ctrl, S = Shift, A = Alt, CS = Ctrl+Shift
	// ...). The modifier keys of the shown layer look pressed. A click selects a key
	// (`onSelect`); the selected key is outlined. Right of it, in one block, the mouse (`mouse`): one picture
	// (MousePicture: 8 buttons and the wheel up / down, each showing what it does), bound like
	// keys; clicking a button on it, pressing a button or turning the wheel over it selects that
	// one (`onPress`, with the modifiers held).
	import { keyboardKeys, keyboardSize, keyLabel, mouseArea, mouseButtonCode, wheelCode } from './keyboards';
	import MousePicture from './MousePicture.svelte';
	import { layerBindings, keyLayers, layerTitle, type Keymap } from './keymap';

	export let map: Keymap;
	export let layer: string; // the layer shown
	export let selected: string | null = null;
	export let numpad = true;
	export let mouse = true; // the mouse right of the keyboard
	export let labels: Map<string, string> | null = null; // the user's own layout, when known
	export let onSelect: (code: string) => void;
	/** A mouse button pressed or the wheel turned over the mouse: its code and the event (for
	 *  the modifiers held, which choose the layer). */
	export let onPress: (code: string, event: MouseEvent) => void = (code) => onSelect(code);

	const KEY_MAX = 64; // px per key unit at most
	const GAP = 0.08; // key units between keys

	$: keys = keyboardKeys(map.metadata.physical, numpad);
	$: area = mouse ? mouseArea(map.metadata.physical, numpad) : null;
	// the drawing's size: the keys, and the mouse right of them
	$: size = (({ w, h }) => ({ w: Math.max(w, area ? area.x + area.w : 0), h: Math.max(h, area ? area.y + area.h : 0) }))(keyboardSize(keys));
	let width = 0;
	$: unit = Math.min(KEY_MAX, width / size.w || 0);
	$: bound = layerBindings(map, layer);
	$: colors = new Map(map.data.categories.map((c) => [c.id, c.color]));
	$: locale = typeof navigator === 'undefined' ? undefined : navigator.language;

	// the modifier keys of the shown layer look pressed
	const MODIFIER_KEYS: Record<string, string[]> = {
		shift: ['ShiftLeft', 'ShiftRight'],
		ctrl: ['ControlLeft', 'ControlRight'],
		alt: ['AltLeft', 'AltRight']
	};
	$: pressed = new Set(layer.split('+').flatMap((m) => MODIFIER_KEYS[m] ?? []));

	// other modifier layers that use a key, short: "C", "S", "A", "CS" ... (the key on its own
	// isn't marked: it is the first layer, and almost every key would carry a mark)
	const short = (id: string) => id.split('+').map((m) => m[0].toUpperCase()).join('');
	const others = (code: string) => keyLayers(map, code).filter((id) => id && id !== layer);

	const marks = (code: string) => {
		const more = others(code);
		return more.length ? `${more.slice(0, 3).map(short).join(' ')}${more.length > 3 ? '…' : ''}` : '';
	};

	// over the mouse: a click on a button of the picture selects it (in the layer of the
	// modifiers held); the other buttons select themselves (middle, right, back, forward: their
	// browser actions, the context menu, going back a page, are held off); the wheel selects
	// up or down
	function mouseDown(event: MouseEvent): void {
		if (event.button === 0) return; // the click selects the button clicked on the picture
		event.preventDefault();
		const pressed = mouseButtonCode(event.button);
		if (pressed) onPress(pressed, event);
	}
	function wheel(event: WheelEvent): void {
		event.preventDefault(); // not scrolling or zooming the page (Ctrl + wheel)
		const delta = event.deltaY || event.deltaX; // Shift + wheel scrolls sideways in some browsers
		if (delta) onPress(wheelCode(delta), event);
	}
	const hold = (event: Event) => event.preventDefault();
</script>

<div class="keyboard" bind:clientWidth={width} style="height: {size.h * unit}px; max-width: {size.w * KEY_MAX}px; --u: {unit}px;">
	{#if area}
		<div
			class="mouse-area"
			role="presentation"
			title="The mouse: click a button, or press it here (middle, right, back, forward; the wheel up / down), with Shift / Ctrl / Alt for those layers"
			style="left: {area.x * unit}px; top: {area.y * unit}px; width: {area.w * unit}px; height: {area.h * unit}px;"
			on:mousedown={mouseDown}
			on:mouseup={hold}
			on:auxclick={hold}
			on:contextmenu={hold}
			on:wheel|nonpassive={wheel}
		>
			<MousePicture {bound} {colors} {selected} layers={marks} onPick={onPress} />
		</div>
	{/if}
	{#each keys as key (key.code)}
		{@const binding = bound.get(key.code)}
		{@const color = binding?.category ? colors.get(binding.category) : null}
		{@const more = others(key.code)}
		<button
			class="key"
			class:bound={!!binding}
			class:colored={!!color}
			class:selected={key.code === selected}
			class:pressed={pressed.has(key.code)}
			style="left: {key.x * unit}px; top: {key.y * unit}px; width: {(key.w - GAP) * unit}px; height: {(key.h - GAP) * unit}px;{color ? ` --key-col: ${color};` : ''}"
			title="{keyLabel(key.code, labels, locale)} ({key.code}){binding ? `: ${binding.action}` : ''}{more.length ? ` · also ${more.map(layerTitle).join(', ')}` : ''}"
			data-code={key.code}
			on:click={() => onSelect(key.code)}
		>
			<span class="key-label">{keyLabel(key.code, labels, locale)}</span>
			{#if more.length}<span class="key-layers">{marks(key.code)}</span>{/if}
			{#if binding}<span class="key-action">{binding.action}</span>{/if}
		</button>
	{/each}
</div>

<style>
	.keyboard {
		position: relative;
		width: 100%;
		user-select: none;
	}

	/* right of the keyboard: the mouse's picture (its buttons are in it) */
	.mouse-area {
		position: absolute;
	}


	/* buttons are reset globally (settings_overlay.css), so the key look is set here */
	.key {
		position: absolute;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		align-items: flex-start;
		padding: calc(var(--u) * 0.06) calc(var(--u) * 0.09);
		box-sizing: border-box;
		overflow: hidden;
		text-align: left;
		font: inherit;
		color: var(--col);
		background: color-mix(in srgb, var(--col) 5%, var(--bg));
		border: 1px solid color-mix(in srgb, var(--col) 22%, transparent);
		border-bottom-width: calc(var(--u) * 0.06 + 1px);
		border-radius: calc(var(--u) * 0.12);
		cursor: pointer;
	}

	.key:hover {
		border-color: color-mix(in srgb, var(--col) 50%, transparent);
	}

	/* bound in the shown layer: without a category a neutral accent, with one its colour */
	.key.bound {
		border-color: color-mix(in srgb, var(--col) 55%, transparent);
		background: color-mix(in srgb, var(--col) 12%, var(--bg));
	}

	.key.colored {
		border-color: var(--key-col);
		background: color-mix(in srgb, var(--key-col) 24%, var(--bg));
	}

	.key.pressed {
		border-bottom-width: 1px;
		transform: translateY(calc(var(--u) * 0.04));
		background: color-mix(in srgb, var(--col-selected) 22%, var(--bg));
		border-color: var(--col-selected);
	}

	.key.selected {
		outline: 2px solid var(--col-selected);
		outline-offset: 1px;
		z-index: 1;
	}

	.key-label {
		font-size: calc(var(--u) * 0.24);
		font-weight: 600;
		line-height: 1.1;
		white-space: nowrap;
	}

	.key-layers {
		position: absolute;
		top: calc(var(--u) * 0.05);
		right: calc(var(--u) * 0.08);
		font-size: calc(var(--u) * 0.15);
		opacity: 0.65;
		letter-spacing: 0.02em;
	}

	.key-action {
		width: 100%;
		font-size: calc(var(--u) * 0.165);
		line-height: 1.15;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		word-break: break-word;
	}
</style>
