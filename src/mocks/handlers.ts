import { createOpenApiHttp } from 'openapi-msw';
import type { paths } from '../lib/api/schema';

// Typed against the contract: wrong paths, params or response bodies fail the type check.
export const http = createOpenApiHttp<paths>({ baseUrl: '/api/v1' });

// In-memory server state. Behaviour mirrors alfred-server (internal/httpapi/auth.go).
export type MockState = {
	owner: { username: string; password: string } | null;
	loggedIn: boolean;
	failedLogins: number;
};

export const MOCK_OWNER = { username: 'bruce', password: 'correct horse battery' };
export const mock: MockState = { owner: null, loggedIn: false, failedLogins: 0 };

// Default: setup done and logged in. Pass parts to change, e.g. resetMock({ loggedIn: false }).
export function resetMock(state: Partial<MockState> = {}) {
	Object.assign(mock, { owner: { ...MOCK_OWNER }, loggedIn: true, failedLogins: 0 }, state);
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
	})
];
