import { setupWorker } from 'msw/browser';
import { handlers, mock, resetMock, type MockState } from './handlers';

export const worker = setupWorker(...handlers);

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
else if (saved) resetMock(JSON.parse(saved) as MockState);
else resetMock(presets.setup);

worker.events.on('request:end', () => localStorage.setItem(KEY, JSON.stringify(mock)));
