import { createOpenApiHttp } from 'openapi-msw';
import type { components, paths } from '../lib/api/schema';

type Provider = components['schemas']['Provider'];
type Room = components['schemas']['Room'];
type Device = components['schemas']['Device'];
type PairingCode = components['schemas']['PairingCode'];

// Typed against the contract: wrong paths, params or response bodies fail the type check.
export const http = createOpenApiHttp<paths>({ baseUrl: '/api/v1' });

// In-memory server state. Behaviour mirrors alfred-server (internal/httpapi/auth.go).
export type MockState = {
	owner: { username: string; password: string } | null;
	loggedIn: boolean;
	failedLogins: number;
	providers: Provider[];
	rooms: Room[];
	devices: Device[];
	// alfred-server keeps one pairing code at a time; a new one replaces it.
	pairingCode: PairingCode | null;
};

export const MOCK_OWNER = { username: 'bruce', password: 'correct horse battery' };
// The contract examples plus one provider whose test fails, so both cases show in pnpm dev.
const SEED_PROVIDERS: Provider[] = [
	{
		id: 'prov_ollama',
		name: 'Ollama (local)',
		kind: 'openai-compatible',
		baseUrl: 'http://ollama:11434/v1',
		hasApiKey: false
	},
	{
		id: 'prov_speaches',
		name: 'Speaches (local voice)',
		kind: 'openai-compatible',
		baseUrl: 'http://speaches:8000/v1',
		hasApiKey: false
	},
	{
		id: 'prov_anthropic',
		name: 'Anthropic',
		kind: 'anthropic-compatible',
		baseUrl: 'https://api.anthropic.com',
		hasApiKey: true
	},
	{
		id: 'prov_gpu',
		name: 'GPU box',
		kind: 'openai-compatible',
		baseUrl: 'http://gpu-box.invalid:8000/v1',
		hasApiKey: false
	}
];

export const mock = {} as MockState; // filled by resetMock() below

// The contract examples.
const SEED_ROOMS: Room[] = [
	{ id: 'room_living', name: 'Living room' },
	{ id: 'room_kitchen', name: 'Kitchen' }
];
const SEED_DEVICES: Device[] = [
	{
		id: 'dev_desktop',
		name: 'Desk PC',
		type: 'desktop',
		roomId: 'room_living',
		online: true,
		lastSeenAt: '2026-12-08T19:42:10Z'
	},
	{
		id: 'dev_kitchen',
		name: 'Kitchen satellite',
		type: 'satellite',
		roomId: 'room_kitchen',
		online: false,
		lastSeenAt: '2026-12-07T22:15:03Z'
	},
	{
		id: 'dev_phone',
		name: "Bruce's phone",
		type: 'phone',
		roomId: null,
		online: false,
		lastSeenAt: null
	}
];

// Default: setup done and logged in. Pass parts to change, e.g. resetMock({ loggedIn: false }).
export function resetMock(state: Partial<MockState> = {}) {
	const providers = SEED_PROVIDERS.map((p) => ({ ...p }));
	const rooms = SEED_ROOMS.map((r) => ({ ...r }));
	const devices = SEED_DEVICES.map((d) => ({ ...d }));
	Object.assign(
		mock,
		{
			owner: { ...MOCK_OWNER },
			loggedIn: true,
			failedLogins: 0,
			providers,
			rooms,
			devices,
			pairingCode: null
		},
		state
	);
}
resetMock();

const MIN_PASSWORD = 10;
const tooShort = (password: string) => [...password].length < MIN_PASSWORD;
const fieldErrors = (fields: Record<string, string>) => ({
	code: 'invalid_input',
	message: 'Some fields are invalid.',
	fields
});
const notLoggedIn = { code: 'unauthorized', message: 'Not logged in.' };
const notFound = { code: 'not_found', message: 'No such resource.' };
// Not crypto.randomUUID: it is missing on http:// LAN addresses (no secure context).
const newId = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
const PAIRING_CODE_MINUTES = 10;
const DEVICE_TYPES = ['browser', 'desktop', 'phone', 'hologram', 'satellite'];

// Same rules and messages as alfred-server (internal/provider/store.go, CheckBaseURL).
function checkBaseUrl(raw: string) {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return 'Must be a valid URL.';
	}
	if (raw.length > 2048) return 'Must be a valid URL.';
	if (url.protocol !== 'http:' && url.protocol !== 'https:')
		return 'Must start with http:// or https://.';
	if (!url.hostname) return 'Must contain a host.';
	if (url.username || url.password || /[?#]/.test(raw)) {
		return 'Must not contain user:password@, ?query or #fragment.';
	}
}
const checkName = (name: string) => {
	const n = [...name].length;
	return n < 1 || n > 80 ? 'Must be 1 to 80 characters.' : undefined;
};
const withoutUndefined = (fields: Record<string, string | undefined>) =>
	Object.fromEntries(Object.entries(fields).filter(([, v]) => v)) as Record<string, string>;

// Fake discovery: hosts ending in .invalid are unreachable, Speaches has voices.
function testResult(p: Provider) {
	const host = new URL(p.baseUrl).hostname;
	if (host.endsWith('.invalid')) {
		return {
			ok: false,
			message: `Cannot reach the provider: dial tcp: lookup ${host}: no such host`,
			models: [],
			voices: []
		};
	}
	if (p.kind === 'anthropic-compatible') {
		if (!p.hasApiKey) {
			return {
				ok: false,
				message: 'The provider rejected the API key (HTTP 401).',
				models: [],
				voices: []
			};
		}
		return {
			ok: true,
			message: 'Connected: 2 models, 0 voices.',
			models: ['claude-sonnet-4-5', 'claude-haiku-4-5'],
			voices: []
		};
	}
	if (host.includes('speaches')) {
		const models = ['Systran/faster-whisper-small', 'speaches-ai/Kokoro-82M-v1.0-ONNX'];
		const voices = ['af_heart', 'af_bella', 'bm_george'];
		return { ok: true, message: 'Connected: 2 models, 3 voices.', models, voices };
	}
	const models = ['llama3.2:3b', 'qwen2.5:14b', 'nomic-embed-text'];
	return { ok: true, message: 'Connected: 3 models, 0 voices.', models, voices: [] };
}

export const handlers = [
	http.get('/health', ({ response }) =>
		response(200).json({ status: 'ok', version: '0.1.0', protocolVersion: '0.1.0' })
	),

	http.get('/setup', ({ response }) => response(200).json({ setupRequired: mock.owner === null })),

	http.post('/setup', async ({ request, response }) => {
		const { username, password } = await request.json();
		const fields: Record<string, string> = {};
		if (username.length < 1 || username.length > 64)
			fields.username = 'Must be 1 to 64 characters.';
		if (tooShort(password)) fields.password = 'Must be at least 10 characters.';
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		if (mock.owner) {
			return response(409).json({
				code: 'setup_done',
				message: 'Setup is already done. Log in instead.'
			});
		}
		mock.owner = { username, password };
		mock.loggedIn = true;
		return response(201).json({ username });
	}),

	http.post('/auth/login', async ({ request, response }) => {
		if (mock.failedLogins >= 10) {
			return response(429).json({
				code: 'too_many_attempts',
				message: 'Too many failed logins. Try again in 15 minutes.'
			});
		}
		const { username, password } = await request.json();
		if (username.trim() !== mock.owner?.username || password !== mock.owner.password) {
			mock.failedLogins++;
			return response(401).json({ code: 'unauthorized', message: 'Wrong username or password.' });
		}
		mock.failedLogins = 0;
		mock.loggedIn = true;
		return response(200).json({ username: mock.owner.username });
	}),

	http.post('/auth/logout', ({ response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		mock.loggedIn = false;
		return response(204).empty();
	}),

	http.get('/auth/me', ({ response }) =>
		mock.loggedIn && mock.owner
			? response(200).json({ username: mock.owner.username })
			: response(401).json(notLoggedIn)
	),

	http.post('/auth/password', async ({ request, response }) => {
		if (!mock.loggedIn || !mock.owner) return response(401).json(notLoggedIn);
		const { currentPassword, newPassword } = await request.json();
		if (tooShort(newPassword)) {
			return response(400).json(fieldErrors({ newPassword: 'Must be at least 10 characters.' }));
		}
		if (currentPassword !== mock.owner.password) {
			return response(400).json(fieldErrors({ currentPassword: 'Wrong password.' }));
		}
		mock.owner.password = newPassword;
		return response(204).empty();
	}),

	http.get('/providers', ({ response }) =>
		mock.loggedIn ? response(200).json(mock.providers) : response(401).json(notLoggedIn)
	),

	http.post('/providers', async ({ request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const { name, kind, baseUrl, apiKey } = await request.json();
		const fields = withoutUndefined({
			name: checkName(name.trim()),
			baseUrl: checkBaseUrl(baseUrl)
		});
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		const provider: Provider = {
			id: newId('prov'),
			name: name.trim(),
			kind,
			baseUrl: baseUrl.replace(/\/+$/, ''),
			hasApiKey: Boolean(apiKey)
		};
		mock.providers.push(provider);
		return response(201).json(provider);
	}),

	http.patch('/providers/{id}', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const body = await request.json();
		const fields = withoutUndefined({
			name: body.name === undefined ? undefined : checkName(body.name.trim()),
			baseUrl: body.baseUrl === undefined ? undefined : checkBaseUrl(body.baseUrl)
		});
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		const provider = mock.providers.find((p) => p.id === params.id);
		if (!provider) return response(404).json(notFound);
		if (body.name !== undefined) provider.name = body.name.trim();
		if (body.baseUrl !== undefined) provider.baseUrl = body.baseUrl.replace(/\/+$/, '');
		// Absent keeps the key; null or "" removes it.
		if ('apiKey' in body) provider.hasApiKey = Boolean(body.apiKey);
		return response(200).json(provider);
	}),

	http.delete('/providers/{id}', ({ params, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const index = mock.providers.findIndex((p) => p.id === params.id);
		if (index < 0) return response(404).json(notFound);
		mock.providers.splice(index, 1);
		return response(204).empty();
	}),

	http.post('/providers/{id}/test', ({ params, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const provider = mock.providers.find((p) => p.id === params.id);
		if (!provider) return response(404).json(notFound);
		return response(200).json(testResult(provider));
	}),

	// Rooms and devices mirror alfred-server (internal/httpapi/devices.go, internal/device).
	http.get('/rooms', ({ response }) =>
		mock.loggedIn ? response(200).json(mock.rooms) : response(401).json(notLoggedIn)
	),

	http.post('/rooms', async ({ request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const name = (await request.json()).name.trim();
		const error = checkName(name);
		if (error) return response(400).json(fieldErrors({ name: error }));
		const room = { id: newId('room'), name };
		mock.rooms.push(room);
		return response(201).json(room);
	}),

	http.patch('/rooms/{id}', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const name = (await request.json()).name.trim();
		const error = checkName(name);
		if (error) return response(400).json(fieldErrors({ name: error }));
		const room = mock.rooms.find((r) => r.id === params.id);
		if (!room) return response(404).json(notFound);
		room.name = name;
		return response(200).json(room);
	}),

	http.delete('/rooms/{id}', ({ params, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const index = mock.rooms.findIndex((r) => r.id === params.id);
		if (index < 0) return response(404).json(notFound);
		mock.rooms.splice(index, 1);
		for (const d of mock.devices) if (d.roomId === params.id) d.roomId = null;
		return response(204).empty();
	}),

	http.get('/devices', ({ response }) =>
		mock.loggedIn ? response(200).json(mock.devices) : response(401).json(notLoggedIn)
	),

	http.post('/devices/pairing-codes', ({ response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		mock.pairingCode = {
			code: String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0'),
			expiresAt: new Date(Date.now() + PAIRING_CODE_MINUTES * 60_000).toISOString()
		};
		return response(201).json(mock.pairingCode);
	}),

	// Public: the device has no session, the code is its proof.
	http.post('/devices/pair', async ({ request, response }) => {
		const { code, name, type } = await request.json();
		const fields = withoutUndefined({
			name: checkName(name.trim()),
			type: DEVICE_TYPES.includes(type)
				? undefined
				: 'Must be browser, desktop, phone, hologram or satellite.'
		});
		// Checked before the code, so a typo does not use it up.
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		const current = mock.pairingCode;
		const valid = current && Date.parse(current.expiresAt) > Date.now() ? current : null;
		// shortcut: no 10-misses limit like the server; the dashboard never calls /devices/pair.
		if (!valid || valid.code !== code) {
			mock.pairingCode = valid;
			return response(401).json({
				code: 'invalid_pairing_code',
				message: 'The pairing code is unknown, used or expired. Create a new one in the dashboard.'
			});
		}
		mock.pairingCode = null;
		const device: Device = {
			id: newId('dev'),
			name: name.trim(),
			type,
			roomId: null,
			online: false,
			lastSeenAt: null
		};
		mock.devices.push(device);
		return response(201).json({ device, token: newId('devtoken') });
	}),

	http.patch('/devices/{id}', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const body = await request.json();
		const name = body.name?.trim();
		const error = name === undefined ? undefined : checkName(name);
		if (error) return response(400).json(fieldErrors({ name: error }));
		const device = mock.devices.find((d) => d.id === params.id);
		if (body.roomId && !mock.rooms.some((r) => r.id === body.roomId)) {
			return response(400).json(fieldErrors({ roomId: 'No such room.' }));
		}
		if (!device) return response(404).json(notFound);
		if (name !== undefined) device.name = name;
		// Absent keeps the room; null removes it.
		if (body.roomId !== undefined) device.roomId = body.roomId;
		return response(200).json(device);
	}),

	http.delete('/devices/{id}', ({ params, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const index = mock.devices.findIndex((d) => d.id === params.id);
		if (index < 0) return response(404).json(notFound);
		mock.devices.splice(index, 1);
		return response(204).empty();
	})
];
