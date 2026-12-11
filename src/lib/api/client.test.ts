import { describe, expect, it } from 'vitest';
import { api } from './client';

describe('api client', () => {
	it('reads the health status from the mock server', async () => {
		const { data } = await api.GET('/health');
		expect(data?.status).toBe('ok');
	});
});
