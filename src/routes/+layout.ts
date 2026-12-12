import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { api } from '#lib/api/client.ts';
import type { LayoutLoad } from './$types';

// Single-page app: all data comes from the alfred-server API at runtime, nothing is rendered on a server.
export const ssr = false;

// Guard for every page: first-time setup, then login, then the app.
export const load: LayoutLoad = async ({ url }) => {
	const setup = await api.GET('/setup').catch(() => undefined);
	if (!setup?.data) return { user: null, offline: true };

	const user = setup.data.setupRequired ? undefined : (await api.GET('/auth/me')).data;
	const required = setup.data.setupRequired ? '/setup' : user ? undefined : '/login';

	if (required && url.pathname !== required) redirect(307, resolve(required));
	if (!required && (url.pathname === '/setup' || url.pathname === '/login')) {
		redirect(307, resolve('/'));
	}
	return { user: user ?? null, offline: false };
};
