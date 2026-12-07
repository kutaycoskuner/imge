// Tests for toolbar.ts: the common buttons end every toolbar in one order, settings last.
import { describe, it, expect } from 'vitest';
import { arrangeTools, COMMON_ORDER } from './toolbar';

const ids = (list: { id: string }[]) => list.map((t) => t.id);

describe('arrangeTools', () => {
	it('keeps the page’s own buttons first, in their order, then the common ones in the shared order', () => {
		const tools = [{ id: 'settings' }, { id: 'zoom-in' }, { id: 'download' }, { id: 'open' }, { id: 'grid' }, { id: 'image' }].map((t) => ({ ...t }));
		expect(ids(arrangeTools(tools))).toEqual(['zoom-in', 'grid', 'open', 'image', 'download', 'settings']);
	});
	it('puts settings at the bottom and download right above it', () => {
		expect(COMMON_ORDER.at(-1)).toBe('settings');
		expect(COMMON_ORDER.at(-2)).toBe('download');
	});
	it('leaves out nothing and adds nothing', () => {
		const tools = [{ id: 'save' }, { id: 'view' }, { id: 'new' }];
		expect(ids(arrangeTools(tools))).toEqual(['view', 'new', 'save']);
	});
});
