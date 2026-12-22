import { describe, expect, it } from 'vitest';
import { api } from '../lib/api/client';
import { mock } from './handlers';

const create = (name: string, text: string) => api.POST('/personalities', { body: { name, text } });

describe('personality mocks', () => {
	it('lists the contract examples and saves a new one trimmed', async () => {
		expect((await api.GET('/personalities')).data?.map((p) => p.name)).toEqual(['Pirate', 'Coach']);
		const { data, response } = await create(' Robot ', ' Beep. ');
		expect(response.status).toBe(201);
		expect(data).toMatchObject({ name: 'Robot', text: 'Beep.' });
		expect(mock.personalities).toHaveLength(3);
	});

	it('refuses a name that is taken, ignoring case', async () => {
		const { error, response } = await create('pirate', 'x');
		expect(response.status).toBe(409);
		expect(error).toMatchObject({ code: 'name_taken' });
		expect(error?.fields).toHaveProperty('name');
	});

	it('needs an existing saved personality for custom', async () => {
		const patch = (personality: { preset?: 'custom'; customId?: string | null }) =>
			api.PATCH('/settings', { body: { personality } });
		expect((await patch({ preset: 'custom' })).error?.fields).toHaveProperty([
			'personality.customId'
		]);
		expect((await patch({ preset: 'custom', customId: 'pers_nope' })).response.status).toBe(400);
		const { data } = await patch({ preset: 'custom', customId: 'pers_r8m2k6w1q9zt' });
		expect(data?.personality).toEqual({ preset: 'custom', customId: 'pers_r8m2k6w1q9zt' });
	});

	it('sets the personality back to butler when the active one is deleted', async () => {
		mock.settings.personality = { preset: 'custom', customId: 'pers_r8m2k6w1q9zt' };
		const { response } = await api.DELETE('/personalities/{id}', {
			params: { path: { id: 'pers_r8m2k6w1q9zt' } }
		});
		expect(response.status).toBe(204);
		expect(mock.settings.personality).toEqual({ preset: 'butler', customId: null });
		expect(mock.personalities.map((p) => p.name)).toEqual(['Coach']);
	});
});
