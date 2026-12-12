import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { goto } from '$app/navigation';
import { http, mock, resetMock } from '../../mocks/handlers';
import { server } from '../../mocks/node';
import Page from './+page.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

const type = (label: string, value: string) =>
	fireEvent.input(screen.getByLabelText(label), { target: { value } });

async function fillAndSubmit(username: string, password: string, repeat = password) {
	await type('Username', username);
	await type('Password', password);
	await type('Repeat password', repeat);
	await fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
}

beforeEach(() => {
	resetMock({ owner: null, loggedIn: false });
	vi.mocked(goto).mockClear();
});

describe('setup page', () => {
	it('creates the owner account and opens Home', async () => {
		render(Page);
		await fillAndSubmit('alfred-owner', 'a long password');
		await waitFor(() => expect(goto).toHaveBeenCalledWith('/', { invalidateAll: true }));
		expect(mock.owner).toEqual({ username: 'alfred-owner', password: 'a long password' });
	});

	it('trims spaces around the username', async () => {
		render(Page);
		await fillAndSubmit('  bruce ', 'a long password');
		await waitFor(() => expect(mock.owner?.username).toBe('bruce'));
	});

	it('says so when the passwords do not match, without calling the server', async () => {
		render(Page);
		await fillAndSubmit('bruce', 'a long password', 'another password');
		const repeat = screen.getByLabelText('Repeat password');
		expect(repeat).toHaveAttribute('aria-invalid', 'true');
		expect(repeat).toHaveAccessibleDescription(/Passwords do not match/);
		expect(mock.owner).toBeNull();
	});

	it('asks for at least 10 characters', async () => {
		render(Page);
		await fillAndSubmit('bruce', 'short');
		expect(screen.getByLabelText('Password')).toHaveAccessibleDescription(/at least 10 characters/);
		expect(mock.owner).toBeNull();
	});

	it('shows field errors from the server', async () => {
		server.use(
			http.post('/setup', ({ response }) =>
				response(400).json({
					code: 'invalid_input',
					message: 'Some fields are invalid.',
					fields: { username: 'Must be 1 to 64 characters.' }
				})
			)
		);
		render(Page);
		await fillAndSubmit('bruce', 'a long password');
		await waitFor(() =>
			expect(screen.getByLabelText('Username')).toHaveAccessibleDescription(/1 to 64 characters/)
		);
	});

	it('offers to log in when setup is already done', async () => {
		resetMock();
		render(Page);
		await fillAndSubmit('bruce', 'a long password');
		expect(await screen.findByRole('alert')).toHaveTextContent('Setup is already done');
		expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
	});

	it('says so when the server cannot be reached', async () => {
		server.use(http.post('/setup', () => HttpResponse.error()));
		render(Page);
		await fillAndSubmit('bruce', 'a long password');
		expect(await screen.findByRole('alert')).toHaveTextContent('Server not reachable');
	});
});
