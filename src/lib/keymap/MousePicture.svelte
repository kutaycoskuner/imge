<script lang="ts">
	// -----------------------------------------------------------------------------------------
	//   author          : Kutay Coskuner
	//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
	//   last update     : 2026-12-07
	//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
	//                     Check outputs before relying on them.
	// -----------------------------------------------------------------------------------------
	// The mouse of the keyboard layout page, one picture from above (after the user's line
	// drawing in .input/: narrow waist, a centre strip with the wheel and a button behind it,
	// the button seams running out from the strip), with side buttons on both sides, two each.
	// Scaled to its box (the keyboard's height). Buttons: left and right (1, 2: their number,
	// layers and what they do written on them, centred), the wheel (3 its click; ▲ up and ▼
	// down at its ends, see-through until bound), the button behind the wheel (8), the side
	// buttons (4 back, 5 forward on the left; 6, 7 on the right), each with its number centred
	// in it (what a small one does shows on hover and in the binding list below the
	// keyboard). Bound parts take their category's colour (neutral without one), the
	// selected one is outlined; a click on a part picks it (`onPick`, with the modifiers
	// held). Outlines are SVG; clicks and text are HTML on top (text that wraps).
	// Used by: ./KeyboardView.svelte (right of the keyboard).
	import type { Binding } from './keymap';

	export let bound: Map<string, Binding>; // the shown layer's bindings by code
	export let colors: Map<string, string>; // category id -> colour
	export let selected: string | null = null;
	export let layers: (code: string) => string; // other layers using it, short ("S C")
	export let onPick: (code: string, event: MouseEvent) => void;

	// the drawing's units (SVG viewBox); MOUSE_AREA.aspect in keyboards.ts is W / H
	const W = 60;
	const H = 100;
	const BODY = 'M30 0.8 C14 0.8 4.6 6 4.2 16 L4.8 48 C5 52.5 1.2 58.5 1.2 70 C1.2 88 12 99.2 30 99.2 C48 99.2 58.8 88 58.8 70 C58.8 58.5 55 52.5 55.2 48 L55.8 16 C55.4 6 46 0.8 30 0.8 Z';
	const STRIP = 'M24 6.5 L36 6.5 L34.4 45 L30 47.8 L25.6 45 Z';
	const DETAILS = [
		'M30 0.8 L30 6.5' // the seam between the buttons, above the strip
	];

	// the parts: code, mark, outline (path or rounded box), where a click picks it (hit box),
	// the big ones' text box; `ghost` parts (wheel up / down,
	// the wheel's ends) have no outline of their own, only their arrow, until bound or selected
	type Box = { x: number; y: number; w: number; h: number };
	type Part = { code: string; mark: string; d?: string; rect?: Box & { r: number }; hit: Box; text?: Box; ghost?: boolean };
	const PARTS: Part[] = [
		{ code: 'Mouse1', mark: '1', d: 'M30 0.8 C14 0.8 4.6 6 4.2 16 L4.7 53.2 L25.6 45 L24 6.5 L30 6.5 Z', hit: { x: 4.5, y: 2, w: 19.5, h: 44 }, text: { x: 6.5, y: 6, w: 17, h: 25 } },
		{ code: 'Mouse2', mark: '2', d: 'M30 0.8 C46 0.8 55.4 6 55.8 16 L55.3 53.2 L34.4 45 L36 6.5 L30 6.5 Z', hit: { x: 36, y: 2, w: 19.5, h: 44 }, text: { x: 36.5, y: 6, w: 17, h: 25 } },
		{ code: 'WheelUp', mark: '▲', rect: { x: 26.4, y: 7.2, w: 7.2, h: 4.4, r: 1.2 }, hit: { x: 25.5, y: 6.5, w: 9, h: 5.2 }, ghost: true },
		{ code: 'Mouse3', mark: '3', rect: { x: 27, y: 12, w: 6, h: 12, r: 3 }, hit: { x: 25.5, y: 11.7, w: 9, h: 12.6 } },
		{ code: 'WheelDown', mark: '▼', rect: { x: 26.4, y: 24.4, w: 7.2, h: 4.4, r: 1.2 }, hit: { x: 25.5, y: 24.3, w: 9, h: 5.2 }, ghost: true },
		{ code: 'Mouse8', mark: '8', rect: { x: 27.6, y: 31.5, w: 4.8, h: 10.5, r: 2.4 }, hit: { x: 26, y: 30, w: 8, h: 13.5 } },
		{ code: 'Mouse5', mark: '5', rect: { x: 2.6, y: 32.5, w: 4.2, h: 14.5, r: 1.6 }, hit: { x: 0, y: 32, w: 8, h: 15.5 } },
		{ code: 'Mouse4', mark: '4', rect: { x: 2.6, y: 48, w: 4.2, h: 14.5, r: 1.6 }, hit: { x: 0, y: 47.5, w: 8, h: 15.5 } },
		{ code: 'Mouse6', mark: '6', rect: { x: 53.2, y: 32.5, w: 4.2, h: 14.5, r: 1.6 }, hit: { x: 52, y: 32, w: 8, h: 15.5 } },
		{ code: 'Mouse7', mark: '7', rect: { x: 53.2, y: 48, w: 4.2, h: 14.5, r: 1.6 }, hit: { x: 52, y: 47.5, w: 8, h: 15.5 } }
	];
	// the small parts' numbers (arrows for the wheel), centred in their outline
	const SMALL = PARTS.filter((p) => p.rect);
	const STRIP_PARTS = ['WheelUp', 'Mouse3', 'WheelDown', 'Mouse8'];

	const pos = (b: Box) => `left: ${(b.x / W) * 100}%; top: ${(b.y / H) * 100}%; width: ${(b.w / W) * 100}%; height: ${(b.h / H) * 100}%;`;
	const colorOf = (code: string): string | null => {
		const b = bound.get(code);
		return b?.category ? (colors.get(b.category) ?? null) : null;
	};
	const titleOf = (part: Part) => {
		const b = bound.get(part.code);
		return `${part.code}${b ? `: ${b.action}` : ''}`;
	};
</script>

<div class="mouse">
	<svg viewBox="0 0 {W} {H}" aria-hidden="true">
		<path class="body" d={BODY} />
		{#each PARTS as part (part.code)}
			{@const color = colorOf(part.code)}
			<g class="part" class:bound={bound.has(part.code)} class:colored={!!color} class:selected={part.code === selected} style={color ? `--part-col: ${color}` : undefined}>
				{#if part.d}
					<path d={part.d} />
				{:else if part.rect}
					<rect x={part.rect.x} y={part.rect.y} width={part.rect.w} height={part.rect.h} rx={part.rect.r} />
				{/if}
			</g>
		{/each}
		<path class="strip" d={STRIP} />
		{#each PARTS.filter((p) => STRIP_PARTS.includes(p.code)) as part (part.code)}
			{@const color = colorOf(part.code)}
			<g class="part" class:ghost={part.ghost} class:bound={bound.has(part.code)} class:colored={!!color} class:selected={part.code === selected} style={color ? `--part-col: ${color}` : undefined}>
				<rect x={part.rect?.x} y={part.rect?.y} width={part.rect?.w} height={part.rect?.h} rx={part.rect?.r} />
			</g>
		{/each}
		{#each DETAILS as d}<path class="detail" {d} />{/each}
		{#each SMALL as part (part.code)}
			{@const r = part.rect ?? { x: 0, y: 0, w: 0, h: 0 }}
			<text x={r.x + r.w / 2} y={r.y + r.h / 2} class:arrow={part.ghost} text-anchor="middle" dominant-baseline="central">{part.mark}</text>
		{/each}
	</svg>

	<!-- where clicks pick a part; the big buttons carry their text -->
	{#each PARTS as part (part.code)}
		{@const b = bound.get(part.code)}
		{@const more = layers(part.code)}
		<button class="hit" class:big={!!part.text} data-code={part.code} title={titleOf(part)} style={pos(part.text ?? part.hit)} on:click={(e) => onPick(part.code, e)}>
			{#if part.text}
				<span class="mark">{part.mark}</span>
				{#if more}<span class="layers">{more}</span>{/if}
				{#if b}<span class="action">{b.action}</span>{/if}
			{/if}
		</button>
		{#if part.text}<button class="hit" tabindex="-1" aria-hidden="true" title={titleOf(part)} style={pos(part.hit)} on:click={(e) => onPick(part.code, e)}></button>{/if}
	{/each}
</div>

<style>
	.mouse {
		position: relative;
		width: 100%;
		height: 100%;
	}

	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
		pointer-events: none;
	}

	.body {
		fill: color-mix(in srgb, var(--col) 4%, var(--bg));
		stroke: color-mix(in srgb, var(--col) 45%, transparent);
		stroke-width: 0.5;
	}

	.strip {
		fill: color-mix(in srgb, var(--col) 3%, var(--bg));
		stroke: color-mix(in srgb, var(--col) 35%, transparent);
		stroke-width: 0.35;
	}

	.detail {
		fill: none;
		stroke: color-mix(in srgb, var(--col) 30%, transparent);
		stroke-width: 0.3;
	}

	.part path,
	.part rect {
		fill: color-mix(in srgb, var(--col) 5%, var(--bg));
		stroke: color-mix(in srgb, var(--col) 35%, transparent);
		stroke-width: 0.35;
	}

	.part.bound path,
	.part.bound rect {
		fill: color-mix(in srgb, var(--col) 12%, var(--bg));
		stroke: color-mix(in srgb, var(--col) 60%, transparent);
	}

	.part.colored path,
	.part.colored rect {
		fill: color-mix(in srgb, var(--part-col) 26%, var(--bg));
		stroke: var(--part-col);
	}

	.part.selected path,
	.part.selected rect {
		stroke: var(--col-selected);
		stroke-width: 0.9;
	}

	/* wheel up / down: see-through, only the arrow, until bound or selected */
	.part.ghost rect {
		fill: transparent;
		stroke: none;
	}

	.part.ghost.bound rect {
		fill: color-mix(in srgb, var(--col) 10%, transparent);
	}

	.part.ghost.colored rect {
		fill: color-mix(in srgb, var(--part-col) 30%, transparent);
	}

	.part.ghost.selected rect {
		stroke: var(--col-selected);
		stroke-width: 0.5;
	}

	text {
		fill: var(--col);
		opacity: 0.75;
		font-size: 3.2px;
		font-weight: 600;
	}

	text.arrow {
		font-size: 3.6px;
		opacity: 0.6;
	}

	/* clicks and text on top of the outlines (buttons are reset globally in
	   settings_overlay.css, so the look is set here) */
	.hit {
		position: absolute;
		box-sizing: border-box;
		margin: 0;
		font: inherit;
		color: var(--col);
		background: none;
		border: none;
		padding: 0;
		cursor: pointer;
		text-align: left;
		overflow: hidden;
	}

	.hit.big {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		z-index: 1;
	}

	.mark {
		font-size: calc(var(--u) * 0.24);
		font-weight: 600;
		line-height: 1.1;
	}

	.hit:hover .mark {
		color: var(--col-selected);
	}

	.layers {
		position: absolute;
		top: 0;
		right: 0;
		font-size: calc(var(--u) * 0.15);
		opacity: 0.65;
	}

	.action {
		font-size: calc(var(--u) * 0.15);
		line-height: 1.15;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 5;
		line-clamp: 5;
		overflow: hidden;
		word-break: break-word;
	}
</style>
