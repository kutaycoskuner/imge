// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-05
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// toolbar.ts -- the one order of the buttons every page's toolbar has in common (the column at
// the bottom left, .access-wrapper in imge.css), so they stay in the same place from page to
// page: the toolbar is pinned to the bottom, and the common buttons are its last ones,
// settings at the very bottom, download above it, then image, save, open and new; a page's
// own buttons (zoom, view, modes …) come above them in the page's order. A page leaves out
// what it doesn't have. The icons of the common buttons are set here too, so "open" looks
// the same everywhere.
// Used by: UI_GraphEditor.svelte, routes/csv_editor, routes/function_plotting,
// routes/keyboard_layout (the matrix calculator has none of them). Tests: toolbar.spec.ts
// -----------------------------------------------------------------------------------------

import IconPlus from '$lib/icons/icon-plus.svelte';
import IconChevronUp from '$lib/icons/icon-chevron-up.svelte';
import IconFloppy from '$lib/icons/icon-floppy.svelte';
import IconImage from '$lib/icons/icon-image.svelte';
import IconChevronDown from '$lib/icons/icon-chevron-down.svelte';
import IconGear from '$lib/icons/icon-gear.svelte';

/** The buttons pages have in common, top to bottom (settings last: the bottom of the toolbar). */
export const COMMON_ORDER = ['new', 'open', 'save', 'image', 'download', 'settings'] as const;
export type CommonTool = (typeof COMMON_ORDER)[number];

/** Each common button's icon: new +, open ↑, save (a floppy), image, download ↓, settings (a gear). */
export const COMMON_ICONS = {
	new: IconPlus,
	open: IconChevronUp,
	save: IconFloppy,
	image: IconImage,
	download: IconChevronDown,
	settings: IconGear
} satisfies Record<CommonTool, unknown>;

const rank = (id: string) => (COMMON_ORDER as readonly string[]).indexOf(id);

/**
 * A page's toolbar in the shared order: its own buttons first, as given, then the common
 * ones (by id: new, open, save, image, download, settings) in COMMON_ORDER.
 */
export function arrangeTools<T extends { id: string }>(tools: T[]): T[] {
	const own = tools.filter((t) => rank(t.id) < 0);
	const common = tools.filter((t) => rank(t.id) >= 0).sort((a, b) => rank(a.id) - rank(b.id));
	return [...own, ...common];
}
