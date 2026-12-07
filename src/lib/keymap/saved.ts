// -----------------------------------------------------------------------------------------
//   author          : Kutay Coskuner
//   ai-contributors : Claude Opus 5.5 (claude-opus-5-5)
//   last update     : 2026-12-07
//   disclaimer      : Provided as is, without warranty of any kind; use at your own risk.
//                     Check outputs before relying on them.
// -----------------------------------------------------------------------------------------
// saved.ts -- the keyboard layout page's saved layouts (profiles, "loadouts"): several named
// layouts kept in this browser, next to the open one. Pure data rules only, on top of the
// rules every saved list shares ($lib/saved-list.ts): an entry here holds a keymap; reading
// the stored list keeps only valid layouts. A profile's name is its layout's name: saving,
// saving over and renaming keep the two the same (the page shows one name); the list keeps
// the order the profiles were made in, so a profile doesn't jump when its changes are saved.
// Storing them (localStorage), the active profile
// and the questions to the user are in ./store.ts; the menu: ./KeymapMenu.svelte (switch),
// ./KeymapSavedMenu.svelte. Details: docs/keyboard-layout.md, "Saved layouts (profiles)".
// -----------------------------------------------------------------------------------------

import { readKeymap, keymapJson, setMetadata, type Keymap } from './keymap';
import {
	addEntry,
	updateEntry,
	renameEntry,
	removeEntry,
	entryByName,
	readStoredList,
	freeName as freeEntryName,
	type SavedEntry
} from '$lib/saved-list';

export { newId } from '$lib/saved-list';

/** One saved layout: its name (the layout's name too), when it was last saved, the layout. */
export interface SavedLayout extends SavedEntry {
	keymap: Keymap;
}

/** Most layouts one browser keeps; a full list must be cleaned up before saving more. */
export const MAX_SAVED = 50;

/** The name an empty wish gets. */
const FALLBACK_NAME = 'Layout';

/** The stored list (JSON text) as layouts; entries that aren't valid layouts are dropped, so
 *  one broken entry never hides the others. Empty or unreadable text → []. */
export function readSavedList(text: string | null): SavedLayout[] {
	return readStoredList<SavedLayout>(text, (e) => ({ keymap: readKeymap(e.keymap) }));
}

/** The list as JSON text for storing (each layout in its file format). */
export function savedListJson(list: SavedLayout[]): string {
	return JSON.stringify(list.map((s) => ({ id: s.id, name: s.name, savedAt: s.savedAt, keymap: JSON.parse(keymapJson(s.keymap)) })));
}

/** A name for a new entry: the wanted one, or "<name> (2)", "(3)" ... when it is taken. */
export const freeName = (list: SavedLayout[], wanted: string): string => freeEntryName(list, wanted, FALLBACK_NAME);

// the entry with its layout named as the entry
const named = (s: SavedLayout): SavedLayout => (s.keymap.metadata.name === s.name ? s : { ...s, keymap: setMetadata(s.keymap, { name: s.name }) });

/** Adds a layout as a new entry (its name made free, the layout renamed to it), first in the list. */
export const addSaved = (list: SavedLayout[], name: string, keymap: Keymap, now: Date = new Date()): SavedLayout[] => {
	const [entry, ...rest] = addEntry<SavedLayout>(list, name, { keymap }, now, FALLBACK_NAME);
	return [named(entry), ...rest];
};

/** Saves a layout over an entry (same name and id, new date and content; the layout takes the entry's name). */
export const overwriteSaved = (list: SavedLayout[], id: string, keymap: Keymap, now: Date = new Date()): SavedLayout[] =>
	updateEntry<SavedLayout>(list, id, { keymap }, now).map((s) => (s.id === id ? named(s) : s));

/** Renames an entry and its layout; an empty name keeps the old one, a taken name gets a number. */
export const renameSaved = (list: SavedLayout[], id: string, name: string): SavedLayout[] =>
	renameEntry(list, id, name).map((s) => (s.id === id ? named(s) : s));

/** Removes an entry. */
export const removeSaved = (list: SavedLayout[], id: string): SavedLayout[] => removeEntry(list, id);

/** The entry with this name (any case), if there is one: saving under it offers to save over. */
export const savedByName = (list: SavedLayout[], name: string): SavedLayout | undefined => entryByName(list, name);

/** The list as shown: in the order made, the newest first (saving doesn't move an entry, so
 *  the profile switch keeps its order while the active profile takes each change). */
export const sortedSaved = (list: SavedLayout[]): SavedLayout[] => [...list];
