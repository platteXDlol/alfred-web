import { describe, expect, it } from 'vitest';
import { api } from '../lib/api/client';
import { mock } from './handlers';

const SPANISH = 'deck_m3k8q1z7w2pa';
const importCsv = (csv: string) =>
	api.POST('/decks/{id}/import', {
		params: { path: { id: SPANISH } },
		body: csv,
		bodySerializer: (b: string) => b,
		headers: { 'Content-Type': 'text/csv' }
	});

describe('flashcard mocks', () => {
	it('counts cards, due and new ones from the cards', async () => {
		const { data } = await api.GET('/decks');
		expect(data?.map((d) => [d.name, d.cardCount, d.dueCount, d.newCount])).toEqual([
			['Spanish', 4, 1, 2],
			['Capitals', 0, 0, 0]
		]);
	});

	it('refuses a taken deck name, ignoring case', async () => {
		const { error, response } = await api.POST('/decks', { body: { name: 'spanish' } });
		expect(response.status).toBe(409);
		expect(error?.fields).toHaveProperty('name');
	});

	it('imports tab or semicolon lines, skips duplicates and names a bad line', async () => {
		const ok = await importCsv('Vogel\tbird\nFisch\tfish\n');
		expect(ok.data).toEqual({ added: 1, skipped: 1 });
		const bad = await importCsv('Baum;tree\nMaus\n');
		expect(bad.response.status).toBe(400);
		expect(bad.error?.fields).toEqual({ csv: 'Line 2: no back side.' });
		expect(mock.cards[SPANISH].map((c) => c.front)).not.toContain('Baum');
	});

	it('deletes a deck with its cards', async () => {
		await api.DELETE('/decks/{id}', { params: { path: { id: SPANISH } } });
		expect(mock.decks.map((d) => d.name)).toEqual(['Capitals']);
		expect(mock.cards[SPANISH]).toBeUndefined();
	});
});
