import { describe, expect, it } from 'vitest';
import { api } from '../lib/api/client';
import { mock, resetMock } from './handlers';

const device = (id: string) => mock.devices.find((d) => d.id === id);

describe('room mocks', () => {
	it('lists the seeded rooms', async () => {
		const { data } = await api.GET('/rooms');
		expect(data?.map((r) => r.name)).toEqual(['Living room', 'Kitchen']);
	});

	it('creates a room with a trimmed name and rejects an empty one', async () => {
		const { data, response } = await api.POST('/rooms', { body: { name: ' Office ' } });
		expect(response.status).toBe(201);
		expect(data?.name).toBe('Office');
		const { error } = await api.POST('/rooms', { body: { name: ' ' } });
		expect(error?.fields?.name).toBe('Must be 1 to 80 characters.');
	});

	it('renames a room and answers 404 for an unknown one', async () => {
		const { data } = await api.PATCH('/rooms/{id}', {
			params: { path: { id: 'room_living' } },
			body: { name: 'Lounge' }
		});
		expect(data).toEqual({ id: 'room_living', name: 'Lounge' });
		const { response } = await api.PATCH('/rooms/{id}', {
			params: { path: { id: 'room_nope' } },
			body: { name: 'x' }
		});
		expect(response.status).toBe(404);
	});

	it('deleting a room leaves its devices without a room', async () => {
		expect(device('dev_kitchen')?.roomId).toBe('room_kitchen');
		const { response } = await api.DELETE('/rooms/{id}', {
			params: { path: { id: 'room_kitchen' } }
		});
		expect(response.status).toBe(204);
		expect(mock.rooms.some((r) => r.id === 'room_kitchen')).toBe(false);
		expect(device('dev_kitchen')?.roomId).toBeNull();
	});
});

describe('device mocks', () => {
	it('lists the seeded devices', async () => {
		const { data } = await api.GET('/devices');
		expect(data?.map((d) => d.id)).toEqual(['dev_desktop', 'dev_kitchen', 'dev_phone']);
	});

	it('creates a 6-digit pairing code that expires in 10 minutes', async () => {
		const { data, response } = await api.POST('/devices/pairing-codes');
		expect(response.status).toBe(201);
		expect(data?.code).toMatch(/^\d{6}$/);
		const minutes = (Date.parse(data!.expiresAt) - Date.now()) / 60_000;
		expect(minutes).toBeGreaterThan(9.9);
		expect(minutes).toBeLessThanOrEqual(10);
	});

	it('pairs a device once per code; a new code replaces the old one', async () => {
		const old = (await api.POST('/devices/pairing-codes')).data!.code;
		const code = (await api.POST('/devices/pairing-codes')).data!.code;
		const body = { name: ' Bedroom ', type: 'satellite' } as const;
		if (old !== code) {
			const stale = await api.POST('/devices/pair', { body: { ...body, code: old } });
			expect(stale.response.status).toBe(401);
		}
		const { data, response } = await api.POST('/devices/pair', { body: { ...body, code } });
		expect(response.status).toBe(201);
		expect(data?.device).toMatchObject({
			name: 'Bedroom',
			roomId: null,
			online: false,
			lastSeenAt: null
		});
		expect(data?.token).toBeTruthy();
		expect((await api.POST('/devices/pair', { body: { ...body, code } })).response.status).toBe(
			401
		);
	});

	it('does not use up the code on invalid fields', async () => {
		const code = (await api.POST('/devices/pairing-codes')).data!.code;
		const bad = await api.POST('/devices/pair', { body: { code, name: '', type: 'phone' } });
		expect(bad.error?.fields?.name).toBe('Must be 1 to 80 characters.');
		const ok = await api.POST('/devices/pair', { body: { code, name: 'Phone', type: 'phone' } });
		expect(ok.response.status).toBe(201);
	});

	it('renames and moves a device; null means no room, absent keeps it', async () => {
		const params = { path: { id: 'dev_desktop' } };
		let { data } = await api.PATCH('/devices/{id}', { params, body: { name: ' Office PC ' } });
		expect(data).toMatchObject({ name: 'Office PC', roomId: 'room_living' });
		({ data } = await api.PATCH('/devices/{id}', { params, body: { roomId: 'room_kitchen' } }));
		expect(data?.roomId).toBe('room_kitchen');
		({ data } = await api.PATCH('/devices/{id}', { params, body: { roomId: null } }));
		expect(data?.roomId).toBeNull();
	});

	it('rejects an unknown room like the server', async () => {
		const { error, response } = await api.PATCH('/devices/{id}', {
			params: { path: { id: 'dev_desktop' } },
			body: { roomId: 'room_nope' }
		});
		expect(response.status).toBe(400);
		expect(error?.fields?.roomId).toBe('No such room.');
	});

	it('revokes a device and answers 404 for an unknown one', async () => {
		const params = { path: { id: 'dev_phone' } };
		expect((await api.DELETE('/devices/{id}', { params })).response.status).toBe(204);
		expect(device('dev_phone')).toBeUndefined();
		expect((await api.DELETE('/devices/{id}', { params })).response.status).toBe(404);
	});

	it('requires a login, except for pairing', async () => {
		const code = (await api.POST('/devices/pairing-codes')).data!.code;
		resetMock({ loggedIn: false, pairingCode: mock.pairingCode });
		expect((await api.GET('/devices')).response.status).toBe(401);
		expect((await api.GET('/rooms')).response.status).toBe(401);
		expect((await api.POST('/devices/pairing-codes')).response.status).toBe(401);
		const paired = await api.POST('/devices/pair', {
			body: { code, name: 'Phone', type: 'phone' }
		});
		expect(paired.response.status).toBe(201);
	});
});
