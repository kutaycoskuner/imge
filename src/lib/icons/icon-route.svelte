<script lang="ts">
	// a box with a right-angled line going around it; on = strong, off = faded
	export let on = true;
</script>

<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" {...$$restProps}>
	<rect x="8.5" y="9" width="7" height="6" rx="1" opacity="0.55" />
	<path d="M3 12h2.5V5.5h13V12H21" opacity={on ? 1 : 0.4} />
</svg>
