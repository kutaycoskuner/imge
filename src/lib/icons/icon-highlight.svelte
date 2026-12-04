<script lang="ts">
	// a filled node linked to two others, a faded fourth apart: what a selected node is linked to
	// stands out; on = strong, off = all faded
	export let on = true;
</script>

<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" {...$$restProps}>
	<g opacity={on ? 1 : 0.4}>
		<path d="M9.5 11 L16.5 6 M9.5 13 L16.5 18" />
		<circle cx="7" cy="12" r="2.6" fill="currentColor" />
		<circle cx="18.5" cy="5" r="2" />
		<circle cx="18.5" cy="19" r="2" />
	</g>
	<circle cx="3" cy="4" r="1.3" opacity="0.3" />
</svg>
