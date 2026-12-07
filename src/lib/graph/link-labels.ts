// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-02
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// link-labels.ts -- where a link's end labels go (`sourceLabel` / `targetLabel`: UML
// multiplicities like 0..1 and 0..*, role names), pure: from the link's drawn path (points in
// the links layer's CSS space, y down) and how far the mark at that end reaches back from
// the port. Used by GraphLinks.svelte (canvas, and so the PNG / JPG / SVG exports).
// Rules (from UML practice):
//   - the label starts just past the end's mark (or the port, without a mark) along the path,
//     so it never covers a diamond, triangle or arrowhead
//   - it follows the path's direction at that point (line, spline or manhattan alike): on a
//     horizontal-ish stretch above the line, reading away from the node; on a vertical-ish one
//     to the right of the line
// Details: docs/graph-uml.md#multiplicities-and-roles
// -----------------------------------------------------------------------------------------

export interface Pt {
	x: number;
	y: number;
}

/** Where to draw one end label: its anchor point and how the text hangs from it (SVG terms). */
export interface EndLabelPlace {
	x: number;
	y: number;
	anchor: 'start' | 'end'; // text-anchor
	baseline: 'auto' | 'middle'; // dominant-baseline: above the line / centred beside it
}

/** Gap between the mark (or port) and the label, along the line, px. */
export const END_LABEL_GAP = 7;
/** Distance of the label from the line, px. */
export const END_LABEL_OFFSET = 7;

/**
 * The point `distance` along a path from one of its ends, and the direction the path runs
 * there, going inwards (away from that end).
 *
 * Args:
 *     pts: the path's points, from the source end to the target end.
 *     end: which end to measure from.
 *     distance: px along the path.
 *
 * Returns:
 *     The point and a unit direction; at the far end when the path is shorter.
 */
export function alongFrom(pts: Pt[], end: 'source' | 'target', distance: number): { p: Pt; dir: Pt } {
	const path = end === 'source' ? pts : [...pts].reverse();
	let rest = distance;
	let lastDir: Pt = { x: 1, y: 0 };
	for (let i = 1; i < path.length; i++) {
		const a = path[i - 1];
		const b = path[i];
		const len = Math.hypot(b.x - a.x, b.y - a.y);
		if (len === 0) continue;
		lastDir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
		if (rest <= len) return { p: { x: a.x + lastDir.x * rest, y: a.y + lastDir.y * rest }, dir: lastDir };
		rest -= len;
	}
	return { p: path[path.length - 1] ?? { x: 0, y: 0 }, dir: lastDir };
}

/**
 * Where an end label goes.
 *
 * Args:
 *     pts: the link's drawn path (layer space, y down), source end first.
 *     end: the label's end.
 *     markReach: how far the mark at that end reaches back from the port along the line, px
 *         (0 when that end has no mark).
 */
export function endLabelPlace(pts: Pt[], end: 'source' | 'target', markReach: number): EndLabelPlace {
	const start = Math.max(markReach, 4) + END_LABEL_GAP;
	const { p, dir } = alongFrom(pts, end, start);
	if (Math.abs(dir.x) >= Math.abs(dir.y)) {
		// a horizontal-ish stretch: above the line, reading away from the node
		return { x: p.x, y: p.y - END_LABEL_OFFSET, anchor: dir.x >= 0 ? 'start' : 'end', baseline: 'auto' };
	}
	// a vertical-ish stretch: to the right of the line, its middle a little further in, so the
	// text (about 12 px high) stays clear of the mark
	return { x: p.x + END_LABEL_OFFSET + 2, y: p.y + dir.y * 6, anchor: 'start', baseline: 'middle' };
}

/** A label as stored: trimmed; '' (nothing drawn) when missing or not text. */
export const endLabelText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
