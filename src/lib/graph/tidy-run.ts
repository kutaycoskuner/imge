// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-04
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// tidy-run.ts -- runs the tidy layout augmentation on the open graph in the browser: started
// from the Augment menu, it tests the graph first (augmentations.ts checks), works out the
// layout (tidy.ts) from the nodes' measured sizes, and glides every node there in a short
// animation. Then it waits for the user's answer:
//   - Keep: the new layout stays (the whole run, the user's own changes during it included,
//     is one undo step: history.ts session)
//   - Revert: every node goes back where it was (tidy isn't destructive); without other
//     changes the very graph from before, so no undo step and nothing unsaved
//   - Again: lays out again from where the nodes are now (after moving some by hand)
// Opening another graph keeps the layout (AugmentMenu stops it).
// Details: docs/graph-layout-algorithms.md, docs/graph-augmentations.md
// -----------------------------------------------------------------------------------------

import { writable, get } from 'svelte/store';
import { graph, nodeSizes } from './store';
import { beginSession, endSession, sessionBase } from './history';
import { augmentation, runChecks, allPass, type CheckResult } from './augmentations';
import { positionsOf, withPositions } from './gravity';
import { tidyLayout } from './tidy';
import type { Point } from '$lib/camera';

/** Whether a tidy layout is shown and waits for Keep or Revert. */
export const tidyOn = writable(false);

/** How long the nodes take to glide to their new places (ms). */
export const GLIDE_MS = 450;

let frame = 0;
let before: Record<string, Point> = {}; // every node's position when tidy started (Revert)

/**
 * Tests the open graph and, when every check passes, lays it out tidily.
 *
 * Returns:
 *     The check results (all of them, passed or not); the layout runs when all passed.
 */
export function startTidy(): CheckResult[] {
	const results = runChecks(augmentation('tidy')!, get(graph));
	if (!allPass(results) || get(tidyOn)) return results;
	beginSession();
	before = positionsOf(get(graph));
	tidyOn.set(true);
	glide(tidyLayout(get(graph), get(nodeSizes)));
	return results;
}

/** Lays the graph out again from where the nodes are now (after moving some by hand). */
export function tidyAgain(): void {
	if (!get(tidyOn)) return;
	glide(tidyLayout(get(graph), get(nodeSizes)));
}

/**
 * Ends tidy.
 *
 * Args:
 *     how: 'keep' leaves the new layout (one undo step); 'revert' puts every node back where it
 *         was when tidy started (nodes added meanwhile keep their place).
 */
export function stopTidy(how: 'keep' | 'revert' = 'keep'): void {
	if (!get(tidyOn)) return;
	finish();
	tidyOn.set(false);
	if (how === 'revert') {
		const reverted = withPositions(get(graph), before);
		const base = sessionBase();
		graph.set(base && JSON.stringify(base) === JSON.stringify(reverted) ? base : reverted);
	}
	before = {};
	endSession();
}

// the animation: from where the nodes are to `to`, eased; jumps there at once without frames
let target: Record<string, Point> = {};
function glide(to: Record<string, Point>): void {
	finish();
	target = to;
	const from = positionsOf(get(graph));
	if (typeof requestAnimationFrame !== 'function') return finish();
	const t0 = performance.now();
	const tick = (now: number) => {
		const t = Math.min(1, (now - t0) / GLIDE_MS);
		if (t >= 1) return finish();
		const e = 1 - Math.pow(1 - t, 3); // ease out
		const at: Record<string, Point> = {};
		for (const [id, p] of Object.entries(to)) {
			const f = from[id] ?? p;
			at[id] = { x: f.x + (p.x - f.x) * e, y: f.y + (p.y - f.y) * e };
		}
		graph.set(withPositions(get(graph), at));
		frame = requestAnimationFrame(tick);
	};
	frame = requestAnimationFrame(tick);
}

// a running animation jumps to its end
function finish(): void {
	if (frame) cancelAnimationFrame(frame);
	frame = 0;
	if (Object.keys(target).length) graph.set(withPositions(get(graph), target));
	target = {};
}
