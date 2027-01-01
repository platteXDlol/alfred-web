import { createOpenApiHttp } from 'openapi-msw';
import type { components, paths } from '../lib/api/schema';

type Provider = components['schemas']['Provider'];
type Room = components['schemas']['Room'];
type Device = components['schemas']['Device'];
type PairingCode = components['schemas']['PairingCode'];
type Settings = components['schemas']['Settings'];
type Turn = components['schemas']['Turn'];
type Voice = components['schemas']['Voice'];
type Personality = components['schemas']['Personality'];
type Deck = components['schemas']['Deck'];
type Card = components['schemas']['Card'];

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
	settings: Settings;
	memory: { user: string; memory: string };
	turns: Turn[]; // newest first
	voices: Voice[]; // oldest first
	personalities: Personality[]; // oldest first
	// Decks without counts (computed from cards, so they always fit); cards per deck id, oldest first.
	decks: Pick<Deck, 'id' | 'name' | 'createdAt'>[];
	cards: Record<string, Card[]>;
	// Stored conversations; DELETE /sessions sets it to 0.
	conversations: number;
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

// Local date in `days` days, like the server's due dates.
function localDate(days = 0) {
	const d = new Date();
	d.setDate(d.getDate() + days);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Spanish: one card due today, one tomorrow, two new; Capitals: empty.
function seedFlashcards() {
	const card = (id: string, front: string, back: string, due: string | null): Card => ({
		id,
		front,
		back,
		due,
		intervalDays: due ? 1 : 0,
		repetitions: due ? 1 : 0
	});
	return {
		decks: [
			{ id: 'deck_m3k8q1z7w2pa', name: 'Spanish', createdAt: '2026-12-22T10:05:00Z' },
			{ id: 'deck_h2w7r4n9c5xe', name: 'Capitals', createdAt: '2026-12-22T10:20:13Z' }
		],
		cards: {
			deck_m3k8q1z7w2pa: [
				card('card_t5n9c2x6v1rb', 'Fisch', 'fish', localDate()),
				card('card_q8m1d4k7z3wn', 'Hund', 'dog', null),
				card('card_a2s5d8f1g4hj', 'Katze', 'cat', localDate(1)),
				card('card_z9x6c3v0b7nm', 'Maus', 'mouse', null)
			],
			deck_h2w7r4n9c5xe: []
		}
	};
}

function deckWithCounts(d: MockState['decks'][number]): Deck {
	const cards = mock.cards[d.id] ?? [];
	const today = localDate();
	return {
		...d,
		cardCount: cards.length,
		dueCount: cards.filter((c) => c.due && c.due <= today).length,
		newCount: cards.filter((c) => !c.due).length
	};
}

const deckNameTaken = (name: string, id = '') =>
	mock.decks.some((d) => d.id !== id && d.name.toLowerCase() === name.toLowerCase());
const nameTakenError = {
	code: 'name_taken',
	message: 'A deck with this name already exists.',
	fields: { name: 'Choose another name.' }
};
const sideError = (v: unknown, create: boolean) =>
	v === undefined && !create
		? undefined
		: typeof v !== 'string' || !v.trim() || [...v.trim()].length > 500
			? 'Must be 1 to 500 characters.'
			: undefined;

// shortcut: no quoted fields; the server's parser handles quotes (T24).
function parseCsv(text: string): { cards: [string, string][] } | { error: string } {
	const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
	const first = lines.find((l) => l.trim() && !l.startsWith('#')) ?? '';
	const sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
	const cards: [string, string][] = [];
	for (const [i, line] of lines.entries()) {
		if (!line.trim() || line.startsWith('#')) continue;
		const [front = '', back = ''] = line.split(sep).map((f) => f.trim());
		if (!front) return { error: `Line ${i + 1}: no front side.` };
		if (!back) return { error: `Line ${i + 1}: no back side.` };
		cards.push([front, back]);
	}
	return cards.length ? { cards } : { error: 'The file has no cards.' };
}

// The contract examples.
const SEED_PERSONALITIES: Personality[] = [
	{
		id: 'pers_r8m2k6w1q9zt',
		name: 'Pirate',
		text: 'A cheerful pirate who still answers precisely.',
		createdAt: '2026-12-22T09:14:03Z'
	},
	{
		id: 'pers_c4v7n2x8b5lq',
		name: 'Coach',
		text: 'A motivating sports coach: short, energetic, encouraging.',
		createdAt: '2026-12-22T09:20:41Z'
	}
];

// The contract examples.
const SEED_VOICES: Voice[] = [
	{
		id: 'voice_k3j9q2m8x1pa',
		name: 'Butler',
		referenceText: 'Good evening, sir. Dinner is served in the east wing.',
		durationMs: 12400,
		createdAt: '2026-12-13T18:02:11Z'
	},
	{
		id: 'voice_p7w2c5n0d4rt',
		name: 'Grandma',
		referenceText: 'Hello my dear, have you eaten enough today?',
		durationMs: 21050,
		createdAt: '2026-12-13T18:10:47Z'
	}
];
// The mock cannot convert audio: an uploaded voice plays its original file (kept until a reload),
// the example voices play this soft 1.5 s tone, so Play is audible in pnpm dev.
const uploadedAudio = new Map<string, Blob>();
const VOICE_WAV = (() => {
	const rate = 24000;
	const samples = rate * 1.5;
	const v = new DataView(new ArrayBuffer(44 + samples * 2));
	const ascii = (at: number, s: string) =>
		[...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
	ascii(0, 'RIFF');
	v.setUint32(4, 36 + samples * 2, true);
	ascii(8, 'WAVEfmt ');
	v.setUint32(16, 16, true);
	v.setUint16(20, 1, true); // PCM
	v.setUint16(22, 1, true); // mono
	v.setUint32(24, rate, true);
	v.setUint32(28, rate * 2, true);
	v.setUint16(32, 2, true);
	v.setUint16(34, 16, true);
	ascii(36, 'data');
	v.setUint32(40, samples * 2, true);
	for (let i = 0; i < samples; i++) {
		const fade = Math.min(1, i / 2400, (samples - i) / 2400); // no clicks at start and end
		v.setInt16(44 + i * 2, Math.sin((2 * Math.PI * 440 * i) / rate) * 6000 * fade, true);
	}
	return v.buffer;
})();
const MAX_VOICE_UPLOAD = 100 << 20;

// The contract examples plus a fast-model turn, newest first.
const SEED_TURNS: Turn[] = [
	{
		id: 'turn_0042',
		deviceId: 'dev_desktop',
		startedAt: '2026-12-08T19:40:12Z',
		path: 'full-model',
		transcript: 'How long do I boil an egg for a soft yolk?',
		timingsMs: { speechToText: 230, firstToken: 610, firstAudio: 940, total: 4120 }
	},
	{
		id: 'turn_0041',
		deviceId: 'dev_kitchen',
		startedAt: '2026-12-08T18:05:47Z',
		path: 'home-assistant-intent',
		transcript: 'Turn on the kitchen lights',
		timingsMs: { speechToText: 210, total: 480 }
	},
	{
		id: 'turn_0040',
		deviceId: 'dev_phone',
		startedAt: '2026-12-08T07:12:03Z',
		path: 'fast-model',
		transcript: 'Good morning',
		timingsMs: { speechToText: 190, firstToken: 260, firstAudio: 450, total: 1310 }
	}
];

// The contract examples (USER.md 99 bytes, MEMORY.md 114 bytes).
const SEED_MEMORY = {
	user: '# Bruce\n\n- Prefers to be called Master.\n- Wakes up at 6:30 on weekdays.\n- Drinks his coffee black.\n',
	memory:
		'# Memory\n\n- 2026-12-06: Car is due for service in January.\n- Alfred reminds Bruce to water the plants on Sundays.\n'
};
// Mirrors alfred-server: small limits, medium twice, large four times.
const MEMORY_LIMITS = { user: 1375, memory: 2200 };
const memoryFile = (file: 'user' | 'memory') => {
	const content = mock.memory[file];
	const factor = { small: 1, medium: 2, large: 4 }[mock.settings.memorySize];
	const sizeBytes = new TextEncoder().encode(content).length;
	return { file, content, sizeBytes, limitBytes: MEMORY_LIMITS[file] * factor };
};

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

// The contract example of GET /settings.
const SEED_SETTINGS: Settings = {
	assistantName: 'Alfred',
	formOfAddress: 'Master',
	language: null,
	memorySize: 'small',
	sessionIdleMinutes: 15,
	personality: { preset: 'butler', customId: null },
	weatherLocation: { name: 'Zürich', country: 'Switzerland', latitude: 47.36667, longitude: 8.55 },
	models: {
		speechToText: { providerId: 'prov_speaches', model: 'Systran/faster-whisper-small.en' },
		textToSpeech: {
			providerId: 'prov_speaches',
			model: 'speaches-ai/Kokoro-82M-v1.0-ONNX',
			voice: 'bm_george'
		},
		fastModel: { providerId: 'prov_ollama', model: 'llama3.2:3b', contextTokens: 4096 },
		fastModelAnswers: true,
		fullModel: { providerId: 'prov_anthropic', model: 'claude-sonnet-4-5' },
		fullModelThinking: false
	},
	homeAssistant: { url: 'http://homeassistant.local:8123', hasToken: true },
	search: { kind: 'searxng', url: 'http://searxng:8080', hasApiKey: false }
};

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
			pairingCode: null,
			settings: structuredClone(SEED_SETTINGS),
			memory: { ...SEED_MEMORY },
			conversations: 3,
			turns: structuredClone(SEED_TURNS),
			voices: structuredClone(SEED_VOICES),
			personalities: structuredClone(SEED_PERSONALITIES),
			...seedFlashcards()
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
		const models = ['Systran/faster-whisper-small.en', 'speaches-ai/Kokoro-82M-v1.0-ONNX'];
		const voices = ['af_heart', 'af_bella', 'bm_george'];
		return { ok: true, message: 'Connected: 2 models, 3 voices.', models, voices };
	}
	const models = ['llama3.2:3b', 'qwen2.5:14b', 'nomic-embed-text'];
	return { ok: true, message: 'Connected: 3 models, 0 voices.', models, voices: [] };
}

// Fake geocoding so any town works in pnpm dev: a few known countries, "nowhere" is unknown.
const COUNTRIES: Record<string, string> = {
	zürich: 'Switzerland',
	berlin: 'Germany',
	london: 'United Kingdom'
};
function geocode(name: string): Settings['weatherLocation'] | undefined {
	const place = name.trim();
	if (!place || /nowhere/i.test(place)) return undefined;
	const title = place[0].toUpperCase() + place.slice(1).toLowerCase();
	return {
		name: title,
		country: COUNTRIES[title.toLowerCase()] ?? 'Mockland',
		latitude: 47.4,
		longitude: 8.5
	};
}

// Name 1–40 and text 1–2000 (trimmed, absent allowed in a patch); names are unique ignoring case.
function checkPersonality(name?: string, text?: string, create = true, id = '') {
	const bad = (v: string | undefined, max: number) =>
		v === undefined ? create : !v.trim() || [...v.trim()].length > max;
	const fields = withoutUndefined({
		name: bad(name, 40) ? 'Must be 1 to 40 characters.' : undefined,
		text: bad(text, 2000) ? 'Must be 1 to 2000 characters.' : undefined
	});
	if (Object.keys(fields).length) return { status: 400 as const, body: fieldErrors(fields) };
	const taken = mock.personalities.some(
		(p) => p.id !== id && name !== undefined && p.name.toLowerCase() === name.trim().toLowerCase()
	);
	if (taken)
		return {
			status: 409 as const,
			body: {
				code: 'name_taken',
				message: 'A personality with this name already exists.',
				fields: { name: 'Choose another name.' }
			}
		};
}

// Fake connection tests of the saved settings; same .invalid rule as the providers.
const unreachable = (url: string) => {
	const host = new URL(url).hostname;
	return host.endsWith('.invalid') ? `Cannot reach ${host}: no such host.` : undefined;
};
const result = (ok: boolean, message: string) => ({ ok, message });

function testHomeAssistant({ url, hasToken }: Settings['homeAssistant']) {
	if (!url) return result(false, 'Enter the Home Assistant address first.');
	const down = unreachable(url);
	if (down) return result(false, down);
	if (!hasToken) return result(false, 'Home Assistant rejected the token (HTTP 401).');
	return result(true, 'Connected to Home Assistant 2026.12.1. 42 entities exposed.');
}

function testSearch({ kind, url, hasApiKey }: Settings['search']) {
	if (!kind) return result(false, 'Web search is off.');
	if (kind === 'searxng') {
		if (!url) return result(false, 'Enter the SearXNG address first.');
		const down = unreachable(url);
		if (down) return result(false, down);
	} else if (!hasApiKey) return result(false, 'Enter the API key first.');
	return result(true, 'Search works: 10 results for "weather".');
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
	}),

	// Rules follow the contract; error field keys are dotted.
	http.get('/settings', ({ response }) =>
		mock.loggedIn ? response(200).json(mock.settings) : response(401).json(notLoggedIn)
	),

	http.patch('/settings', async ({ request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const {
			assistantName,
			formOfAddress,
			language,
			memorySize,
			sessionIdleMinutes,
			personality,
			weatherLocation,
			models = {},
			homeAssistant,
			search
		} = await request.json();
		const name = assistantName?.trim();
		// Like the server: custom needs an existing saved personality, sent or stored.
		const nextPersonality = { ...mock.settings.personality, ...personality };
		const checkUrl = (url?: string | null) => (url ? checkBaseUrl(url) : undefined);
		const fields = withoutUndefined({
			assistantName:
				name !== undefined && (name.length < 1 || [...name].length > 40)
					? 'Must be 1 to 40 characters.'
					: undefined,
			formOfAddress:
				formOfAddress && [...formOfAddress.trim()].length > 40
					? 'Must be at most 40 characters.'
					: undefined,
			language:
				language && !/^[a-z]{2}$/.test(language)
					? "Use a two-letter language code like de or en, or null for the user's language."
					: undefined,
			sessionIdleMinutes:
				sessionIdleMinutes !== undefined &&
				!(
					Number.isInteger(sessionIdleMinutes) &&
					sessionIdleMinutes >= 1 &&
					sessionIdleMinutes <= 120
				)
					? 'Must be a whole number of minutes from 1 to 120.'
					: undefined,
			'personality.customId':
				personality &&
				nextPersonality.preset === 'custom' &&
				!mock.personalities.some((p) => p.id === nextPersonality.customId)
					? 'Choose one of your saved personalities.'
					: undefined,
			weatherLocation:
				typeof weatherLocation === 'string' && !geocode(weatherLocation)
					? 'No place found with this name. Try the nearest town.'
					: undefined,
			'homeAssistant.url': checkUrl(homeAssistant?.url),
			'search.url': checkUrl(search?.url),
			...Object.fromEntries(
				Object.entries(models).map(([role, ref]) => [
					`models.${role}`,
					typeof ref !== 'object' || !ref
						? undefined
						: !mock.providers.some((p) => p.id === ref.providerId)
							? 'No such provider.'
							: ref.customVoiceId && !mock.voices.some((v) => v.id === ref.customVoiceId)
								? 'No such custom voice.'
								: undefined
				])
			)
		});
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		const s = mock.settings;
		if (name !== undefined) s.assistantName = name;
		if (formOfAddress !== undefined) s.formOfAddress = formOfAddress.trim();
		if (language !== undefined) s.language = language;
		if (memorySize !== undefined) s.memorySize = memorySize;
		if (sessionIdleMinutes !== undefined) s.sessionIdleMinutes = sessionIdleMinutes;
		if (personality) s.personality = nextPersonality;
		if (weatherLocation !== undefined)
			s.weatherLocation = weatherLocation === null ? null : geocode(weatherLocation)!;
		Object.assign(s.models, models);
		// Secrets: absent keeps them; null or "" removes them.
		if (homeAssistant?.url !== undefined) s.homeAssistant.url = homeAssistant.url;
		if (homeAssistant && 'token' in homeAssistant) s.homeAssistant.hasToken = !!homeAssistant.token;
		if (search?.kind !== undefined) s.search.kind = search.kind;
		if (search?.url !== undefined) s.search.url = search.url;
		if (search && 'apiKey' in search) s.search.hasApiKey = !!search.apiKey;
		return response(200).json(s);
	}),

	http.get('/memory/{file}', ({ params, response }) =>
		mock.loggedIn ? response(200).json(memoryFile(params.file)) : response(401).json(notLoggedIn)
	),

	http.put('/memory/{file}', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const { content } = await request.json();
		const old = memoryFile(params.file);
		const size = new TextEncoder().encode(content).length;
		// A file over a lowered limit may still shrink.
		if (size > old.limitBytes && size > old.sizeBytes) {
			const name = params.file === 'user' ? 'USER.md' : 'MEMORY.md';
			return response(413).json({
				code: 'too_large',
				message: `${name} would be ${size} bytes; the limit is ${old.limitBytes}. Nothing was saved.`
			});
		}
		mock.memory[params.file] = content;
		return response(200).json(memoryFile(params.file));
	}),

	http.get('/memory/export', ({ response }) =>
		mock.loggedIn
			? response.untyped(
					new Response(new Uint8Array([0x50, 0x4b, 5, 6]), {
						headers: { 'Content-Type': 'application/zip' }
					})
				)
			: response(401).json(notLoggedIn)
	),

	http.delete('/sessions', ({ response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		mock.conversations = 0;
		mock.turns = []; // the contract: deleting conversations also deletes the voice turns
		return response(204).empty();
	}),

	http.get('/decks', ({ response }) =>
		mock.loggedIn
			? response(200).json(mock.decks.map(deckWithCounts))
			: response(401).json(notLoggedIn)
	),

	http.post('/decks', async ({ request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const name = String((await request.json()).name ?? '').trim();
		if (!name || [...name].length > 80)
			return response(400).json(fieldErrors({ name: 'Must be 1 to 80 characters.' }));
		if (deckNameTaken(name)) return response(409).json(nameTakenError);
		const deck = {
			id: newId('deck'),
			name,
			createdAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z')
		};
		mock.decks.push(deck);
		mock.cards[deck.id] = [];
		return response(201).json(deckWithCounts(deck));
	}),

	http.patch('/decks/{id}', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const deck = mock.decks.find((d) => d.id === params.id);
		if (!deck) return response(404).json(notFound);
		const name = String((await request.json()).name ?? '').trim();
		if (!name || [...name].length > 80)
			return response(400).json(fieldErrors({ name: 'Must be 1 to 80 characters.' }));
		if (deckNameTaken(name, deck.id)) return response(409).json(nameTakenError);
		deck.name = name;
		return response(200).json(deckWithCounts(deck));
	}),

	http.delete('/decks/{id}', ({ params, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		if (!mock.decks.some((d) => d.id === params.id)) return response(404).json(notFound);
		mock.decks = mock.decks.filter((d) => d.id !== params.id);
		delete mock.cards[params.id];
		return response(204).empty();
	}),

	http.get('/decks/{id}/cards', ({ params, response }) =>
		!mock.loggedIn
			? response(401).json(notLoggedIn)
			: mock.cards[params.id]
				? response(200).json(mock.cards[params.id])
				: response(404).json(notFound)
	),

	http.post('/decks/{id}/cards', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const cards = mock.cards[params.id];
		if (!cards) return response(404).json(notFound);
		const { front, back } = await request.json();
		const fields = withoutUndefined({ front: sideError(front, true), back: sideError(back, true) });
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		const card: Card = {
			id: newId('card'),
			front: front.trim(),
			back: back.trim(),
			due: null,
			intervalDays: 0,
			repetitions: 0
		};
		cards.push(card);
		return response(201).json(card);
	}),

	http.patch('/decks/{id}/cards/{cardId}', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const card = mock.cards[params.id]?.find((c) => c.id === params.cardId);
		if (!card) return response(404).json(notFound);
		const { front, back } = await request.json();
		const fields = withoutUndefined({
			front: sideError(front, false),
			back: sideError(back, false)
		});
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		if (front !== undefined) card.front = front.trim();
		if (back !== undefined) card.back = back.trim();
		return response(200).json(card);
	}),

	http.delete('/decks/{id}/cards/{cardId}', ({ params, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const cards = mock.cards[params.id];
		if (!cards?.some((c) => c.id === params.cardId)) return response(404).json(notFound);
		mock.cards[params.id] = cards.filter((c) => c.id !== params.cardId);
		return response(204).empty();
	}),

	http.post('/decks/{id}/import', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const cards = mock.cards[params.id];
		if (!cards) return response(404).json(notFound);
		const text = await request.text();
		if (text.length > 1 << 20)
			return response(413).json({ code: 'too_large', message: 'The file is larger than 1 MB.' });
		const parsed = parseCsv(text);
		if ('error' in parsed)
			return response(400).json({
				code: 'invalid_csv',
				message: 'Some fields are invalid.',
				fields: { csv: parsed.error }
			});
		const seen = new Set(cards.map((c) => `${c.front}\t${c.back}`));
		let added = 0;
		for (const [front, back] of parsed.cards) {
			if (seen.has(`${front}\t${back}`)) continue;
			seen.add(`${front}\t${back}`);
			cards.push({ id: newId('card'), front, back, due: null, intervalDays: 0, repetitions: 0 });
			added++;
		}
		return response(200).json({ added, skipped: parsed.cards.length - added });
	}),

	http.get('/personalities', ({ response }) =>
		mock.loggedIn ? response(200).json(mock.personalities) : response(401).json(notLoggedIn)
	),

	http.post('/personalities', async ({ request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const { name, text } = await request.json();
		const invalid = checkPersonality(name, text, true);
		if (invalid) return response(invalid.status).json(invalid.body);
		const personality: Personality = {
			id: newId('pers'),
			name: name.trim(),
			text: text.trim(),
			createdAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z')
		};
		mock.personalities.push(personality);
		return response(201).json(personality);
	}),

	http.patch('/personalities/{id}', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const personality = mock.personalities.find((p) => p.id === params.id);
		if (!personality) return response(404).json(notFound);
		const { name, text } = await request.json();
		const invalid = checkPersonality(name, text, false, personality.id);
		if (invalid) return response(invalid.status).json(invalid.body);
		if (name !== undefined) personality.name = name.trim();
		if (text !== undefined) personality.text = text.trim();
		return response(200).json(personality);
	}),

	http.delete('/personalities/{id}', ({ params, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		if (!mock.personalities.some((p) => p.id === params.id)) return response(404).json(notFound);
		mock.personalities = mock.personalities.filter((p) => p.id !== params.id);
		// Like the server: the active one falls back to butler; a kept choice is cleared.
		const s = mock.settings;
		if (s.personality.customId === params.id)
			s.personality = {
				preset: s.personality.preset === 'custom' ? 'butler' : s.personality.preset,
				customId: null
			};
		return response(204).empty();
	}),

	http.get('/voices', ({ response }) =>
		mock.loggedIn ? response(200).json(mock.voices) : response(401).json(notLoggedIn)
	),

	http.post('/voices', async ({ request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const form = await request.formData();
		const text = (key: string) => {
			const value = form.get(key);
			return typeof value === 'string' ? value.trim() : '';
		};
		const name = text('name');
		const referenceText = text('referenceText');
		const audio = form.get('audio');
		// A form part is a string or a file.
		const file = typeof audio === 'string' ? null : audio;
		if (file && file.size > MAX_VOICE_UPLOAD) {
			const mb = (file.size / (1 << 20)).toFixed(1);
			return response(413).json({
				code: 'too_large',
				message: `The file is ${mb} MB; the limit is 100 MB.`
			});
		}
		// shortcut: the mock cannot decode audio; a file under 1000 bytes counts as a 3 s clip.
		const fields = withoutUndefined({
			name: !name || [...name].length > 80 ? 'Must be 1 to 80 characters.' : undefined,
			referenceText:
				[...referenceText].length > 1000 ? 'Must be at most 1000 characters.' : undefined,
			audio: !file
				? 'Choose a recording.'
				: file.size < 1000
					? 'Must be at least 5 seconds long; this clip is 3.0 s.'
					: undefined
		});
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		const voice: Voice = {
			id: newId('voice'),
			name,
			referenceText,
			durationMs: 12400,
			createdAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z')
		};
		mock.voices.push(voice);
		if (file) uploadedAudio.set(voice.id, file);
		return response(201).json(voice);
	}),

	http.patch('/voices/{id}', async ({ params, request, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const voice = mock.voices.find((v) => v.id === params.id);
		if (!voice) return response(404).json(notFound);
		const { name, referenceText } = await request.json();
		const fields = withoutUndefined({
			name:
				name !== undefined && (!name.trim() || [...name.trim()].length > 80)
					? 'Must be 1 to 80 characters.'
					: undefined,
			referenceText:
				referenceText !== undefined && [...referenceText.trim()].length > 1000
					? 'Must be at most 1000 characters.'
					: undefined
		});
		if (Object.keys(fields).length) return response(400).json(fieldErrors(fields));
		if (name !== undefined) voice.name = name.trim();
		if (referenceText !== undefined) voice.referenceText = referenceText.trim();
		return response(200).json(voice);
	}),

	http.delete('/voices/{id}', ({ params, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		if (!mock.voices.some((v) => v.id === params.id)) return response(404).json(notFound);
		mock.voices = mock.voices.filter((v) => v.id !== params.id);
		// Like the server: text to speech falls back to the provider's default voice.
		const tts = mock.settings.models.textToSpeech;
		if (tts?.customVoiceId === params.id) delete tts.customVoiceId;
		return response(204).empty();
	}),

	http.get('/voices/{id}/audio', ({ params, response }) =>
		!mock.loggedIn
			? response(401).json(notLoggedIn)
			: !mock.voices.some((v) => v.id === params.id)
				? response(404).json(notFound)
				: response.untyped(
						new Response(uploadedAudio.get(params.id) ?? VOICE_WAV, {
							headers: { 'Content-Type': uploadedAudio.get(params.id)?.type || 'audio/wav' }
						})
					)
	),

	http.get('/turns', ({ query, response }) => {
		if (!mock.loggedIn) return response(401).json(notLoggedIn);
		const limit = Number(query.get('limit') ?? 50);
		return response(200).json(mock.turns.slice(0, limit));
	}),

	http.post('/settings/home-assistant/test', ({ response }) =>
		mock.loggedIn
			? response(200).json(testHomeAssistant(mock.settings.homeAssistant))
			: response(401).json(notLoggedIn)
	),

	http.post('/settings/search/test', ({ response }) =>
		mock.loggedIn
			? response(200).json(testSearch(mock.settings.search))
			: response(401).json(notLoggedIn)
	)
];
