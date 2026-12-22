import { describe, expect, it } from 'vitest';
import { api } from '../lib/api/client';
import type { components } from '../lib/api/schema';
import { mock, resetMock } from './handlers';

const patch = (body: components['schemas']['SettingsPatch']) => api.PATCH('/settings', { body });
const testHa = async () => (await api.POST('/settings/home-assistant/test')).data;
const testSearch = async () => (await api.POST('/settings/search/test')).data;

describe('settings mocks', () => {
	it('returns the seeded settings without secrets', async () => {
		const { data } = await api.GET('/settings');
		expect(data).toMatchObject({
			assistantName: 'Alfred',
			homeAssistant: { hasToken: true },
			search: { kind: 'searxng' }
		});
		expect(JSON.stringify(data)).not.toMatch(/"(token|apiKey)"/);
	});

	it('has every field the contract requires (v0.7.0)', async () => {
		const { data } = await api.GET('/settings');
		expect(data).toMatchObject({ language: null, memorySize: 'small', sessionIdleMinutes: 15 });
		expect(data?.personality).toEqual({ preset: 'butler', customText: '' });
		expect(data?.weatherLocation).toMatchObject({ name: 'Zürich' });
		expect(typeof data?.models.fastModelAnswers).toBe('boolean');
	});

	it('needs a text for the custom personality and keeps it for the other presets', async () => {
		const empty = await patch({ personality: { preset: 'custom', customText: ' ' } });
		expect(empty.response.status).toBe(400);
		expect(empty.error?.fields).toHaveProperty(['personality.customText']);
		expect((await patch({ personality: { preset: 'custom' } })).response.status).toBe(400);
		await patch({ personality: { preset: 'custom', customText: ' A pirate. ' } });
		const { data } = await patch({ personality: { preset: 'brief' } });
		expect(data?.personality).toEqual({ preset: 'brief', customText: 'A pirate.' });
	});

	it('changes only the fields sent and trims the name', async () => {
		const { data } = await patch({ assistantName: ' Jarvis ', models: { fullModel: null } });
		expect(data).toMatchObject({ assistantName: 'Jarvis', formOfAddress: 'Master' });
		expect(data?.models.fullModel).toBeNull();
		expect(data?.models.fastModel).toMatchObject({ providerId: 'prov_ollama' });
		expect(mock.settings.assistantName).toBe('Jarvis');
	});

	it('stores fastModelAnswers without treating it as a model', async () => {
		const { data, response } = await patch({ models: { fastModelAnswers: true } });
		expect(response.status).toBe(200);
		expect(data?.models.fastModelAnswers).toBe(true);
		expect(data?.models.fastModel).toMatchObject({ providerId: 'prov_ollama' });
	});

	it('keeps secrets when left out and removes them with null', async () => {
		let { data } = await patch({ homeAssistant: { url: 'http://ha.local:8123' } });
		expect(data?.homeAssistant).toEqual({ url: 'http://ha.local:8123', hasToken: true });
		({ data } = await patch({ homeAssistant: { token: null } }));
		expect(data?.homeAssistant.hasToken).toBe(false);
		({ data } = await patch({ search: { kind: 'brave', apiKey: 'key' } }));
		expect(data?.search).toMatchObject({ kind: 'brave', hasApiKey: true });
	});

	it.each([
		[{ assistantName: '  ' }, 'assistantName', 'Must be 1 to 40 characters.'],
		[{ formOfAddress: 'x'.repeat(41) }, 'formOfAddress', 'Must be at most 40 characters.'],
		[{ homeAssistant: { url: 'ha.local' } }, 'homeAssistant.url', 'Must be a valid URL.'],
		[{ search: { url: 'ftp://s' } }, 'search.url', 'Must start with http:// or https://.'],
		[
			{ models: { fastModel: { providerId: 'prov_nope', model: 'x' } } },
			'models.fastModel',
			'No such provider.'
		]
	] as const)('rejects %j', async (body, field, message) => {
		const { error, response } = await patch(body);
		expect(response.status).toBe(400);
		expect(error?.fields?.[field]).toBe(message);
	});

	it('tests Home Assistant: connected, no token, unreachable', async () => {
		expect(await testHa()).toMatchObject({ ok: true });
		await patch({ homeAssistant: { token: null } });
		expect((await testHa())?.message).toMatch(/token/);
		await patch({ homeAssistant: { url: 'http://ha.invalid', token: 't' } });
		expect((await testHa())?.message).toMatch(/reach/);
	});

	it('tests search: connected, off, missing key', async () => {
		expect(await testSearch()).toMatchObject({ ok: true });
		await patch({ search: { kind: null } });
		expect(await testSearch()).toMatchObject({ ok: false, message: 'Web search is off.' });
		await patch({ search: { kind: 'tavily' } });
		expect((await testSearch())?.message).toMatch(/key/);
	});

	it('requires a login', async () => {
		resetMock({ loggedIn: false });
		expect((await api.GET('/settings')).response.status).toBe(401);
		expect((await patch({ formOfAddress: 'Sir' })).response.status).toBe(401);
		expect((await api.POST('/settings/search/test')).response.status).toBe(401);
	});
});
