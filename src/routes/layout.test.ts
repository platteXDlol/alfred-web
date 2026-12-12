import { HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { http, resetMock } from '../mocks/handlers';
import { server } from '../mocks/node';
import { load } from './+layout';

const visit = (pathname: string) =>
	load({ url: new URL(pathname, location.origin) } as Parameters<typeof load>[0]);

describe('route guard', () => {
	describe('while setup is required', () => {
		it('sends every page to /setup', async () => {
			resetMock({ owner: null, loggedIn: false });
			await expect(visit('/')).rejects.toMatchObject({ status: 307, location: '/setup' });
		});

		it('shows /setup without a user', async () => {
			resetMock({ owner: null, loggedIn: false });
			await expect(visit('/setup')).resolves.toEqual({ user: null, offline: false });
		});
	});

	describe('when logged out', () => {
		it('sends every page to /login', async () => {
			resetMock({ loggedIn: false });
			await expect(visit('/')).rejects.toMatchObject({ status: 307, location: '/login' });
		});

		it('sends /setup to /login once setup is done', async () => {
			resetMock({ loggedIn: false });
			await expect(visit('/setup')).rejects.toMatchObject({ location: '/login' });
		});

		it('shows /login without a user', async () => {
			resetMock({ loggedIn: false });
			await expect(visit('/login')).resolves.toEqual({ user: null, offline: false });
		});
	});

	describe('when logged in', () => {
		it('shows the page with the user', async () => {
			await expect(visit('/')).resolves.toEqual({ user: { username: 'bruce' }, offline: false });
		});

		it.each(['/login', '/setup'])('sends %s to Home', async (path) => {
			await expect(visit(path)).rejects.toMatchObject({ status: 307, location: '/' });
		});
	});

	it('reports when the server cannot be reached', async () => {
		server.use(http.get('/setup', () => HttpResponse.error()));
		await expect(visit('/')).resolves.toEqual({ user: null, offline: true });
	});
});
