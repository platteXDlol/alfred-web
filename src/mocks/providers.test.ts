import { describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api/client';
import { mock, resetMock } from './handlers';

const input = {
	name: ' Kitchen GPU ',
	kind: 'openai-compatible',
	baseUrl: 'http://10.0.0.5:8000/v1/'
} as const;

describe('provider mocks', () => {
	it('lists the seeded providers without keys', async () => {
		const { data } = await api.GET('/providers');
		expect(data?.length).toBeGreaterThan(0);
		expect(JSON.stringify(data)).not.toContain('apiKey"');
	});

	it('creates a provider, trims the name and the trailing slash', async () => {
		const { data, response } = await api.POST('/providers', { body: { ...input, apiKey: 'sk-1' } });
		expect(response.status).toBe(201);
		expect(data).toMatchObject({
			name: 'Kitchen GPU',
			baseUrl: 'http://10.0.0.5:8000/v1',
			hasApiKey: true
		});
		expect(data).not.toHaveProperty('apiKey');
		expect(mock.providers.at(-1)?.id).toBe(data?.id);
	});

	// pnpm dev over the LAN (http://192.168.x.x) is not a secure context: no crypto.randomUUID.
	it('creates providers with unique ids without crypto.randomUUID', async () => {
		vi.stubGlobal('crypto', { ...crypto, randomUUID: undefined });
		try {
			const first = await api.POST('/providers', { body: input });
			const second = await api.POST('/providers', { body: input });
			expect(first.response.status).toBe(201);
			expect(second.data?.id).not.toBe(first.data?.id);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('treats an empty key as no key', async () => {
		const { data } = await api.POST('/providers', { body: { ...input, apiKey: '' } });
		expect(data?.hasApiKey).toBe(false);
	});

	it.each([
		['192.168.1.40:8000', 'Must be a valid URL.'],
		['localhost:8000', 'Must start with http:// or https://.'],
		['ftp://host', 'Must start with http:// or https://.'],
		['http://user:pw@host', 'Must not contain user:password@, ?query or #fragment.'],
		['http://host/?a=1', 'Must not contain user:password@, ?query or #fragment.'],
		['not a url', 'Must be a valid URL.']
	])('rejects the base URL %s like the server', async (baseUrl, message) => {
		const { error, response } = await api.POST('/providers', { body: { ...input, baseUrl } });
		expect(response.status).toBe(400);
		expect(error?.fields?.baseUrl).toBe(message);
	});

	it('rejects an empty name', async () => {
		const { error } = await api.POST('/providers', { body: { ...input, name: '  ' } });
		expect(error?.fields?.name).toBe('Must be 1 to 80 characters.');
	});

	it('keeps the key when apiKey is left out and removes it with null', async () => {
		const id = mock.providers.find((p) => p.hasApiKey)!.id;
		const params = { path: { id } };
		let { data } = await api.PATCH('/providers/{id}', { params, body: { name: 'Renamed' } });
		expect(data).toMatchObject({ name: 'Renamed', hasApiKey: true });
		({ data } = await api.PATCH('/providers/{id}', { params, body: { apiKey: null } }));
		expect(data?.hasApiKey).toBe(false);
		({ data } = await api.PATCH('/providers/{id}', { params, body: { apiKey: 'sk-new' } }));
		expect(data?.hasApiKey).toBe(true);
	});

	it('answers 404 for an unknown id', async () => {
		const params = { path: { id: 'prov_nope' } };
		expect(
			(await api.PATCH('/providers/{id}', { params, body: { name: 'x' } })).response.status
		).toBe(404);
		expect((await api.DELETE('/providers/{id}', { params })).response.status).toBe(404);
		expect((await api.POST('/providers/{id}/test', { params })).response.status).toBe(404);
	});

	it('deletes a provider', async () => {
		const id = mock.providers[0].id;
		const { response } = await api.DELETE('/providers/{id}', { params: { path: { id } } });
		expect(response.status).toBe(204);
		expect(mock.providers.some((p) => p.id === id)).toBe(false);
	});

	it('has one provider that connects and one that fails', async () => {
		const results = await Promise.all(
			mock.providers.map(
				async (p) =>
					(await api.POST('/providers/{id}/test', { params: { path: { id: p.id } } })).data
			)
		);
		expect(results.some((r) => r?.ok && r.models.length > 0)).toBe(true);
		expect(results.some((r) => r && !r.ok && r.message)).toBe(true);
	});

	it('requires a login', async () => {
		resetMock({ loggedIn: false });
		expect((await api.GET('/providers')).response.status).toBe(401);
	});
});
