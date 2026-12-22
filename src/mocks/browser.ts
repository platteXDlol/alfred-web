import { setupWorker } from 'msw/browser';
import { handlers, mock, resetMock, type MockState } from './handlers';
import { voiceHandler } from './voice';

export const worker = setupWorker(...handlers, voiceHandler);

// pnpm dev only. Start state: ?mock=setup (first visit), ?mock=login (logged out) or ?mock=ready.
// The mock state is kept in localStorage so a reload does not log you out.
const KEY = 'alfred-mock';
const presets: Record<string, Partial<MockState>> = {
	setup: { owner: null, loggedIn: false },
	login: { loggedIn: false },
	ready: {}
};
const preset = new URLSearchParams(location.search).get('mock');
const saved = localStorage.getItem(KEY);
if (preset && preset in presets) resetMock(presets[preset]);
else if (saved) {
	// A state saved by an older version lacks newer fields: fill them from the defaults.
	const state = JSON.parse(saved) as MockState;
	resetMock();
	resetMock({ ...state, settings: { ...mock.settings, ...state.settings } });
}
else resetMock(presets.setup);

worker.events.on('request:end', () => localStorage.setItem(KEY, JSON.stringify(mock)));

// Simulates a device entering the code, so pairing can be watched in pnpm dev.
const PAIR_AFTER_MS = 5000;
worker.events.on('response:mocked', async ({ request, response }) => {
	if (request.method !== 'POST' || !request.url.endsWith('/devices/pairing-codes')) return;
	if (response.status !== 201) return;
	const { code } = (await response.clone().json()) as { code: string };
	setTimeout(() => {
		void fetch('/api/v1/devices/pair', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ code, name: 'Bedroom satellite', type: 'satellite' })
		});
	}, PAIR_AFTER_MS);
});
